import { PoolClient } from 'pg';
import { pool } from '../config/database';
import { createError } from '../middleware/error.middleware';
import notificationService from './notification.service';
import realtimeService from './realtime.service';

type DbClient = Pick<PoolClient, 'query'>;

type ContactRow = {
  id: string;
  email: string;
  role: string;
  first_name: string;
  last_name: string;
};

type ConversationSummaryRow = {
  id: string;
  conversation_type: string;
  direct_key: string;
  updated_at: string;
  participant_id: string | null;
  participant_email: string | null;
  participant_role: string | null;
  participant_first_name: string | null;
  participant_last_name: string | null;
  latest_message_id: string | null;
  latest_message_body: string | null;
  latest_message_created_at: string | null;
  latest_message_sender_id: string | null;
  unread_count: string | number;
};

type MessageRow = {
  id: string;
  conversation_id: string;
  sender_id: string;
  body: string;
  created_at: string;
  sender_first_name: string;
  sender_last_name: string;
  sender_email: string;
};

const getDirectKey = (userIdA: string, userIdB: string) => [userIdA, userIdB].sort().join(':');

const getPortalBasePath = (role: string) => {
  switch (role) {
    case 'admin':
      return '/admin';
    case 'manager':
    case 'qc_technician':
      return '/manager';
    case 'driver':
      return '/driver';
    case 'worker':
      return '/worker';
    case 'customer':
      return '/customer';
    default:
      return '/login';
  }
};

const getConversationRoute = (role: string, conversationId: string) =>
  `${getPortalBasePath(role)}/messages?conversation=${conversationId}`;

const summarizeMessageBody = (body: string) => {
  const normalized = body.replace(/\s+/g, ' ').trim();
  return normalized.length > 120 ? `${normalized.slice(0, 117)}...` : normalized;
};

class MessageService {
  async listContacts(userId: string, search?: string) {
    const searchValue = search?.trim();

    const result = searchValue
      ? await pool.query<ContactRow>(
          `SELECT id, email, role, first_name, last_name
           FROM users
           WHERE id <> $1
             AND is_active = true
             AND (
               email ILIKE $2
               OR first_name ILIKE $2
               OR last_name ILIKE $2
             )
           ORDER BY first_name, last_name`,
          [userId, `%${searchValue}%`]
        )
      : await pool.query<ContactRow>(
          `SELECT id, email, role, first_name, last_name
           FROM users
           WHERE id <> $1
             AND is_active = true
           ORDER BY first_name, last_name`,
          [userId]
        );

    return result.rows;
  }

  async listConversations(userId: string) {
    const result = await pool.query<ConversationSummaryRow>(this.getConversationSummaryQuery(), [userId]);
    const conversations = result.rows.map((row) => this.mapConversationSummary(row));

    return {
      conversations,
      unreadMessageCount: conversations.reduce((total, conversation) => total + conversation.unreadCount, 0),
    };
  }

