const mongoose = require('mongoose');
const { ObjectId } = mongoose.Schema.Types;

const schema = new mongoose.Schema({
  team: { type: ObjectId, ref: 'Team', required: true },
  event: { type: ObjectId, ref: 'Event', required: true, index: true },
  email: { type: String, trim: true, lowercase: true, required: true },
  tokenHash: { type: String, required: true, select: false, unique: true },
  status: { type: String, enum: ['pending', 'accepted', 'declined', 'revoked', 'expired'], default: 'pending' },
  expiresAt: { type: Date, required: true },
  deliveryStatus: { type: String, enum: ['queued', 'sent', 'failed', 'console'], default: 'queued' }
}, { timestamps: true });

schema.index({ team: 1, email: 1 }, {
  unique: true, partialFilterExpression: { status: 'pending' }
});

schema.methods.summary = function () {
  const { _id, team, event, email, expiresAt, deliveryStatus } = this;
  const status = this.status === 'pending' && expiresAt <= new Date() ? 'expired' : this.status;
  return { _id, team, event, email, expiresAt, deliveryStatus, status,
    canResend: status === 'pending' || status === 'expired' };
};

schema.set('toJSON', { transform(doc, value) { delete value.tokenHash; return value; } });
module.exports = mongoose.model('Invite', schema);
