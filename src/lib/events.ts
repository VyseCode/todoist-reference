export interface DomainEvent {
  type: string;
  entity: string;
  entityId: string;
  actorId: string;
  occurredAt: string;
  payload?: Record<string, unknown>;
}

/** Realtime seam: currently a logged no-op; later fans out to SSE/WebSocket without touching services. */
export function publish(event: DomainEvent): void {
  console.log(`[event] ${event.type} ${event.entity}:${event.entityId} by ${event.actorId}`);
}
