const express = require('express');
const cors = require('cors');
require('dotenv').config();

const { initDb } = require('./db');
const { authMiddleware } = require('./utils/auth');
const ordersRouter = require('./routes/orders');
const inventoryRouter = require('./routes/inventory');
const pricingRouter = require('./routes/pricing');
const storeRouter = require('./routes/store');
const authRouter = require('./routes/auth');

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json());

// Routes
app.use('/api/auth', authRouter);

// Protected Core Routes (Authentication Required)
app.use('/api/orders', authMiddleware, ordersRouter);
app.use('/api/inventory', authMiddleware, inventoryRouter);
app.use('/api/pricing', authMiddleware, pricingRouter);
app.use('/api/store', authMiddleware, storeRouter);

// Health check endpoint
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    message: 'Washly Laundry Backend API is running smoothly',
    timestamp: new Date().toISOString(),
  });
});

// Start Server and Initialize Database
async function start() {
  try {
    // Verify database connection and tables
    await initDb();

    app.listen(PORT, () => {
      console.log(`===============================================`);
      console.log(`🧺 Washly Laundry Backend API is live!`);
      console.log(`📡 URL: http://localhost:${PORT}`);
      console.log(`===============================================`);
    });
  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
}

start();
