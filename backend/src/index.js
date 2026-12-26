require('dotenv').config();
const mongoose = require('mongoose');
const app = require('./app');
const User = require('./models/User');

const Team = require('./models/Team');
const Invite = require('./models/Invite');
const InviteLimit = require('./models/InviteLimit');
const Registration = require('./models/Registration');
const Leaderboard = require('./models/Leaderboard');
const { assertSafeMongoUri, UnsafeMongoUriError } = require('./config/database');

async function start() {
  if (!process.env.JWT_SECRET) throw new Error('Missing JWT secret');
  const mongoUri = assertSafeMongoUri(process.env.MONGODB_URI);
  await mongoose.connect(mongoUri);
  console.log('Connected to MongoDB');
  await Promise.all([
    User.init(),
    Registration.init(),
    Team.init(),
    Invite.init(),
    InviteLimit.init(),
    Leaderboard.init(),
  ]);
  if (await mongoose.connection.db.collection('events').findOne({ participants: { $exists: true } })) {
    console.error('Run the registration migration before starting this version.');
    throw new Error('Legacy events found');
  }
  const port = process.env.PORT || 5000;
  app.listen(port, () => {
    console.log(`Server listening on http://localhost:${port}`);
  });
}

start().catch(async (error) => {
  if (error instanceof UnsafeMongoUriError) {
    console.error(error.message);
  } else {
    console.error('Startup failed. Check configuration, database and user indexes.');
  }
  await mongoose.disconnect();
  process.exitCode = 1;
});
