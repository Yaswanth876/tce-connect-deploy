const mongoose = require('mongoose');

// One rolling window across all teams for a leader, including disbanded teams.
const schema = new mongoose.Schema({
  _id: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  sends: [Date]
}, { versionKey: false });

module.exports = mongoose.model('InviteLimit', schema);
