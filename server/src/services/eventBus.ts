import type { Response } from 'express';

export interface SseClient {
  id: string;
  userId: string;
  role: string;
  shopIds: string[];
  res: Response;
}

class EventBus {
  private clients = new Map<string, SseClient>();

  addClient(client: SseClient): void {
    this.clients.set(client.id, client);
  }

  removeClient(id: string): void {
    this.clients.delete(id);
  }

  broadcast(event: string, data: unknown, filter?: { userId?: string; shopId?: string }): void {
    const payload = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
    for (const client of this.clients.values()) {
      if (filter?.userId && client.role !== 'ADMIN' && client.userId !== filter.userId) {
        continue;
      }
      if (filter?.shopId && client.role !== 'ADMIN' && !client.shopIds.includes(filter.shopId)) {
        continue;
      }
      try {
        client.res.write(payload);
      } catch {
        this.clients.delete(client.id);
      }
    }
  }

  connectedCount(): number {
    return this.clients.size;
  }
}

export const eventBus = new EventBus();
