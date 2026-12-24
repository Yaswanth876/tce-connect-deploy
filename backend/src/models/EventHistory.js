const mongoose = require('mongoose');

const historySchema = new mongoose.Schema({
  event: { type: mongoose.Schema.Types.ObjectId, ref: 'Event', required: true },
  actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  action: { type: String, enum: ['created', 'updated', 'cancelled'], required: true },
  changes: { type: mongoose.Schema.Types.Mixed, required: true },
  // Snapshot only the fields permitted in the owner/admin roster.
  roster: { type: [{ _id: mongoose.Schema.Types.ObjectId, name: String, email: String,
    role: String, department: String, year: String, registerNumber: String,
    team: { type: mongoose.Schema.Types.Mixed } }], default: undefined, select: false },
  timestamp: { type: Date, default: Date.now }
}, { minimize: false });

historySchema.index({ event: 1, timestamp: -1, _id: -1 });
historySchema.index({ 'roster._id': 1 }, { sparse: true });
module.exports = mongoose.model('EventHistory', historySchema);
