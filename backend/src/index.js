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
const { validateEnv, EnvValidationError } = require('./config/env');

let server;

async function start() {
  validateEnv(process.env);
  const mongoUri = assertSafeMongoUri(process.env.MONGODB_URI);

  // Listen immediately so /health returns 503 {"status":"starting"} during DB initialization.
  app.locals.dbReady = false;
  const port = Number(process.env.PORT) || 5000;
  await new Promise((resolve, reject) => {
    server = app.listen(port, () => {
      console.log(`Server listening on http://localhost:${port}`);
      resolve();
    });
    server.on('error', reject);
  });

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
  app.locals.dbReady = true;
}

start().catch(async (error) => {
  if (error instanceof EnvValidationError || error instanceof UnsafeMongoUriError) {
    console.error(error.message);
  } else {
    console.error('Startup failed. Check configuration, database and user indexes.');
  }
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await mongoose.disconnect();
  process.exitCode = 1;
});
