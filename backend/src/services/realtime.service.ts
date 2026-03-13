import { Response } from 'express';
import { logger } from '../utils/logger';

type RealtimeEventType =
  | 'connected'
  | 'message.created'
  | 'notification.created'
  | 'fleet.location'
  | 'fleet.event';

class RealtimeService {
  private clientsByUser = new Map<string, Set<Response>>();

  subscribe(userId: string, res: Response) {
    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const clients = this.clientsByUser.get(userId) || new Set<Response>();
    clients.add(res);
    this.clientsByUser.set(userId, clients);

    this.writeEvent(res, 'connected', { ok: true, userId });

    const heartbeatId = setInterval(() => {
      if (!res.writableEnded) {
        res.write(': ping\n\n');
      }
    }, 25000);

    return () => {
      clearInterval(heartbeatId);
      const currentClients = this.clientsByUser.get(userId);
      if (!currentClients) {
        return;
      }

      currentClients.delete(res);
      if (currentClients.size === 0) {
        this.clientsByUser.delete(userId);
      }
    };
  }

  emitToUser(userId: string, eventType: RealtimeEventType, payload: unknown) {
    const clients = this.clientsByUser.get(userId);
    if (!clients || clients.size === 0) {
      return;
    }

    for (const client of clients) {
      this.writeEvent(client, eventType, payload);
    }
  }

  emitToUsers(userIds: string[], eventType: RealtimeEventType, payload: unknown) {
    for (const userId of new Set(userIds.filter(Boolean))) {
      this.emitToUser(userId, eventType, payload);
    }
  }

  private writeEvent(res: Response, eventType: RealtimeEventType, payload: unknown) {
    if (res.writableEnded) {
      return;
    }

    try {
      res.write(`event: ${eventType}\n`);
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    } catch (error) {
      logger.warn('Failed to write realtime event', {
        eventType,
        error: error instanceof Error ? error.message : String(error),
      });
      res.end();
    }
  }
}

export default new RealtimeService();
