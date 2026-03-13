import { Router } from 'express';
import ledgerService from '../services/ledger.service';
import { authenticate, requireRole } from '../middleware/auth.middleware';

const router = Router();

// All ledger routes require admin authentication
router.use(authenticate);
router.use(requireRole('admin'));

// Get ledger chain
router.get('/chain', async (req, res, next) => {
  try {
    const limit = parseInt(req.query.limit as string) || 100;
    const offset = parseInt(req.query.offset as string) || 0;
    const result = await ledgerService.getLedgerChain(limit, offset);
    res.json(result);
  } catch (error) {
    next(error);
  }
});

// Verify integrity
router.get('/verify', async (req, res, next) => {
  try {
    const result = await ledgerService.verifyIntegrity();
    res.json(result);
  } catch (error) {
    next(error);
  }
});

// Get transaction by entity
router.get('/transaction', async (req, res, next) => {
  try {
    const { entityType, entityId } = req.query;
    if (!entityType || !entityId) {
      return res.status(400).json({ error: 'entityType and entityId required' });
    }
    const result = await ledgerService.getTransactionByEntity(
      entityType as string,
      entityId as string
    );
    res.json(result);
  } catch (error) {
    next(error);
  }
});

// Integrity check endpoint
router.get('/integrity-check', async (req, res, next) => {
  try {
    const result = await ledgerService.verifyIntegrity();
    res.json({
      ...result,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    next(error);
  }
});

export default router;
