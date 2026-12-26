const mongoose = require('mongoose');

const ACADEMIC_YEARS = [
  '1st Year',
  '2nd Year',
  '3rd Year',
  '4th Year',
  'PG 1st Year',
  'PG 2nd Year',
];

const memberSchema = new mongoose.Schema({
  name: { type: String, trim: true, default: '' },
  registerNumber: { type: String, trim: true, default: '' },
  academicYear: { type: String, trim: true, default: '' },
  student: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { _id: false });

const entrySchema = new mongoose.Schema({
  position: {
    type: Number,
    required: true,
    enum: [1, 2, 3],
  },
  // Individual event winner fields
  studentName: { type: String, trim: true, default: '' },
  registerNumber: { type: String, trim: true, default: '' },
  academicYear: { type: String, trim: true, default: '' },
  student: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  // Team event winner fields
  teamName: { type: String, trim: true, default: '' },
  team: { type: mongoose.Schema.Types.ObjectId, ref: 'Team' },
  members: { type: [memberSchema], default: [] },
}, { _id: false });

const leaderboardSchema = new mongoose.Schema({
  event: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Event',
    required: true,
    unique: true,
  },
  organizer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
    index: true,
  },
  eventType: {
    type: String,
    enum: ['individual', 'team'],
    required: true,
  },
  status: {
    type: String,
    enum: ['draft', 'published'],
    default: 'draft',
    index: true,
  },
  publishedAt: {
    type: Date,
    default: null,
  },
  entries: {
    type: [entrySchema],
    default: [],
  },
}, { timestamps: true });

leaderboardSchema.index({ organizer: 1, status: 1, updatedAt: -1 });
leaderboardSchema.index({ status: 1, updatedAt: -1 });

leaderboardSchema.statics.ACADEMIC_YEARS = ACADEMIC_YEARS;

module.exports = mongoose.model('Leaderboard', leaderboardSchema);
