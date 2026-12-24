const mongoose = require('mongoose');
const { ObjectId } = mongoose.Schema.Types;

const schema = new mongoose.Schema({
  event: { type: ObjectId, ref: 'Event', required: true, index: true },
  name: { type: String, trim: true, required: true, maxlength: 100 },
  leader: { type: ObjectId, ref: 'User', required: true },
  memberCount: { type: Number, min: 1, default: 1 }
}, { timestamps: true });

schema.methods.summary = function (event) {
  const { _id, name, leader, memberCount } = this;
  const status = memberCount < event.minTeamSize ? 'Incomplete' : 'Complete';
  return { _id, event: this.event, name, leader, memberCount, status };
};

module.exports = mongoose.model('Team', schema);
