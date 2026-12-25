const mongoose = require('mongoose');

const eventSchema = new mongoose.Schema({
  title: { type: String, required: true },
  description: { type: String },
  date: { type: Date, required: true },
  eventDateKey: { type: String, required: true },
  status: { type: String, enum: ['published', 'cancelled'], default: 'published' },
  participationType: { type: String, enum: ['solo', 'team'], default: 'solo' },
  minTeamSize: Number,
  maxTeamSize: Number,
  time: { type: String, default: 'TBA' },
  venue: { type: String, default: 'TBA' },
  department: { type: String, default: 'General' },
  type: { 
    type: String, 
    enum: ['technical', 'non-technical', 'cultural', 'sports'], 
    default: 'technical' 
  },
  club: { type: String, default: '' },
  posterUrl: { type: String, default: '' },
  posterFileId: { type: mongoose.Schema.Types.ObjectId, select: false },
  maxParticipants: { type: Number, default: 100, min: 1, validate: Number.isSafeInteger },
  organizer: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  seatsTaken: { type: Number, default: 0, min: 0 },
  archivedCount: { type: Number, default: 0, min: 0 },
}, { timestamps: true });

const calendar = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' });
eventSchema.statics.dateKey = date => calendar.format(date);

eventSchema.pre('validate', function () {
  if (this.date) this.eventDateKey = calendar.format(this.date);
  if (this.participationType === 'team') {
    const { minTeamSize: min, maxTeamSize: max } = this;
    if (!Number.isInteger(min) || !Number.isInteger(max) || min < 2 || min > max) {
      this.invalidate('minTeamSize', 'Team sizes must be whole numbers with 2 <= minimum <= maximum');
    }
  } else {
    this.minTeamSize = this.maxTeamSize = undefined;
  }
});

eventSchema.methods.summary = function (viewer, registered = false) {
  const event = this.toObject();
  delete event.participants; // Never expose legacy documents during rollout.
  delete event.archivedCount;
  delete event.posterFileId;
  event.eventDateKey = calendar.format(this.date);
  event.participantCount = this.status === 'cancelled' ? this.archivedCount : this.seatsTaken;
  if (viewer?.role === 'student') {
    event.isRegistered = this.status === 'published' && registered;
  }
  return event;
};

module.exports = mongoose.model('Event', eventSchema);
