import { toApiError, type ApiError } from '@/lib/api';

export type Trouble = 'offline' | 'server' | 'login';

/**
 * Sends one action until the server answers. Losing the network, a server error or
 * an expired session must not lose or repeat what the player did (US-37, 49, 50):
 * the SAME request is sent again, and its request key makes repeats harmless.
 *
 * Answers such as 404 or 409 are final and are thrown to the caller.
 */
export class ReliableSender {
  /** Waits (ms) between attempts; the last one repeats. */
  static waits = [1000, 2000, 4000, 8000];
  private wake: (() => void) | undefined;
  private stopped = false;

  constructor(
    /** Tells the screen what is wrong; undefined = all is well again. */
    private readonly onTrouble: (trouble: Trouble | undefined, what: string) => void,
    /** After this many server errors in a row, give up and throw. */
    private readonly maxServerErrors = 4,
  ) {}

  async send<T>(what: string, action: () => Promise<T>): Promise<T> {
    let serverErrors = 0;
    for (let attempt = 0; ; attempt += 1) {
      try {
        const result = await action();
        if (attempt > 0) this.onTrouble(undefined, what);
        return result;
      } catch (reason) {
        const error: ApiError = toApiError(reason);
        const trouble = this.classify(error);
        if (trouble === 'server') serverErrors += 1;
        if (!trouble || this.stopped || serverErrors >= this.maxServerErrors) {
          if (attempt > 0) this.onTrouble(undefined, what);
          throw error;
        }
        this.onTrouble(trouble, what);
        await this.pause(trouble, attempt);
        if (this.stopped) throw error;
      }
    }
  }

  /** Call when the network is back, the user logged in again, or pressed "try now". */
  resume = (): void => {
    this.wake?.();
  };

  stop(): void {
    this.stopped = true;
    this.resume();
  }

  private classify(error: ApiError): Trouble | undefined {
    if (error.status === 0) return 'offline';
    if (error.status === 401) return 'login';
    return error.status >= 500 ? 'server' : undefined;
  }

  private pause(trouble: Trouble, attempt: number): Promise<void> {
    return new Promise((resolve) => {
      const { waits } = ReliableSender;
      const wait = waits[Math.min(attempt, waits.length - 1)];
      // A login has no timer: only the player can finish it.
      const timer = trouble === 'login' ? undefined : setTimeout(resolve, wait);
      this.wake = () => {
        clearTimeout(timer);
        resolve();
      };
    });
  }
}
