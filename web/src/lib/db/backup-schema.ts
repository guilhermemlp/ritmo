/** Validação do backup (zod). Carregado só ao restaurar, para não pesar na abertura do app. */
import { z } from 'zod';

const rel = z.number().int().min(1).max(5);
const slotZ = z.enum(['morning', 'midday', 'evening']);
const checkInZ = z.object({
  id: z.string().min(1), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), slot: slotZ, status: z.enum(['draft', 'complete']),
  createdAt: z.string(), updatedAt: z.string(), durationSec: z.number().optional(), answers: z.record(z.unknown()),
});
const episodeZ = z.object({
  id: z.string().min(1), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), occurredAt: z.string(), urgency: rel,
  before: z.array(z.string()), sought: z.string().optional(), outcome: z.enum(['completed', 'interrupted', 'not_completed']).optional(),
  after: z.string().optional(), noteId: z.string().optional(),
});
const noteZ = z.object({
  id: z.string().min(1), date: z.string(), createdAt: z.string(), updatedAt: z.string(), title: z.string(), text: z.string(),
  mood: rel.optional(), tags: z.array(z.string()), pinned: z.boolean(),
});
const factorZ = z.object({ id: z.string().min(1), kind: z.enum(['substance', 'trigger', 'activity', 'tag']), label: z.string(), active: z.boolean() });
const pauseZ = z.object({ id: z.string().min(1), startDate: z.string(), endDate: z.string().optional(), createdAt: z.string() });
export const backupZ = z.object({
  app: z.literal('ritmo'), formatVersion: z.number().int(), schemaVersion: z.number().int(), exportedAt: z.string(),
  settings: z.object({ id: z.literal('singleton') }).passthrough(),
  checkIns: z.array(checkInZ), episodes: z.array(episodeZ), notes: z.array(noteZ), factors: z.array(factorZ), pauses: z.array(pauseZ),
});

export const backupHeadZ = z.object({ app: z.literal('ritmo'), formatVersion: z.number() });
