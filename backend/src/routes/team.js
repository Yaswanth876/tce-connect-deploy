const router = require('express').Router();
const mongoose = require('mongoose');
const { body, validationResult } = require('express-validator');
const { authMiddleware } = require('../middleware/auth');
const teams = require('../services/teams');
const mailer = require('../services/mailer');
const { conflictMessage } = require('../services/registrations');

function studentOnly(req, res, next) {
  if (req.user.role !== 'student') return res.status(403).json({ error: 'Students only' });
  if (req.params.id && !mongoose.isObjectIdOrHexString(req.params.id)) {
    return res.status(400).json({ error: 'Invalid ID' });
  }
  next();
}

const student = [authMiddleware, studentOnly];

// MongoDB can retry the callback. No email is sent until the final commit.
function action(operation, status = 200, afterCommit = result => result) {
  return async (req, res) => {
    if (!validationResult(req).isEmpty()) return res.status(400).json({ error: 'Invalid request fields' });
    try {
      const result = await mongoose.connection.transaction(session =>
        operation(req, req.user.userId, session));
      res.status(status).json(await afterCommit(result));
    } catch (err) {
      if (err.code === 11000) {
        let error = 'A pending invitation already exists';
        if (err.keyValue?.student) {
          error = await conflictMessage(err.keyValue.student, err.keyValue.eventDateKey)
            .catch(() => 'Already registered for this date');
        }
        return res.status(409).json({ error });
      }
      if ([400, 403, 404, 409, 429].includes(err.status)) {
        return res.status(err.status).json({ error: err.message });
      }
      res.status(500).json({ error: 'Team operation failed' });
    }
  };
}

router.post('/events/:id/teams', student, body('name').isString().bail().trim().isLength({ min: 1, max: 100 }),
  action((req, user, session) => teams.createTeam(req.params.id, req.body.name, user, session), 201));

router.get('/events/:id/teams/me', student,
  action((req, user, session) => teams.membership(req.params.id, user, session)));

router.post('/teams/:id/invites', student,
  body('email').isString().bail().trim().toLowerCase().isEmail().matches(/@student[.]tce[.]edu$/),
  action((req, user, session) => teams.issue({
    teamId: req.params.id, email: req.body.email, student: user
  }, session), 201, teams.deliver));

router.post('/invites/:id/resend', student,
  action((req, user, session) => teams.issue({ inviteId: req.params.id, student: user }, session),
    200, teams.deliver));

router.delete('/invites/:id', student,
  action((req, user, session) => teams.revoke(req.params.id, user, session)));

for (const choice of ['accept', 'decline']) {
  router.post('/invites/' + choice, student, body('token').isString().bail().matches(/^[a-f0-9]{64}$/),
    action((req, user, session) => teams.respond(req.body.token, user, choice === 'accept', session)));
}

async function notify(notice) {
  const failedEmails = await mailer.notifyDisbanded(notice);
  return { message: notice ? 'Team disbanded' : 'Left team', failedEmails };
}

router.delete('/teams/:id/members/me', student,
  action((req, user, session) => teams.leave(req.params.id, user, session), 200, notify));
router.delete('/teams/:id', student,
  action((req, user, session) => teams.leave(req.params.id, user, session, true), 200, notify));

module.exports = router;
