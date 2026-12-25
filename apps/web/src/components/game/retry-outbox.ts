import { api, toApiError } from '@/lib/api';

interface PendingRetry {
  userId: number;
  choicePointId: number;
  requestKey: string;
}
const KEY = 'svh:pending-retries';

function read(): PendingRetry[] {
  try {
    const list: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
    return Array.isArray(list) ? (list as PendingRetry[]) : [];
  } catch {
    return [];
  }
}
function write(list: PendingRetry[]): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // Storage can be full or blocked; the retry is then only sent once.
  }
}

/**
 * "Thử lại" never waits for the network (US-17 AC2): the retry is written down first
 * and sent when possible, even after closing the tab. Sending twice is harmless.
 */
export function recordRetry(retry: PendingRetry): Promise<void> {
  write([...read(), retry]);
  return flushRetries(retry.userId);
}

export async function flushRetries(userId: number): Promise<void> {
  for (const retry of read().filter((r) => r.userId === userId)) {
    try {
      await api.post(`/choice-points/${retry.choicePointId}/retry`, {
        requestKey: retry.requestKey,
      });
    } catch (reason) {
      const { status } = toApiError(reason);
      if (status === 0 || status === 401 || status >= 500) return; // later
    }
    write(read().filter((r) => r.requestKey !== retry.requestKey));
  }
}
