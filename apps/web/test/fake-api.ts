import { vi } from 'vitest';

type Reply = { status: number; body?: unknown } | 'offline';
type Handler = (body: unknown) => Reply | Promise<Reply>;

/** Replaces fetch. Routes look like 'POST /auth/login'; unknown routes fail loudly. */
export function fakeApi(routes: Record<string, Handler | Reply>) {
  const calls: { route: string; body: unknown }[] = [];
  const table = { ...routes };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const route = `${init?.method ?? 'GET'} ${url.replace('/api/v1', '')}`;
      const body: unknown =
        typeof init?.body === 'string' ? JSON.parse(init.body) : (init?.body ?? undefined);
      calls.push({ route, body });
      const entry = table[route];
      if (!entry) throw new Error(`No fake answer for ${route}`);
      const reply = typeof entry === 'function' ? await entry(body) : entry;
      if (reply === 'offline') throw new TypeError('Failed to fetch');
      return new Response(reply.body === undefined ? null : JSON.stringify(reply.body), {
        status: reply.status,
      });
    }),
  );
  return {
    calls,
    count: (route: string) => calls.filter((c) => c.route === route).length,
    set: (route: string, reply: Handler | Reply) => {
      table[route] = reply;
    },
  };
}

export const ok = (body?: unknown): Reply => ({ status: body === undefined ? 204 : 200, body });
export const fail = (status: number, code: string, message = code, extra = {}): Reply => ({
  status,
  body: { code, message, ...extra },
});
