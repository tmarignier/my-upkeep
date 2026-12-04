import { hc } from 'hono/client';
import type { AppType } from '../server/app.ts';

// Relative base URL: the app is served under the Home Assistant ingress prefix.
const client = hc<AppType>('./');

export const api = client.api;

export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** Returns the JSON body of a successful response, or throws an ApiError. */
export async function unwrap<T>(responsePromise: Promise<{ ok: boolean; status: number; json(): Promise<T> }>): Promise<T> {
  const response = await responsePromise;
  if (!response.ok) {
    let message = `HTTP ${response.status}`;
    try {
      const body: unknown = await response.json();
      if (typeof body === 'object' && body !== null && 'error' in body && typeof body.error === 'string') {
        message = body.error;
      }
    } catch {
      // Not JSON: keep the status message.
    }
    throw new ApiError(response.status, message);
  }
  return response.json();
}
