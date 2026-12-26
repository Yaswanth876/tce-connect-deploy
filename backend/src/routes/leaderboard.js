const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();
const Event = require('../models/Event');
const Leaderboard = require('../models/Leaderboard');
const { authMiddleware, isOrganizer, adminMiddleware } = require('../middleware/auth');

const EVENT_SELECT = 'title eventDateKey date club type venue time posterUrl participationType status';
const ORGANIZER_SELECT = 'name email clubName';
const ACADEMIC_YEARS = new Set(Leaderboard.ACADEMIC_YEARS);

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function cleanString(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function isValidId(id) {
  return mongoose.Types.ObjectId.isValid(id) && mongoose.isObjectIdOrHexString(id);
}

/**
 * Validates and normalizes leaderboard entries and status.
 * Returns { error } or { eventType, status, entries }.
 */
function validatePayload(body, fallbackEventType, fallbackStatus) {
  const eventType = body.eventType !== undefined ? cleanString(body.eventType).toLowerCase() : fallbackEventType;
  if (!['individual', 'team'].includes(eventType)) {
    return { error: 'Event type must be individual or team' };
  }

  const status = body.status !== undefined ? cleanString(body.status).toLowerCase() : (fallbackStatus || 'draft');
  if (!['draft', 'published'].includes(status)) {
    return { error: 'Status must be draft or published' };
  }

  if (!Array.isArray(body.entries)) {
    return { error: 'Winner entries must be an array' };
  }

  if (body.entries.length > 3) {
    return { error: 'At most 3 winner positions are allowed' };
  }

  const seenPositions = new Set();
  const normalized = [];

  for (const raw of body.entries) {
    if (!raw || typeof raw !== 'object') {
      return { error: 'Invalid winner entry' };
    }
    const position = Number(raw.position);
    if (!Number.isInteger(position) || ![1, 2, 3].includes(position)) {
      return { error: 'Winner position must be 1, 2, or 3' };
    }
    if (seenPositions.has(position)) {
      return { error: `Duplicate position ${position} is not allowed in the same event` };
    }
    seenPositions.add(position);

    if (eventType === 'individual') {
      const studentName = cleanString(raw.studentName);
      const registerNumber = cleanString(raw.registerNumber);
      const academicYear = cleanString(raw.academicYear);

      if (academicYear && !ACADEMIC_YEARS.has(academicYear)) {
        return { error: `Invalid academic year for position ${position}` };
      }

      if (status === 'published') {
        if (!studentName || !registerNumber || !academicYear) {
          return {
            error: `Position ${position} requires student name, register number, and academic year before publishing`,
          };
        }
      }

      normalized.push({
        position,
        studentName,
        registerNumber,
        academicYear,
        teamName: '',
        members: [],
      });
    } else {
      const teamName = cleanString(raw.teamName);
      const rawMembers = Array.isArray(raw.members) ? raw.members : [];
      const members = [];

      for (const m of rawMembers) {
        if (!m || typeof m !== 'object') continue;
        const name = cleanString(m.name);
        const registerNumber = cleanString(m.registerNumber);
        const academicYear = cleanString(m.academicYear);

        if (academicYear && !ACADEMIC_YEARS.has(academicYear)) {
          return { error: `Invalid academic year for a member in position ${position}` };
        }

        // Skip completely blank rows during draft saves.
        if (!name && !registerNumber && !academicYear) {
          continue;
        }

        if (status === 'published' && (!name || !registerNumber || !academicYear)) {
          return {
            error: `Every team member in position ${position} must have name, register number, and academic year`,
          };
        }

        members.push({ name, registerNumber, academicYear });
      }

      if (status === 'published') {
        if (!teamName) {
          return { error: `Position ${position} requires a team name before publishing` };
        }
        if (members.length === 0) {
          return { error: `Position ${position} requires at least one team member before publishing` };
        }
      }

      normalized.push({
        position,
        studentName: '',
        registerNumber: '',
        academicYear: '',
        teamName,
        members,
      });
    }
  }

  if (status === 'published') {
    for (const pos of [1, 2, 3]) {
      if (!seenPositions.has(pos)) {
        return { error: 'All three positions (1st, 2nd, and 3rd) must be completed before publishing' };
      }
    }
  }

  normalized.sort((a, b) => a.position - b.position);
  return { eventType, status, entries: normalized };
}

function serializeLeaderboard(doc, includeOrganizerEmail = false) {
  const obj = doc.toObject ? doc.toObject() : { ...doc };
  if (obj.organizer && !includeOrganizerEmail) {
    delete obj.organizer.email;
  }
  if (Array.isArray(obj.entries)) {
    obj.entries = [...obj.entries].sort((a, b) => a.position - b.position);
  }
  return obj;
}

function ensureCompletedEvent(event) {
  if (!event) return { status: 404, error: 'Event not found' };
  if (event.status === 'cancelled') {
    return { status: 409, error: 'Cannot manage leaderboard for a cancelled event' };
  }
  const today = Event.dateKey(new Date());
  if (event.eventDateKey >= today) {
    return { status: 409, error: 'Leaderboard can only be created or modified for completed events' };
  }
  return null;
}

// GET /api/leaderboards - Published leaderboards scoped by role
// - Student & Admin: all published leaderboards (read-only)
// - Organizer: strictly their own published event winners
router.get('/', authMiddleware, async (req, res) => {
  try {
    const query = { status: 'published' };
    if (req.user.role === 'organizer') {
      query.organizer = req.user.userId;
    }

    const eventType = cleanString(req.query.eventType).toLowerCase();
    if (eventType && ['individual', 'team'].includes(eventType)) {
      query.eventType = eventType;
    }

    const search = cleanString(req.query.search);
    if (search) {
      const regex = new RegExp(escapeRegex(search), 'i');
      const matchingEvents = await Event.find({ title: regex }).select('_id');
      const eventIds = matchingEvents.map(e => e._id);
      query.$or = [
        { event: { $in: eventIds } },
        { 'entries.studentName': regex },
        { 'entries.teamName': regex },
        { 'entries.registerNumber': regex },
        { 'entries.members.name': regex },
        { 'entries.members.registerNumber': regex },
      ];
    }

    const records = await Leaderboard.find(query)
      .populate('event', EVENT_SELECT)
      .populate('organizer', ORGANIZER_SELECT)
      .sort({ publishedAt: -1, updatedAt: -1 });

    const includeEmail = req.user.role === 'admin';
    res.json(records.map(doc => serializeLeaderboard(doc, includeEmail)));
  } catch {
    res.status(500).json({ error: 'Could not load leaderboards' });
  }
});

// GET /api/leaderboards/mine - Organizer's own leaderboards (drafts + published)
router.get('/mine', authMiddleware, isOrganizer, async (req, res) => {
  try {
    const records = await Leaderboard.find({ organizer: req.user.userId })
      .populate('event', EVENT_SELECT)
      .populate('organizer', ORGANIZER_SELECT)
      .sort({ updatedAt: -1, _id: -1 });
    res.json(records.map(doc => serializeLeaderboard(doc, false)));
  } catch {
    res.status(500).json({ error: 'Could not load your leaderboards' });
  }
});

// GET /api/leaderboards/admin - Admin read-only view of all leaderboards
router.get('/admin', authMiddleware, adminMiddleware, async (req, res) => {
  try {
    const query = {};
    const status = cleanString(req.query.status).toLowerCase();
    if (status && ['draft', 'published'].includes(status)) {
      query.status = status;
    }
    const eventType = cleanString(req.query.eventType).toLowerCase();
    if (eventType && ['individual', 'team'].includes(eventType)) {
      query.eventType = eventType;
    }

    const records = await Leaderboard.find(query)
      .populate('event', EVENT_SELECT)
      .populate('organizer', ORGANIZER_SELECT)
      .sort({ updatedAt: -1, _id: -1 });
    res.json(records.map(doc => serializeLeaderboard(doc, true)));
  } catch {
    res.status(500).json({ error: 'Could not load leaderboards' });
  }
});

// GET /api/leaderboards/:id - Single leaderboard detail (read-only)
router.get('/:id', authMiddleware, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid leaderboard ID' });
    }
    const doc = await Leaderboard.findById(req.params.id)
      .populate('event', EVENT_SELECT)
      .populate('organizer', ORGANIZER_SELECT);
    if (!doc) return res.status(404).json({ error: 'Leaderboard not found' });

    if (req.user.role === 'organizer' && String(doc.organizer?._id || doc.organizer) !== req.user.userId) {
      return res.status(403).json({ error: 'Not authorized to view this leaderboard' });
    }
    if (req.user.role === 'student' && doc.status !== 'published') {
      return res.status(404).json({ error: 'Leaderboard not found' });
    }

    res.json(serializeLeaderboard(doc, req.user.role === 'admin'));
  } catch {
    res.status(500).json({ error: 'Could not load leaderboard' });
  }
});