  async getOrCreateDirectConversation(userId: string, participantId: string) {
    if (participantId === userId) {
      throw createError('You cannot message yourself', 400);
    }

    const participantResult = await pool.query<ContactRow>(
      `SELECT id, email, role, first_name, last_name
       FROM users
       WHERE id = $1
         AND is_active = true
       LIMIT 1`,
      [participantId]
    );

    if (participantResult.rows.length === 0) {
      throw createError('Recipient not found', 404);
    }

    const directKey = getDirectKey(userId, participantId);
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      const conversationResult = await client.query<{ id: string }>(
        `INSERT INTO conversations (conversation_type, direct_key, created_by, updated_at)
         VALUES ('direct', $1, $2, NOW())
         ON CONFLICT (direct_key)
         DO UPDATE SET direct_key = EXCLUDED.direct_key
         RETURNING id`,
        [directKey, userId]
      );

      const conversationId = conversationResult.rows[0].id;

      await client.query(
        `INSERT INTO conversation_participants (conversation_id, user_id, joined_at, last_read_at)
         VALUES
           ($1, $2, NOW(), NOW()),
           ($1, $3, NOW(), NOW())
         ON CONFLICT (conversation_id, user_id) DO NOTHING`,
        [conversationId, userId, participantId]
      );

      await client.query('COMMIT');

      const summary = await this.getConversationSummary(userId, conversationId);
      if (!summary) {
        throw createError('Conversation not found', 404);
      }

      return summary;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async getConversationSummary(userId: string, conversationId: string) {
    const result = await pool.query<ConversationSummaryRow>(
      `${this.getConversationSummaryQuery()} AND c.id = $2`,
      [userId, conversationId]
    );

    if (result.rows.length === 0) {
      return null;
    }

    return this.mapConversationSummary(result.rows[0]);
  }

  async getConversationMessages(userId: string, conversationId: string, limit = 100) {
    await this.ensureParticipant(pool, conversationId, userId);

    const safeLimit = Math.min(200, Math.max(1, limit));
    const result = await pool.query<MessageRow>(
      `SELECT *
       FROM (
         SELECT
           m.id,
           m.conversation_id,
           m.sender_id,
           m.body,
           m.created_at,
           u.first_name AS sender_first_name,
           u.last_name AS sender_last_name,
           u.email AS sender_email
         FROM messages m
         JOIN users u ON u.id = m.sender_id
         WHERE m.conversation_id = $1
         ORDER BY m.created_at DESC
         LIMIT $2
       ) recent
       ORDER BY recent.created_at ASC`,
      [conversationId, safeLimit]
    );

    return result.rows;
  }

  async markConversationRead(userId: string, conversationId: string) {
    const result = await pool.query(
      `UPDATE conversation_participants
       SET last_read_at = NOW()
       WHERE conversation_id = $1
         AND user_id = $2
       RETURNING conversation_id`,
      [conversationId, userId]
    );

    if (result.rows.length === 0) {
      throw createError('Conversation not found', 404);
    }

    return { ok: true };
  }

  async sendMessage(senderId: string, conversationId: string, body: string) {
    const client = await pool.connect();

    try {
      await client.query('BEGIN');

      await this.ensureParticipant(client, conversationId, senderId);

      const insertedMessage = await client.query<MessageRow>(
        `INSERT INTO messages (conversation_id, sender_id, body)
         VALUES ($1, $2, $3)
         RETURNING id, conversation_id, sender_id, body, created_at`,
        [conversationId, senderId, body.trim()]
      );

      await client.query(
        `UPDATE conversations
         SET updated_at = NOW()
         WHERE id = $1`,
        [conversationId]
      );

      await client.query(
        `UPDATE conversation_participants
         SET last_read_at = NOW()
         WHERE conversation_id = $1
           AND user_id = $2`,
        [conversationId, senderId]
      );

      const senderResult = await client.query<ContactRow>(
        `SELECT id, email, role, first_name, last_name
         FROM users
         WHERE id = $1
         LIMIT 1`,
        [senderId]
      );

      const recipientResult = await client.query<ContactRow>(
        `SELECT u.id, u.email, u.role, u.first_name, u.last_name
         FROM conversation_participants cp
         JOIN users u ON u.id = cp.user_id
         WHERE cp.conversation_id = $1
           AND cp.user_id <> $2`,
        [conversationId, senderId]
      );

      const messageResult = await client.query<MessageRow>(
        `SELECT
           m.id,
           m.conversation_id,
           m.sender_id,
           m.body,
           m.created_at,
           u.first_name AS sender_first_name,
           u.last_name AS sender_last_name,
           u.email AS sender_email
         FROM messages m
         JOIN users u ON u.id = m.sender_id
         WHERE m.id = $1
         LIMIT 1`,
        [insertedMessage.rows[0].id]
      );

      await client.query('COMMIT');

      const sender = senderResult.rows[0];
      const senderName = [sender?.first_name, sender?.last_name].filter(Boolean).join(' ').trim() || sender?.email || 'A user';

      await notificationService.createNotifications(
        recipientResult.rows.map((recipient) => ({
          userId: recipient.id,
          title: `New message from ${senderName}`,
          message: summarizeMessageBody(body),
          category: 'message',
          route: getConversationRoute(recipient.role, conversationId),
          sourceType: 'message',
          sourceId: insertedMessage.rows[0].id,
          metadata: {
            conversationId,
            senderId,
          },
          createdBy: senderId,
        }))
      );

      realtimeService.emitToUsers(
        [senderId, ...recipientResult.rows.map((recipient) => recipient.id)],
        'message.created',
        {
          conversationId,
          message: messageResult.rows[0],
        }
      );

      return messageResult.rows[0];
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  private async ensureParticipant(client: DbClient, conversationId: string, userId: string) {
    const result = await client.query(
      `SELECT 1
       FROM conversation_participants
       WHERE conversation_id = $1
         AND user_id = $2
       LIMIT 1`,
      [conversationId, userId]
    );

    if (result.rows.length === 0) {
      throw createError('Conversation not found', 404);
    }
  }

  private getConversationSummaryQuery() {
    return `
      SELECT
        c.id,
        c.conversation_type,
        c.direct_key,
        c.updated_at,
        other.id AS participant_id,
        other.email AS participant_email,
        other.role AS participant_role,
        other.first_name AS participant_first_name,
        other.last_name AS participant_last_name,
        latest.id AS latest_message_id,
        latest.body AS latest_message_body,
        latest.created_at AS latest_message_created_at,
        latest.sender_id AS latest_message_sender_id,
        COALESCE(unread.unread_count, 0) AS unread_count
      FROM conversation_participants cp
      JOIN conversations c ON c.id = cp.conversation_id
      LEFT JOIN LATERAL (
        SELECT u.id, u.email, u.role, u.first_name, u.last_name
        FROM conversation_participants cp2
        JOIN users u ON u.id = cp2.user_id
        WHERE cp2.conversation_id = c.id
          AND cp2.user_id <> $1
        LIMIT 1
      ) other ON true
      LEFT JOIN LATERAL (
        SELECT m.id, m.body, m.created_at, m.sender_id
        FROM messages m
        WHERE m.conversation_id = c.id
        ORDER BY m.created_at DESC
        LIMIT 1
      ) latest ON true
      LEFT JOIN LATERAL (
        SELECT COUNT(*) AS unread_count
        FROM messages m2
        WHERE m2.conversation_id = c.id
          AND m2.sender_id <> $1
          AND (cp.last_read_at IS NULL OR m2.created_at > cp.last_read_at)
      ) unread ON true
      WHERE cp.user_id = $1
    `;
  }

  private mapConversationSummary(row: ConversationSummaryRow) {
    return {
      id: row.id,
      conversationType: row.conversation_type,
      directKey: row.direct_key,
      updatedAt: row.updated_at,
      participant: row.participant_id
        ? {
            id: row.participant_id,
            email: row.participant_email,
            role: row.participant_role,
            firstName: row.participant_first_name,
            lastName: row.participant_last_name,
          }
        : null,
      latestMessage: row.latest_message_id
        ? {
            id: row.latest_message_id,
            body: row.latest_message_body,
            createdAt: row.latest_message_created_at,
            senderId: row.latest_message_sender_id,
          }
        : null,
      unreadCount: Number(row.unread_count || 0),
    };
  }
}

export default new MessageService();
