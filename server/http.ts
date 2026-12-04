import type { MiddlewareHandler } from 'hono';

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH']);

/** Header that marks file uploads, which cannot be sent cross-site without a CORS preflight. */
export const UPLOAD_HEADER = 'x-my-upkeep-upload';

/**
 * Writes must be JSON: other sites can send simple form posts, but not JSON
 * without a CORS preflight.
 */
export const requireJsonForWrites: MiddlewareHandler = async (c, next) => {
  if (WRITE_METHODS.has(c.req.method) && c.req.header(UPLOAD_HEADER) !== '1') {
    const contentType = c.req.header('content-type') ?? '';
    if (!/^application\/json\b/i.test(contentType)) {
      return c.json({ error: 'Content-Type must be application/json' }, 415);
    }
  }
  await next();
};
