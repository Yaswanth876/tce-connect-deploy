const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();
const Event = require('../models/Event');
const { authMiddleware, optionalAuth, isOrganizer } = require('../middleware/auth');
const { validateEvent, validateEventId } = require('../middleware/validation');

const Team = require('../models/Team');
const History = require('../models/EventHistory');
const Registration = require('../models/Registration');
const { changeRegistration, roster } = require('../services/registrations');
const record = require('../services/eventHistory');
const { resolveOrganizerClub } = require('../config/clubs');
const { findPosterMeta, openPosterStream } = require('../services/posters');

// Get all events (public)
router.get('/', optionalAuth, async (req, res) => {
  try {
    const events = await Event.find({ status: { $ne: 'cancelled' } }).populate('organizer', 'name');
    const ids = req.user?.role === 'student'
      ? await Registration.distinct('event', { student: req.user.userId }) : [];
    const registered = new Set(ids.map(String));
    res.json(events.map(event => event.summary(req.user, registered.has(event.id))));
  } catch (err) {
    res.status(500).json({ error: 'Request failed' });
  }
});

router.post('/', authMiddleware, isOrganizer, validateEvent, record('created'));

router.get('/my-club', authMiddleware, isOrganizer, (req, res) => {
  const club = resolveOrganizerClub(req.user.email, req.user.clubName);
  if (!club) {
    return res.status(403).json({
      error: 'Your account email is not authorized to organize events for an approved club.'
    });
  }
  res.json({ club, email: req.user.email });
});

router.get('/posters/:fileId', async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.fileId)) {
      return res.status(400).json({ error: 'Invalid poster ID' });
    }
    const meta = await findPosterMeta(req.params.fileId);
    if (!meta) return res.status(404).json({ error: 'Poster not found' });
    const mimeType = meta.contentType || meta.metadata?.mimeType || 'image/jpeg';
    res.set({
      'Content-Type': mimeType,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'public, max-age=31536000, immutable',
    });
    const stream = openPosterStream(req.params.fileId);
    stream.on('error', () => {
      if (!res.headersSent) res.status(404).json({ error: 'Poster not found' });
      else res.end();
    });
    stream.pipe(res);
  } catch {
    res.status(500).json({ error: 'Could not load poster' });
  }
});

router.get('/mine', authMiddleware, isOrganizer, async (req, res) => {
  try {
    const events = await Event.find({ organizer: req.user.userId }).sort({ createdAt: -1, _id: -1 });
    const totals = await Team.aggregate([
      { $match: { event: { $in: events.map(event => event._id) } } },
      { $group: { _id: '$event', count: { $sum: 1 } } }
    ]);
    const counts = new Map(totals.map(row => [String(row._id), row.count]));
    res.json(events.map(event => ({
      ...event.summary(req.user),
      registrationCount: event.status === 'cancelled' ? event.archivedCount : event.seatsTaken,
      teamCount: counts.get(event.id) || 0
    })));
  } catch {
    res.status(500).json({ error: 'Could not load events' });
  }
});

async function authorizeDetails(req, res, next) {
  try {
    const event = await Event.findById(req.params.id);
    if (!event) return res.status(404).json({ error: 'Event not found' });
    if (req.user.role !== 'admin' &&
        (req.user.role !== 'organizer' || String(event.organizer) !== req.user.userId)) {
      return res.status(403).json({ error: 'Owner or admin only' });
    }
    req.event = event;
    next();
  } catch {
    res.status(500).json({ error: 'Could not load event' });
  }
}

const details = [authMiddleware, validateEventId, authorizeDetails];
router.get('/:id/history', details, async (req, res) => {
  try {
    const entries = await History.find({ event: req.event._id })
      .populate('actor', 'name role').sort({ timestamp: -1, _id: -1 });
    res.json(entries);
  } catch {
    res.status(500).json({ error: 'Could not load history' });
  }
});

router.get('/:id/participants', details, async (req, res) => {
  try {
    res.json((await roster(req.event)).map(({ team, ...student }) => ({ student, team })));
  } catch {
    res.status(500).json({ error: 'Could not load participants' });
  }
});

// Get single event by ID (public)
router.get('/:id', optionalAuth, validateEventId, async (req, res) => {
  try {
    const event = await Event.findById(req.params.id).populate('organizer', 'name');
    if (!event) return res.status(404).json({ error: 'Event not found' });
    if (event.status === 'cancelled' && req.user?.role !== 'admin' &&
        String(event.organizer?._id) !== req.user?.userId) {
      const attended = req.user && await History.exists({
        event: event._id, action: 'cancelled', 'roster._id': req.user.userId
      });
      if (!attended) return res.status(404).json({ error: 'Event not found' });
    }
    const registered = req.user?.role === 'student' && await Registration.exists({
      event: event._id, student: req.user.userId
    });
    res.json(event.summary(req.user, Boolean(registered)));
  } catch (err) {
    res.status(500).json({ error: 'Request failed' });
  }
});

router.put('/:id', authMiddleware, isOrganizer, validateEventId, validateEvent, record('updated'));
router.delete('/:id', authMiddleware, isOrganizer, validateEventId, record('cancelled'));

router.post('/:id/register', authMiddleware, validateEventId, changeRegistration(true));
router.delete('/:id/register', authMiddleware, validateEventId, changeRegistration(false));

module.exports = router;
