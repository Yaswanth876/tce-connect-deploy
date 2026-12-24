const express = require('express');
const router = express.Router();
const User = require('../models/User');
const Registration = require('../models/Registration');
const History = require('../models/EventHistory');
const Event = require('../models/Event');
const login = require('../services/login');
const bcrypt = require('bcryptjs');
const { authMiddleware, adminMiddleware } = require('../middleware/auth');
const { validateStudentSignup, validateLogin, validateUserUpdate } = require('../middleware/validation');

// Public signup always creates a student.
router.post('/register', validateStudentSignup, async (req, res) => {
  try {
    const { name, email, password, department, year, registerNumber } = req.body;
    const hashedPassword = await bcrypt.hash(password, 10);
    const user = new User({ 
      name, 
      email, 
      password: hashedPassword, 
      role: 'student',
      department: department || '',
      year: year || '',
      registerNumber: registerNumber || ''
    });
    await user.save();
    res.status(201).json({ message: 'User registered successfully' });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: 'Email or register number already in use' });
    }
    res.status(400).json({ error: 'Request failed' });
  }
});

router.post('/login', validateLogin, login('student', 'organizer'));

// Get the signed-in account
router.get('/me', authMiddleware, async (req, res) => {
  const user = await User.findById(req.user.userId).select('-password');
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json(user);
});

// Update user profile (protected)
router.put('/me', authMiddleware, validateUserUpdate, async (req, res) => {
  try {
    const updates = { $set: req.body };
    const user = await User.findByIdAndUpdate(req.user.userId, updates, { returnDocument: 'after', runValidators: true }).select('-password');
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json(user);
  } catch (err) {
    res.status(400).json({ error: 'Request failed' });
  }
});

// Get user's registered events (protected)
router.get('/me/events', authMiddleware, async (req, res) => {
  try {
    const student = req.user.userId;
    const [active, archived] = await Promise.all([
      Registration.distinct('event', { student }),
      History.distinct('event', { action: 'cancelled', 'roster._id': student })
    ]);
    const events = await Event.find({ _id: { $in: [...active, ...archived] } }).populate('organizer', 'name');
    res.json(events.map(event => event.summary(req.user, true)));
  } catch (err) {
    res.status(500).json({ error: 'Request failed' });
  }
});

// Update password (protected)
router.put('/me/password', authMiddleware, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    
    if (!currentPassword || !newPassword) {
      return res.status(400).json({ error: 'Current password and new password are required' });
    }
    
    if (newPassword.length < 6) {
      return res.status(400).json({ error: 'New password must be at least 6 characters' });
    }
    
    const user = await User.findById(req.user.userId).select('+password');
    if (!user) return res.status(404).json({ error: 'User not found' });
    
    const isMatch = await bcrypt.compare(currentPassword, user.password);
    if (!isMatch) return res.status(401).json({ error: 'Current password is incorrect' });
    
    const hashedPassword = await bcrypt.hash(newPassword, 10);
    user.password = hashedPassword;
    await user.save();
    
    res.json({ message: 'Password updated successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Request failed' });
  }
});

// Get all users
router.get('/', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const users = await User.find();
    res.json(users);
  } catch (err) {
    res.status(500).json({ error: 'Request failed' });
  }
});

module.exports = router;
