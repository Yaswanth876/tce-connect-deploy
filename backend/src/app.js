const express = require('express');

const cors = require('cors');
const app = express();

// CORS configuration to allow frontend requests
const allowedOrigins = [
  'http://localhost:5173',
  'http://localhost:8080',
  'http://localhost:8081',
  process.env.FRONTEND_URL || 'http://localhost:5173'
];

app.use(cors({
  origin: function(origin, callback) {
    // Allow requests with no origin (like mobile apps or curl requests)
    if (!origin) return callback(null, true);
    
    if (allowedOrigins.indexOf(origin) === -1 && process.env.NODE_ENV === 'production') {
      const msg = 'The CORS policy for this site does not allow access from the specified Origin.';
      return callback(new Error(msg), false);
    }
    return callback(null, true);
  },
  credentials: true
}));

app.use(express.json());

app.get('/', (req, res) => {
  res.send('TCE Connect Backend API is running');
});

// User routes
const userRoutes = require('./routes/user');
app.use('/api/users', userRoutes);

// Event routes
const eventRoutes = require('./routes/event');
app.use('/api/events', eventRoutes);
app.use('/api', require('./routes/team'));

// Club routes
const clubRoutes = require('./routes/club');
app.use('/api/clubs', clubRoutes);

// Admin routes
const adminRoutes = require('./routes/admin');
app.use('/api/admin', adminRoutes);


app.use((err, req, res, next) => {
  if (err.status === 400) return res.status(400).json({ error: 'Invalid request' });
  res.status(500).json({ error: 'Server error' });
});

module.exports = app;
