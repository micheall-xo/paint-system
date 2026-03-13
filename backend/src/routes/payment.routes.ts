import { Router } from 'express';
import paymentService from '../services/payment.service';
import { authenticate } from '../middleware/auth.middleware';
import { z } from 'zod';

const router = Router();

const createIntentSchema = z.object({
  orderId: z.string().uuid(),
  amount: z.number().positive(),
  currency: z.string().optional(),
  customerEmail: z.string().email(),
  metadata: z.any().optional(),
  provider: z.enum(['stripe', 'paypal', 'mtn_momo', 'card', 'bank_transfer']).optional(),
  phoneNumber: z.string().optional(),
  country: z.string().optional(),
});

type CreateIntentPayload = z.infer<typeof createIntentSchema>;

// Create payment intent
router.get('/methods', authenticate, async (req, res) => {
  res.json([
    { id: 'stripe', label: 'Stripe Card', type: 'card' },
    { id: 'paypal', label: 'PayPal', type: 'wallet' },
    { id: 'mtn_momo', label: 'MTN Mobile Money (Rwanda)', type: 'mobile_money' },
    { id: 'bank_transfer', label: 'Bank Transfer', type: 'bank' },
  ]);
});

router.post('/create-intent', authenticate, async (req: any, res, next) => {
  try {
    const data: CreateIntentPayload = createIntentSchema.parse(req.body);
    const result = await paymentService.createPaymentIntent(data);
    res.json(result);
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return res.status(400).json({ error: 'Validation error', details: error.errors });
    }
    next(error);
  }
});

// Confirm payment (webhook or manual)
router.post('/confirm', authenticate, async (req: any, res, next) => {
  try {
    const { paymentIntentId } = req.body;
    if (!paymentIntentId) {
      return res.status(400).json({ error: 'paymentIntentId required' });
    }

    const result = await paymentService.confirmPayment(paymentIntentId);
    res.json(result);
  } catch (error) {
    next(error);
  }
});

// Get transaction
router.get('/:transactionId', authenticate, async (req: any, res, next) => {
  try {
    const result = await paymentService.getTransaction(req.params.transactionId);
    
    // Only allow user to see their own transactions unless admin
    if (req.user.role !== 'admin' && result.user_id !== req.user.userId) {
      return res.status(403).json({ error: 'Access denied' });
    }

    res.json(result);
  } catch (error) {
    next(error);
  }
});

// Refund transaction (admin only)
router.post('/:transactionId/refund', authenticate, async (req: any, res, next) => {
  try {
    if (req.user.role !== 'admin') {
      return res.status(403).json({ error: 'Admin access required' });
    }

    const { amount } = req.body;
    const result = await paymentService.refundTransaction(
      req.params.transactionId,
      amount,
      req.user.userId
    );
    res.json(result);
  } catch (error) {
    next(error);
  }
});

export default router;
