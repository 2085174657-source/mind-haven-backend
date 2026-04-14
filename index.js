const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '.env.local') });
require('dotenv').config();
const { initDb } = require('./db');
const authMiddleware = require('./middleware/auth');

const app = express();

// Middleware
const corsOptions = {
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true
};
app.use(cors(corsOptions));
app.use(express.json());
app.use(morgan('dev'));

// Routes
const authRoutes = require('./routes/auth');
const moodRoutes = require('./routes/moods');
const chatRoutes = require('./routes/chat');
const assessmentRoutes = require('./routes/assessment');
const statsRoutes = require('./routes/stats');
const achievementsRoutes = require('./routes/achievements');

app.use('/api/auth', authRoutes);
app.use('/api/moods', authMiddleware, moodRoutes);
app.use('/api/chat', authMiddleware, chatRoutes);
app.use('/api/assessment', authMiddleware, assessmentRoutes);
app.use('/api/stats', authMiddleware, statsRoutes);
app.use('/api/achievements', authMiddleware, achievementsRoutes);

// Error Handling
app.use((err, req, res, next) => {
  const isProd = process.env.NODE_ENV === 'production';
  if (isProd) {
    console.error(err);
    res.status(500).json({ code: 500, msg: '服务器错误' });
    return;
  }
  console.error(err);
  res.status(500).json({ code: 500, msg: '服务器错误', error: err?.message || String(err) });
});

// Initialize DB and Start Server
const PORT = process.env.PORT || 5000;
initDb().then(() => {
  app.listen(PORT, () => {
    console.log(`Server is running on http://localhost:${PORT}`);
  });
});