// POST /api/leaderboards - Organizer only: create leaderboard for own completed event
router.post('/', authMiddleware, isOrganizer, async (req, res) => {
  try {
    const eventId = cleanString(req.body?.event);
    if (!eventId || !isValidId(eventId)) {
      return res.status(400).json({ error: 'Valid event ID is required' });
    }

    const event = await Event.findById(eventId);
    if (!event) return res.status(404).json({ error: 'Event not found' });

    if (String(event.organizer) !== req.user.userId) {
      return res.status(403).json({ error: 'You can only manage leaderboards for your own events' });
    }

    const eventError = ensureCompletedEvent(event);
    if (eventError) {
      return res.status(eventError.status).json({ error: eventError.error });
    }

    const defaultEventType = event.participationType === 'team' ? 'team' : 'individual';
    const validated = validatePayload(req.body, defaultEventType, 'draft');
    if (validated.error) {
      return res.status(400).json({ error: validated.error });
    }

    const doc = await Leaderboard.create({
      event: event._id,
      organizer: event.organizer,
      eventType: validated.eventType,
      status: validated.status,
      publishedAt: validated.status === 'published' ? new Date() : null,
      entries: validated.entries,
    });

    await doc.populate('event', EVENT_SELECT);
    await doc.populate('organizer', ORGANIZER_SELECT);
    res.status(201).json(serializeLeaderboard(doc, false));
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: 'A leaderboard already exists for this event' });
    }
    if (err.name === 'ValidationError') {
      return res.status(400).json({ error: 'Invalid leaderboard details' });
    }
    res.status(500).json({ error: 'Could not save leaderboard' });
  }
});

