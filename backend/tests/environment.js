const { TestEnvironment } = require('jest-environment-node');
const { MongoMemoryReplSet } = require('mongodb-memory-server');
const mongoose = require('mongoose');

// Keep Mongoose and the MongoDB driver outside Jest's isolated VM.
module.exports = class DatabaseEnvironment extends TestEnvironment {
  async setup() {
    await super.setup();
    process.env.EMAIL_MODE = 'console';
    process.env.FRONTEND_URL = 'http://localhost:5173';
    process.env.JWT_SECRET = require('crypto').randomBytes(32).toString('hex');
    this.db = await MongoMemoryReplSet.create({
      binary: { version: process.env.MONGOMS_VERSION || '7.0.14' },
      replSet: { count: 1 }
    });
    await mongoose.connect(this.db.getUri());
    this.global.database = {
      // Supply a fake HTTP transport without changing the host process configuration.
      sendTestMessage: async (message, transport) => {
        const saved = { EMAIL_MODE: process.env.EMAIL_MODE, BREVO_API_KEY: process.env.BREVO_API_KEY,
          MAIL_FROM: process.env.MAIL_FROM };
        try {
          process.env.EMAIL_MODE = 'brevo';
          process.env.BREVO_API_KEY = require('crypto').randomUUID();
          process.env.MAIL_FROM = 'sender@example.org';
          return await require('../src/services/mailer').send(message, transport);
        } finally {
          for (const [key, value] of Object.entries(saved)) {
            if (value === undefined) delete process.env[key];
            else process.env[key] = value;
          }
        }
      },
      // Mutate the host process environment (outside Jest's isolated VM) for club mapping tests.
      setClubEmails: (overrides = {}) => {
        const keys = ['CLUB_AI_ASSOCIATION_EMAIL', 'CLUB_FORGE_EMAIL', 'CLUB_DATA_INTELLIGENCE_EMAIL'];
        const previous = {};
        for (const key of keys) {
          previous[key] = process.env[key];
          if (Object.hasOwn(overrides, key)) {
            if (overrides[key] === undefined || overrides[key] === null) delete process.env[key];
            else process.env[key] = overrides[key];
          }
        }
        return () => {
          for (const key of keys) {
            if (previous[key] === undefined) delete process.env[key];
            else process.env[key] = previous[key];
          }
        };
      },
      // Mutate host process env vars (outside Jest's isolated VM) and return a restore function.
      setEnv: (overrides = {}) => {
        const previous = {};
        for (const [key, value] of Object.entries(overrides)) {
          previous[key] = process.env[key];
          if (value === undefined || value === null) delete process.env[key];
          else process.env[key] = value;
        }
        return () => {
          for (const [key, value] of Object.entries(previous)) {
            if (value === undefined) delete process.env[key];
            else process.env[key] = value;
          }
        };
      },
      mailer: require('../src/services/mailer'),
      secret: process.env.JWT_SECRET,
      app: require('../src/app').createApp(),
      User: require('../src/models/User'),
      Event: require('../src/models/Event'),
      Leaderboard: require('../src/models/Leaderboard'),
      migrate: require('../migrate-registrations'),
      report: require('../check-duplicates'),
      connection: mongoose.connection
    };
  }

  async teardown() {
    await mongoose.disconnect();
    await this.db?.stop();
    await super.teardown();
  }
};
