import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { connectDB } from './config/db';
import authRoutes from './routes/authRoutes';
import logRoutes from './routes/logRoutes';
import { assertProductionSecrets } from './config/security';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;
const CORS_ORIGIN = process.env.CORS_ORIGIN || 'http://localhost:5173';

// Middleware
app.use(
  cors({
    origin: CORS_ORIGIN,
    credentials: true,
  })
);
app.use(express.json());

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'CentralLog API Server',
    timestamp: new Date().toISOString(),
  });
});

// API Routes
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/logs', logRoutes);

// Refuse to start with development secrets in production (strict mode)
try {
  assertProductionSecrets();
} catch (error) {
  console.error('[CentralLog Server] Security configuration error:', (error as Error).message);
  process.exit(1);
}

// Connect DB & Start Server
connectDB().then(() => {
  app.listen(PORT, () => {
    console.log(`[CentralLog Server] Running on http://localhost:${PORT}`);
  });
});