// PUT /api/leaderboards/:id - Organizer owner only: edit/publish/update leaderboard
router.put('/:id', authMiddleware, isOrganizer, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid leaderboard ID' });
    }

    const existing = await Leaderboard.findById(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Leaderboard not found' });

    if (String(existing.organizer) !== req.user.userId) {
      return res.status(403).json({ error: 'You can only edit leaderboards for your own events' });
    }

    const event = await Event.findById(existing.event);
    const eventError = ensureCompletedEvent(event);
    if (eventError) {
      return res.status(eventError.status).json({ error: eventError.error });
    }

    const body = {
      ...req.body,
      entries: req.body?.entries !== undefined ? req.body.entries : existing.entries,
    };
    const validated = validatePayload(body, existing.eventType, existing.status);
    if (validated.error) {
      return res.status(400).json({ error: validated.error });
    }

    existing.eventType = validated.eventType;
    existing.status = validated.status;
    existing.entries = validated.entries;
    if (validated.status === 'published' && !existing.publishedAt) {
      existing.publishedAt = new Date();
    }

    await existing.save();
    await existing.populate('event', EVENT_SELECT);
    await existing.populate('organizer', ORGANIZER_SELECT);
    res.json(serializeLeaderboard(existing, false));
  } catch (err) {
    if (err.name === 'ValidationError') {
      return res.status(400).json({ error: 'Invalid leaderboard details' });
    }
    res.status(500).json({ error: 'Could not update leaderboard' });
  }
});

// DELETE /api/leaderboards/:id - Organizer owner only: delete leaderboard
router.delete('/:id', authMiddleware, isOrganizer, async (req, res) => {
  try {
    if (!isValidId(req.params.id)) {
      return res.status(400).json({ error: 'Invalid leaderboard ID' });
    }

    const existing = await Leaderboard.findById(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Leaderboard not found' });

    if (String(existing.organizer) !== req.user.userId) {
      return res.status(403).json({ error: 'You can only delete leaderboards for your own events' });
    }

    await Leaderboard.findByIdAndDelete(existing._id);
    res.json({ message: 'Leaderboard deleted successfully' });
  } catch {
    res.status(500).json({ error: 'Could not delete leaderboard' });
  }
});

module.exports = router;
