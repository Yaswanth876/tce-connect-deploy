const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, trim: true, lowercase: true },
  password: { select: false, type: String, required: true },
  role: { type: String, enum: ['student', 'organizer', 'admin'], default: 'student' },
  department: { type: String, default: '' },
  clubName: { type: String, trim: true, default: '' },
  year: { type: String, default: '' },
  registerNumber: { type: String, trim: true, required() { return this.role === 'student'; } },
}, { timestamps: true });

// Match pre-existing mixed-case accounts as well as new normalized writes.
const emailCollation = { locale: 'en', strength: 2 };
userSchema.index({ email: 1 }, { unique: true, name: 'email_normalized', collation: emailCollation });
userSchema.statics.byEmail = function (email) {
  return this.findOne({ email }).collation(emailCollation);
};

userSchema.index({ registerNumber: 1 }, {
  unique: true,
  partialFilterExpression: { role: 'student', registerNumber: { $gt: '' } }
});

userSchema.set('toJSON', {
  transform(doc, value) {
    delete value.password;
    return value;
  }
});

module.exports = mongoose.model('User', userSchema);
