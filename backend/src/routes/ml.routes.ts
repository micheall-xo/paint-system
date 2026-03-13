import { Router } from 'express';
import mlService from '../services/ml.service';
import { authenticate, requireRole } from '../middleware/auth.middleware';

const router = Router();

router.use(authenticate);

// Predict quality
router.post('/predict/quality', async (req: any, res, next) => {
  try {
    const { batchId, batchData } = req.body;
    if (!batchId || !batchData) {
      return res.status(400).json({ error: 'batchId and batchData required' });
    }

    const prediction = await mlService.predictQuality(batchData);
    
    // Save prediction
    const { pool } = require('../config/database');
    const modelResult = await pool.query(
      `SELECT id FROM ml_models WHERE model_type = 'quality_control' AND is_active = true LIMIT 1`
    );
    if (modelResult.rows[0]) {
      await mlService.savePrediction(
        modelResult.rows[0].id,
        batchId,
        'quality_control',
        batchData,
        prediction,
        prediction.confidence
      );
    }

    res.json(prediction);
  } catch (error) {
    next(error);
  }
});

// Detect anomaly
router.post('/predict/anomaly', async (req: any, res, next) => {
  try {
    const scanData = req.body;
    const prediction = await mlService.detectAnomaly(scanData);
    res.json(prediction);
  } catch (error) {
    next(error);
  }
});

// Forecast demand
router.post('/predict/demand', requireRole('admin', 'manager'), async (req: any, res, next) => {
  try {
    const { productId, timeframe } = req.body;
    if (!productId) {
      return res.status(400).json({ error: 'productId required' });
    }

    const forecast = await mlService.forecastDemand(productId, timeframe);
    res.json(forecast);
  } catch (error) {
    next(error);
  }
});

// Get models (admin only)
router.get('/models', requireRole('admin'), async (req, res, next) => {
  try {
    const { pool } = require('../config/database');
    const result = await pool.query(
      'SELECT * FROM ml_models ORDER BY deployed_at DESC'
    );
    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});

// Get predictions for batch
router.get('/predictions/:batchId', authenticate, async (req, res, next) => {
  try {
    const { pool } = require('../config/database');
    const result = await pool.query(
      'SELECT * FROM ml_predictions WHERE batch_id = $1 ORDER BY created_at DESC',
      [req.params.batchId]
    );
    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});

export default router;
