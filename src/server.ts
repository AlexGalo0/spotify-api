import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import * as dotenv from 'dotenv';
import authRoutes from './routes/auth.js';
import roastRoutes from './routes/roast.js';
import aiRoutes from './routes/ai.js';
import { requireAuth } from './middleware/auth.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

// Allow multiple frontend URLs (local + Vercel)
const frontendURLs = (process.env.FRONTEND_URL || 'http://localhost:5173').split(',').map(url => url.trim().replace(/\/$/, ''));
const allowedOrigins = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  ...frontendURLs
];

app.use(cors({
  origin: (origin, callback) => {
    if (!origin || allowedOrigins.includes(origin) || origin.endsWith('.vercel.app') || origin.includes('localhost') || origin.includes('127.0.0.1')) {
      callback(null, true);
    } else {
      callback(new Error('Not allowed by CORS'));
    }
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
}));
app.use(express.json());
app.use(cookieParser());

// Base Health Check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', message: 'Spoty-Archiver API is running' });
});

// Routes Integrations
app.use('/auth', authRoutes);
app.use('/api/roast', requireAuth, roastRoutes);
app.use('/api/ai', requireAuth, aiRoutes);

// Fix para el Redirect URI que está guardado en Spotify como root directo
app.use('/callback', (req, res, next) => {
  // Mantenemos los query params intactos (ej: ?code=...)
  req.url = '/callback' + (req.url.includes('?') ? req.url.substring(req.url.indexOf('?')) : '');
  authRoutes(req, res, next);
});

if (process.env.NODE_ENV !== 'production') {
  app.listen(PORT, () => {
    console.log(`🚀 Server running on port ${PORT}`);
  });
}

export default app;
