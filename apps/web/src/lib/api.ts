import type { ApiErrorBody } from '@su-viet/shared';

export class ApiError extends Error {
  constructor(
    /** 0 = the server could not be reached */
    readonly status: number,
    readonly body: ApiErrorBody,
  ) {
    super(body.message);
  }
  get code() {
    return this.body.code;
  }
}

const OFFLINE: ApiErrorBody = {
  code: 'NETWORK',
  message: 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.',
};
const BROKEN: ApiErrorBody = {
  code: 'INTERNAL',
  message: 'Máy chủ đang gặp sự cố. Bạn thử lại sau ít phút.',
};

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/v1${path}`, {
      method,
      cache: 'no-store',
      credentials: 'same-origin',
      ...(body === undefined
        ? {}
        : body instanceof Blob
          ? { headers: { 'Content-Type': 'application/octet-stream' }, body }
          : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
    });
  } catch {
    throw new ApiError(0, OFFLINE);
  }
  const data: unknown = await response.json().catch(() => undefined);
  if (response.ok) return data as T;
  const known = typeof data === 'object' && data !== null && 'code' in data;
  throw new ApiError(response.status, known ? (data as ApiErrorBody) : BROKEN);
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T = void>(path: string, body: unknown = {}) => request<T>('POST', path, body),
  put: <T = void>(path: string, body: unknown = {}) => request<T>('PUT', path, body),
  patch: <T = void>(path: string, body: unknown = {}) => request<T>('PATCH', path, body),
  delete: <T = void>(path: string, body?: unknown) => request<T>('DELETE', path, body),
};

export function toApiError(error: unknown): ApiError {
  return error instanceof ApiError ? error : new ApiError(500, BROKEN);
}
