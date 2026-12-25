import { AgentReadyPackage } from '@src/features/XIT/ACT/agent-sync';

type QueueEntry = Pick<AgentReadyPackage, 'messageId' | 'ready'>;

export function readyMessageIds(entries: QueueEntry[]) {
  return entries.filter(x => x.ready).map(x => x.messageId);
}

// Readiness is checked again before each act: an earlier act of the same run can
// send the ship away, or the player can dismiss a later act while the run goes on.
export function nextReadyMessageId(queue: string[], current: string, entries: QueueEntry[]) {
  const ready = new Set(readyMessageIds(entries));
  return queue.slice(queue.indexOf(current) + 1).find(x => ready.has(x));
}
