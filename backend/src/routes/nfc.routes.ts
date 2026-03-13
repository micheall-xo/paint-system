import { Router } from 'express';
import nfcService from '../services/nfc.service';
import { authenticate } from '../middleware/auth.middleware';
import { z } from 'zod';

const router = Router();

const scanSchema = z.object({
  tagUid: z.string().min(1),
  batchId: z.string().uuid().optional(),
  scanType: z.enum(['production', 'shipment', 'inventory', 'return']),
  location: z.object({
    lat: z.number(),
    lng: z.number(),
  }).optional(),
  deviceInfo: z.any().optional(),
  imageHash: z.string().optional(),
});

type ScanPayload = z.infer<typeof scanSchema>;

// Register NFC tag (admin/manager only)
router.post('/register', authenticate, async (req: any, res, next) => {
  try {
    if (!['admin', 'manager'].includes(req.user.role)) {
      return res.status(403).json({ error: 'Insufficient permissions' });
    }

    const { tagUid, batchId } = req.body;
    if (!tagUid || !batchId) {
      return res.status(400).json({ error: 'tagUid and batchId required' });
    }

    const result = await nfcService.registerTag(tagUid, batchId, req.user.userId);
    res.status(201).json(result);
  } catch (error) {
    next(error);
  }
});

// Scan NFC tag
router.post('/scan', authenticate, async (req: any, res, next) => {
  try {
    const scanData: ScanPayload = scanSchema.parse(req.body);
    const result = await nfcService.scanTag(scanData, req.user.userId);
    res.json(result);
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Validation error', details: error.errors });
    }
    next(error);
  }
});

// Get tag information
router.get('/tag/:tagUid', authenticate, async (req, res, next) => {
  try {
    const result = await nfcService.getTagInfo(req.params.tagUid);
    res.json(result);
  } catch (error) {
    next(error);
  }
});

export default router;
