// Use the native collection so this report never initializes model indexes.
const mongoose = require('mongoose');

async function report(users) {
  const conflicts = {};
  for (const field of ['email', 'registerNumber']) {
    const trimmed = { $trim: { input: '$' + field } };
    conflicts[field] = await users.aggregate([
      { $match: { [field]: { $type: 'string' } } },
      { $group: {
        _id: field === 'email' ? { $toLower: trimmed } : trimmed,
        ids: { $push: '$_id' }, count: { $sum: 1 }
      } },
      { $match: { _id: { $ne: '' }, count: { $gt: 1 } } },
      { $project: { _id: 0, ids: 1, count: 1 } }
    ]).toArray();
  }
  return conflicts;
}

if (require.main === module) {
  require('dotenv').config();
  const { assertSafeMongoUri, UnsafeMongoUriError } = require('./src/config/database');
  Promise.resolve()
    .then(() => assertSafeMongoUri(process.env.MONGODB_URI))
    .then(mongoUri => mongoose.connect(mongoUri, { autoIndex: false, autoCreate: false }))
    .then(() => report(mongoose.connection.db.collection('users')))
    .then(result => {
      process.stdout.write(JSON.stringify(result, null, 2) + '\n');
      if (Object.values(result).some(rows => rows.length)) process.exitCode = 1;
    })
    .catch(error => {
      console.error(error instanceof UnsafeMongoUriError ? error.message : 'Duplicate report failed');
      process.exitCode = 2;
    })
    .finally(() => mongoose.disconnect());
}
module.exports = report;
