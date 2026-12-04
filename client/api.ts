import { hc, type ClientResponse } from 'hono/client';
import type { AppType } from '../server/app.ts';

// Relative base URL: the app is served under the Home Assistant ingress prefix.
const client = hc<AppType>('./');

export const api = client.api;

export class ApiError extends Error {
  readonly status: number;
  readonly body: unknown;

  constructor(status: number, message: string, body: unknown) {
    super(message);
    this.status = status;
    this.body = body;
  }
}

type SuccessStatus = 200 | 201 | 204;

/** Body type of the successful responses of a route. */
export type SuccessBody<R> =
  R extends ClientResponse<infer Body, infer Status, infer _Format> ? (Status extends SuccessStatus ? Body : never) : never;

/** Returns the JSON body of a successful response, or throws an ApiError. */
export async function unwrap<R extends ClientResponse<unknown, number, string>>(
  responsePromise: Promise<R>,
): Promise<SuccessBody<R>> {
  const response = await responsePromise;
  if (response.status === 204) {
    return undefined as SuccessBody<R>;
  }
  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    // Not JSON.
  }
  if (!response.ok) {
    const message =
      typeof body === 'object' && body !== null && 'error' in body && typeof body.error === 'string'
        ? body.error
        : `HTTP ${response.status}`;
    throw new ApiError(response.status, message, body);
  }
  return body as SuccessBody<R>;
}

/** A French message for an error shown to the family. */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401 || error.status === 403) {
      return 'Accès refusé. Ouvrez my-upkeep depuis Home Assistant.';
    }
    if (error.status === 404) {
      return "Cet élément n'existe plus.";
    }
    if (error.status >= 500) {
      return 'Le serveur a rencontré une erreur. Réessayez dans un instant.';
    }
    return 'La saisie est incorrecte.';
  }
  return 'Connexion impossible. Vérifiez le réseau et réessayez.';
}
