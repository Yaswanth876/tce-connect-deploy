const mongoose = require('mongoose');
const { ObjectId } = mongoose.Schema.Types;

const schema = new mongoose.Schema({
  event: { type: ObjectId, ref: 'Event', required: true },
  student: { type: ObjectId, ref: 'User', required: true },
  eventDateKey: { type: String, required: true },
  team: { type: ObjectId, ref: 'Team' }
}, { timestamps: true });

schema.index({ event: 1, student: 1 }, { unique: true });
schema.index({ student: 1, eventDateKey: 1 }, { unique: true });

module.exports = mongoose.model('Registration', schema);
