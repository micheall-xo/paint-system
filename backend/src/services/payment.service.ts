import Stripe from 'stripe';
import { pool } from '../config/database';
import { createError } from '../middleware/error.middleware';
import ledgerService from './ledger.service';
import notificationService from './notification.service';
import { v4 as uuidv4 } from 'uuid';

const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || '', {
  apiVersion: '2023-10-16',
});

export interface CreatePaymentIntentData {
  orderId: string;
  amount: number;
  currency?: string;
  customerEmail: string;
  metadata?: any;
  provider?: 'stripe' | 'paypal' | 'mtn_momo' | 'card' | 'bank_transfer';
  phoneNumber?: string;
  country?: string;
}

export class PaymentService {
  async createPaymentIntent(data: CreatePaymentIntentData) {
    const {
      orderId,
      amount,
      currency = 'usd',
      customerEmail,
      metadata,
      provider = 'stripe',
      phoneNumber,
      country,
    } = data;

    // Verify order exists
    const orderResult = await pool.query(
      'SELECT id, total_amount, customer_id, status FROM orders WHERE id = $1',
      [orderId]
    );

    if (orderResult.rows.length === 0) {
      throw createError('Order not found', 404);
    }

    const order = orderResult.rows[0];

    if (order.status !== 'pending') {
      throw createError('Order is not in pending status', 400);
    }

    if (provider !== 'stripe') {
      const mockIntentId = `mock_${provider}_${Date.now()}`;
      const transactionHash = this.generateTransactionHash(orderId, amount, mockIntentId);

      const transactionResult = await pool.query(
        `INSERT INTO payment_transactions 
         (transaction_hash, user_id, order_id, amount, currency, payment_method, payment_intent_id, status, provider_response)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending', $8)
         RETURNING *`,
        [
          transactionHash,
          order.customer_id,
          orderId,
          amount,
          currency.toUpperCase(),
          provider,
          mockIntentId,
          JSON.stringify({
            provider,
            phoneNumber: phoneNumber || null,
            country: country || null,
            note: 'Sandbox simulated intent',
          }),
        ]
      );

      await ledgerService.createTransaction(
        'payment_created',
        'payment_transactions',
        transactionResult.rows[0].id,
        { orderId, amount, provider },
        order.customer_id
      );

      return {
        clientSecret: null,
        transactionId: transactionResult.rows[0].id,
        paymentIntentId: mockIntentId,
        approvalUrl: provider === 'paypal' ? 'https://www.sandbox.paypal.com/' : null,
        provider,
      };
    }

    if (!process.env.STRIPE_SECRET_KEY) {
      const mockIntentId = `mock_stripe_${Date.now()}`;
      const transactionHash = this.generateTransactionHash(orderId, amount, mockIntentId);
      const transactionResult = await pool.query(
        `INSERT INTO payment_transactions 
         (transaction_hash, user_id, order_id, amount, currency, payment_method, payment_intent_id, status)
         VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending')
         RETURNING *`,
        [transactionHash, order.customer_id, orderId, amount, currency.toUpperCase(), 'stripe', mockIntentId]
      );

      await ledgerService.createTransaction(
        'payment_created',
        'payment_transactions',
        transactionResult.rows[0].id,
        { orderId, amount, provider: 'stripe' },
        order.customer_id
      );

      return {
        clientSecret: null,
        transactionId: transactionResult.rows[0].id,
        paymentIntentId: mockIntentId,
        provider: 'stripe',
      };
    }

    // Create Stripe payment intent
    const paymentIntent = await stripe.paymentIntents.create({
      amount: Math.round(amount * 100), // Convert to cents
      currency,
      metadata: {
        orderId,
        customerEmail,
        ...metadata,
      },
      receipt_email: customerEmail,
    });

    // Create payment transaction record
    const transactionHash = this.generateTransactionHash(orderId, amount, paymentIntent.id);

    const transactionResult = await pool.query(
      `INSERT INTO payment_transactions 
       (transaction_hash, user_id, order_id, amount, currency, payment_method, payment_intent_id, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [
        transactionHash,
        order.customer_id,
        orderId,
        amount,
        currency.toUpperCase(),
        'stripe',
        paymentIntent.id,
        'pending',
      ]
    );

    // Add to ledger
    await ledgerService.createTransaction(
      'payment_created',
      'payment_transactions',
      transactionResult.rows[0].id,
      { orderId, amount, paymentIntentId: paymentIntent.id },
      order.customer_id
    );

    return {
      clientSecret: paymentIntent.client_secret,
      transactionId: transactionResult.rows[0].id,
      paymentIntentId: paymentIntent.id,
      provider: 'stripe',
    };
  }

  async confirmPayment(paymentIntentId: string) {
    if (paymentIntentId.startsWith('mock_')) {
      const transactionResult = await pool.query(
        'SELECT * FROM payment_transactions WHERE payment_intent_id = $1',
        [paymentIntentId]
      );

      if (transactionResult.rows.length === 0) {
        throw createError('Transaction not found', 404);
      }

      const transaction = transactionResult.rows[0];

      await pool.query(
        'UPDATE payment_transactions SET status = $1, updated_at = NOW() WHERE id = $2',
        ['completed', transaction.id]
      );

      await pool.query(
        'UPDATE orders SET status = $1, updated_at = NOW() WHERE id = $2',
        ['paid', transaction.order_id]
      );

      await ledgerService.createTransaction(
        'payment_completed',
        'payment_transactions',
        transaction.id,
        { orderId: transaction.order_id, amount: transaction.amount, provider: transaction.payment_method },
        transaction.user_id
      );

      await this.sendPaymentCompletedNotifications(transaction);

      return {
        transactionId: transaction.id,
        status: 'completed',
        paymentIntent: 'succeeded',
      };
    }

    // Retrieve payment intent from Stripe
    const paymentIntent = await stripe.paymentIntents.retrieve(paymentIntentId);

    // Find transaction
    const transactionResult = await pool.query(
      'SELECT * FROM payment_transactions WHERE payment_intent_id = $1',
      [paymentIntentId]
    );

    if (transactionResult.rows.length === 0) {
      throw createError('Transaction not found', 404);
    }

    const transaction = transactionResult.rows[0];

    // Update transaction status based on Stripe status
    let status = 'processing';
    if (paymentIntent.status === 'succeeded') {
      status = 'completed';
    } else if (paymentIntent.status === 'canceled') {
      status = 'failed';
    }

    await pool.query(
      'UPDATE payment_transactions SET status = $1, updated_at = NOW() WHERE id = $2',
      [status, transaction.id]
    );

    // Update order status if payment succeeded
    if (status === 'completed') {
      await pool.query(
        'UPDATE orders SET status = $1, updated_at = NOW() WHERE id = $2',
        ['paid', transaction.order_id]
      );

      // Add to ledger
      await ledgerService.createTransaction(
        'payment_completed',
        'payment_transactions',
        transaction.id,
        { orderId: transaction.order_id, amount: transaction.amount },
        transaction.user_id
      );

      await this.sendPaymentCompletedNotifications(transaction);
    }

    return {
      transactionId: transaction.id,
      status,
      paymentIntent: paymentIntent.status,
    };
  }

  async refundTransaction(transactionId: string, userId: string, amount?: number) {
    const transactionResult = await pool.query(
      'SELECT * FROM payment_transactions WHERE id = $1',
      [transactionId]
    );

    if (transactionResult.rows.length === 0) {
      throw createError('Transaction not found', 404);
    }

    const transaction = transactionResult.rows[0];

    if (transaction.status !== 'completed') {
      throw createError('Only completed transactions can be refunded', 400);
    }

    const isMockIntent = typeof transaction.payment_intent_id === 'string'
      && transaction.payment_intent_id.startsWith('mock_');
    const hasStripeKey = Boolean(process.env.STRIPE_SECRET_KEY);

    if (!hasStripeKey || isMockIntent) {
      const refundAmount = amount ?? transaction.amount;
      const mockRefundId = `mock_refund_${Date.now()}`;

      await pool.query(
        'UPDATE payment_transactions SET status = $1, updated_at = NOW() WHERE id = $2',
        ['refunded', transactionId]
      );

      await this.updateOrderRefundStatus(transaction.order_id);

      await ledgerService.createTransaction(
        'payment_refunded',
        'payment_transactions',
        transactionId,
        { refundId: mockRefundId, amount: refundAmount, provider: transaction.payment_method },
        userId
      );

      await this.sendRefundNotifications(transaction, refundAmount, userId);

      return {
        refundId: mockRefundId,
        amount: refundAmount,
        status: 'succeeded',
        provider: transaction.payment_method,
        mock: true,
      };
    }

    // Process refund through Stripe
    const refundAmount = amount ? Math.round(amount * 100) : undefined;
    const refund = await stripe.refunds.create({
      payment_intent: transaction.payment_intent_id,
      amount: refundAmount,
    });

    // Update transaction status
    await pool.query(
      'UPDATE payment_transactions SET status = $1, updated_at = NOW() WHERE id = $2',
      ['refunded', transactionId]
    );

    await this.updateOrderRefundStatus(transaction.order_id);

    // Add to ledger
    await ledgerService.createTransaction(
      'payment_refunded',
      'payment_transactions',
      transactionId,
      { refundId: refund.id, amount: refund.amount / 100 },
      userId
    );

    await this.sendRefundNotifications(transaction, refund.amount / 100, userId);

    return {
      refundId: refund.id,
      amount: refund.amount / 100,
      status: refund.status,
    };
  }

  async getTransaction(transactionId: string) {
    const result = await pool.query(
      'SELECT * FROM payment_transactions WHERE id = $1',
      [transactionId]
    );

    if (result.rows.length === 0) {
      throw createError('Transaction not found', 404);
    }

    return result.rows[0];
  }

  private generateTransactionHash(
    orderId: string,
    amount: number,
    paymentIntentId: string
  ): string {
    const { generateHash } = require('../utils/hashing.util');
    return generateHash(`${orderId}${amount}${paymentIntentId}${Date.now()}`);
  }

  private async updateOrderRefundStatus(orderId?: string | null) {
    if (!orderId) return;
    await pool.query(
      'UPDATE orders SET status = $1, updated_at = NOW() WHERE id = $2',
      ['cancelled', orderId]
    );
  }

  private async sendPaymentCompletedNotifications(transaction: any) {
    await Promise.all([
      notificationService.createNotification({
        userId: transaction.user_id,
        title: 'Payment completed',
        message: `Your payment for order ${transaction.order_id} was confirmed.`,
        category: 'payment',
        route: '/customer/orders',
        sourceType: 'payment',
        sourceId: transaction.id,
      }),
      notificationService.createNotificationsForRoles(
        ['admin'],
        {
          title: 'Payment received',
          message: `Payment ${transaction.transaction_hash} was completed successfully.`,
          category: 'payment',
          route: '/admin/transactions',
          sourceType: 'payment',
          sourceId: transaction.id,
          metadata: {
            orderId: transaction.order_id,
            amount: transaction.amount,
          },
        }
      ),
    ]);
  }

  private async sendRefundNotifications(transaction: any, amount: number, createdBy: string) {
    await notificationService.createNotification({
      userId: transaction.user_id,
      title: 'Refund processed',
      message: `A refund of ${Number(amount).toFixed(2)} ${transaction.currency} was processed for your order.`,
      category: 'payment',
      route: '/customer/orders',
      sourceType: 'payment',
      sourceId: transaction.id,
      metadata: {
        amount,
      },
      createdBy,
    });
  }
}

export default new PaymentService();
