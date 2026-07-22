const dotenv = require('dotenv');
dotenv.config();

const express = require('express');
const cors = require('cors');
const { connectDB } = require('./config/database');

connectDB();

const app = express();

const allowedOrigins = process.env.FRONTEND_URL
  ? process.env.FRONTEND_URL.split(',').map((url) => url.trim()).filter(Boolean)
  : [];

// Match exact origins OR Vercel preview URLs for the same project
const isAllowedOrigin = (origin) => {
  if (!origin) return true;
  if (allowedOrigins.length === 0) return true;
  if (allowedOrigins.includes(origin)) return true;
  // Allow all Vercel preview deployments: hr-portal-project-git-*
  if (/^https:\/\/hr-portal-project(-git-[a-z0-9-]+)?-hemanth-konduris-projects\.vercel\.app$/.test(origin)) return true;
  if (/^https:\/\/hr-portal-project[a-z0-9-]*\.vercel\.app$/.test(origin)) return true;
  return false;
};

app.use(cors({
  origin: (origin, callback) => {
    if (isAllowedOrigin(origin)) callback(null, true);
    else callback(new Error('Not allowed by CORS'));
  },
  credentials: true,
  optionsSuccessStatus: 204,
}));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use('/uploads', express.static('uploads'));

// ── Active Routes ──────────────────────────────────────────
app.use('/api/auth', require('./routes/auth'));
app.use('/api/users', require('./routes/employees'));

// ── Coming Soon (will be added module by module) ───────────
app.use('/api/attendance', require('./routes/attendance'));
app.use('/api/leaves', require('./routes/leaves'));
app.use('/api/payslips', require('./routes/payslips'));
app.use('/api/documents', require('./routes/documents'));
app.use('/api/announcements', require('./routes/announcements'));
app.use('/api/feedback', require('./routes/feedback'));
app.use('/api/work-updates', require('./routes/workUpdates'));
app.use('/api/performance', require('./routes/performance'));

app.get('/', (req, res) => res.json({ message: 'HR Portal API Running' }));

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
