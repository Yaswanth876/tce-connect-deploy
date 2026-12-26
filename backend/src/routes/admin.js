const express = require('express');
const router = express.Router();
const teams = require('../services/teams');
const mailer = require('../services/mailer');
const Registration = require('../models/Registration');
const mongoose = require('mongoose');
const User = require('../models/User');
const Event = require('../models/Event');
const Club = require('../models/Club');
const { resolveOrganizerClub } = require('../config/clubs');
const login = require('../services/login');
const bcrypt = require('bcryptjs');
const { authMiddleware, adminMiddleware } = require('../middleware/auth');

const { validateAdminOrganizerCreation, validateOrganizerId, validateLogin } = require('../middleware/validation');

router.post('/organizers', authMiddleware, adminMiddleware, validateAdminOrganizerCreation, async (req, res) => {
  try {
    const { name, email, password, department, clubName } = req.body;
    const organizer = await User.create({
      name,
      email,
      department,
      clubName: clubName || '',
      role: 'organizer',
      password: await bcrypt.hash(password, 10)
    });
    res.status(201).json(organizer);
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: 'Email or register number already in use' });
    }
    res.status(400).json({ error: 'Invalid organizer details' });
  }
});

router.delete('/organizers/:id', authMiddleware, adminMiddleware, validateOrganizerId, async (req, res) => {
  try {
    const removed = await User.findOneAndDelete({ _id: req.params.id, role: 'organizer' });
    if (!removed) {
      return res.status(404).json({ error: 'Organizer not found' });
    }
    res.json({ message: 'Organizer deleted successfully' });
  } catch (error) {
    console.error('Delete organizer error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

router.post('/login', validateLogin, login('admin'));

// Get analytics dashboard data
router.get('/analytics', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const today = new Date(Event.dateKey(new Date()) + 'T00:00:00+05:30');
    const tomorrow = new Date(today.getTime() + 86400000);

    // Total counts
    const totalUsers = await User.countDocuments();
    const totalEvents = await Event.countDocuments();

    // Today's events
    const todaysEvents = await Event.find({
      status: { $ne: 'cancelled' },
      date: {
        $gte: today,
        $lt: tomorrow
      }
    }).populate('organizer', 'name email').sort({ time: 1 });

    // Past events
    const pastEvents = await Event.find({
      status: { $ne: 'cancelled' },
      date: { $lt: today }
    }).populate('organizer', 'name email').sort({ date: -1 }).limit(10);

    // Upcoming events
    const upcomingEvents = await Event.find({
      status: { $ne: 'cancelled' },
      date: { $gte: tomorrow }
    }).populate('organizer', 'name email').sort({ date: 1 }).limit(10);

    // Get organizers with their clubs
    const organizers = await User.find({ role: 'organizer' })
      .select('name email department clubName')
      .sort({ name: 1 });
    const activeClubs = new Set();
    for (const organizer of organizers) {
      const club = resolveOrganizerClub(organizer.email, organizer.clubName);
      if (club) activeClubs.add(club.replace(/\s+/g, ' ').toLowerCase());
    }

    res.json({
      stats: {
        totalUsers,
        totalEvents,
        activeClubs: activeClubs.size,
        todaysEventsCount: todaysEvents.length
      },
      todaysEvents: todaysEvents.map(event => event.summary()),
      pastEvents: pastEvents.map(event => event.summary()),
      upcomingEvents: upcomingEvents.map(event => event.summary()),
      organizers
    });
  } catch (error) {
    console.error('Analytics error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get all users
router.get('/users', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const users = await User.find()
      .select('-password')
      .sort({ createdAt: -1 });
    
    res.json(users);
  } catch (error) {
    console.error('Get users error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get all events
router.get('/events', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const events = await Event.find()
      .populate('organizer', 'name email')
      .sort({ date: -1 });
    
    res.json(events.map(event => event.summary()));
  } catch (error) {
    console.error('Get events error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get all clubs
router.get('/clubs', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const clubs = await Club.find().sort({ createdAt: -1 });
    res.json(clubs);
  } catch (error) {
    console.error('Get clubs error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

const record = require('../services/eventHistory');
const { validateEventId } = require('../middleware/validation');
router.delete('/events/:id', authMiddleware, adminMiddleware, validateEventId, record('cancelled'));

// Delete user
router.delete('/users/:id', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const notices = await mongoose.connection.transaction(async session => {
      const notices = [];
      const memberships = await Registration.find({ student: req.params.id, team: { $ne: null } }).session(session);
      for (const membership of memberships) {
        const notice = await teams.leave(membership.team, req.params.id, session);
        if (notice) notices.push(notice);
      }
      const removed = await User.findByIdAndDelete(req.params.id, { session });
      if (!removed) return null;
      const ids = await Registration.distinct('event', { student: removed._id }).session(session);
      await Registration.deleteMany({ student: removed._id }, { session });
      await Event.updateMany({ _id: { $in: ids }, seatsTaken: { $gt: 0 } },
        { $inc: { seatsTaken: -1 } }, { session });
      return notices;
    });
    if (!notices) {
      return res.status(404).json({ error: 'User not found' });
    }
    for (const notice of notices) await mailer.notifyDisbanded(notice);
    res.json({ message: 'User deleted successfully' });
  } catch (error) {
    console.error('Delete user error:', error);
    res.status(500).json({ error: 'Server error' });
  }
});

module.exports = router;
