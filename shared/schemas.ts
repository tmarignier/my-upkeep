import { z } from 'zod';

export const meResponseSchema = z.object({
  id: z.number().int(),
  username: z.string(),
  displayName: z.string(),
  isAdmin: z.boolean(),
  notifyService: z.string().nullable(),
});
export type MeResponse = z.infer<typeof meResponseSchema>;
