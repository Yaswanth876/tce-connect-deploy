const { body, param, validationResult } = require('express-validator');

// Middleware to handle validation errors
const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return res.status(400).json({ error: errors.array()[0].msg });
  }
  next();
};

// User validation rules
const accountFields = [
  body('name').isString().bail().trim().notEmpty().withMessage('Name is required'),
  body('email').isString().bail().trim().toLowerCase().isEmail().withMessage('Valid email is required'),
  body('password').isString().bail().isLength({ min: 6 }).withMessage('Password must be at least 6 characters'),
];

const validateAdminOrganizerCreation = [
  ...accountFields,
  body('department').optional().isString().bail().trim(),
  body('clubName').optional().isString().bail().trim(),
  handleValidationErrors
];
const validateOrganizerId = [
  param('id').isMongoId().withMessage('Invalid organizer ID'),
  handleValidationErrors
];
const validateStudentSignup = [
  ...accountFields,
  body('email').matches(/@student[.]tce[.]edu$/).withMessage('Use a student.tce.edu email'),
  body('registerNumber').isString().bail().trim().notEmpty().withMessage('Register number required'),
  handleValidationErrors
];

const validateLogin = [
  body('email').isString().bail().trim().toLowerCase().isEmail().withMessage('Valid email is required'),
  body('password').isString().bail().notEmpty().withMessage('Password is required'),
  handleValidationErrors
];

const validateUserUpdate = [
  body('name').optional().isString().bail().trim().notEmpty().withMessage('Name cannot be empty'),
  (req, res, next) => {
    const fields = Object.keys(req.body || {});
    if (!fields.length || fields.some(key => !['name', 'department', 'year'].includes(key) ||
        typeof req.body[key] !== 'string')) {
      return res.status(400).json({ error: 'Only name, department and year may be updated' });
    }
    next();
  },
  handleValidationErrors
];

// Event validation rules
const validateEvent = [
  body('title').trim().notEmpty().withMessage('Title is required'),
  body('description').optional().trim(),
  body('participationType').optional().isIn(['solo', 'team']).withMessage('Invalid participation type'),
  body(['minTeamSize', 'maxTeamSize']).optional().isInt({ min: 2 }).withMessage('Invalid team size'),
  body('date').isString().bail().isISO8601({ strict: true }).withMessage('Valid date is required'),
  body('venue').optional().trim(),
  body('type').custom((value, { req }) => {
    const allowed = ['technical', 'non-technical'];
    if (req.method === 'POST') {
      if (typeof value !== 'string' || !allowed.includes(value.trim().toLowerCase())) {
        throw new Error('Event type is required and must be Technical or Non-Technical');
      }
    } else if (value !== undefined) {
      if (typeof value !== 'string' || !allowed.includes(value.trim().toLowerCase())) {
        throw new Error('Event type must be Technical or Non-Technical');
      }
    }
    return true;
  }).customSanitizer(value => (typeof value === 'string' ? value.trim().toLowerCase() : value)),
  handleValidationErrors
];

const validateEventId = [
  param('id').isMongoId().withMessage('Invalid event ID'),
  handleValidationErrors
];

// Club validation rules
const validateClub = [
  body('name').isString().bail().trim().notEmpty().withMessage('Club name is required'),
  body('description').optional().trim(),
  body('members').optional().isInt({ min: 0 }).withMessage('Members must be a positive number'),
  body('portalUrl').optional().isURL().withMessage('Valid URL is required'),
  handleValidationErrors
];

module.exports = {
  validateAdminOrganizerCreation,
  validateOrganizerId,
  validateStudentSignup,
  validateLogin,
  validateUserUpdate,
  validateEvent,
  validateEventId,
  validateClub
};
