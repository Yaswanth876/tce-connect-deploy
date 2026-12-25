const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { matchedData } = require('express-validator');
const User = require('../models/User');

// Routes supply the allowed roles. The caller supplies credentials only.
function login(...allowedRoles) {
  return async (req, res) => {
    try {
      const { email, password } = matchedData(req, { locations: ['body'] });
      const user = await User.byEmail(email).select('+password');
      if (!user || !(await bcrypt.compare(password, user.password))) {
        return res.status(401).json({ error: 'Invalid credentials' });
      }
      if (!allowedRoles.includes(user.role)) {
        return res.status(403).json({ error: 'This account cannot use this sign-in page' });
      }

      // authMiddleware reloads the current role for every protected request.
      const token = jwt.sign({ userId: user.id }, process.env.JWT_SECRET, { expiresIn: '1d' });
      const { id, name, role, clubName } = user;
      res.json({ token, user: { id, name, email: user.email, role, clubName: clubName || '' } });
    } catch {
      res.status(500).json({ error: 'Could not sign in' });
    }
  };
}

module.exports = login;
