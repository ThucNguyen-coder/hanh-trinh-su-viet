import { z } from 'zod';

/** kebab-case identifier, e.g. "bach-dang-938". */
export const slugSchema = z
  .string()
  .min(1)
  .max(100)
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug chỉ gồm chữ thường, số và dấu gạch ngang');

/** Progress of one content tier of a chapter (brief section 4). */
export const tierStatusSchema = z.enum(['planned', 'prototype', 'done', 'n/a']);
export type TierStatus = z.infer<typeof tierStatusSchema>;

/** Editorial workflow of chapters, cards and dialogues (FR-ADM-02). */
export const contentStatusSchema = z.enum(['draft', 'in_review', 'published']);
export type ContentStatus = z.infer<typeof contentStatusSchema>;

/** Negative years are BCE (e.g. the Hùng Vương era). */
const yearSchema = z.number().int().min(-3000).max(2100);

/**
 * Config of the `tidal_ambush` mechanic (brief section 10).
 * These are gameplay tuning values, not historical data.
 */
export const tidalAmbushConfigSchema = z
  .object({
    tideCycleSeconds: z.number().positive().max(3600),
    highLevel: z.number(),
    lowLevel: z.number(),
    stakeSlots: z.number().int().positive().max(200),
    enemyShips: z.number().int().positive().max(200),
  })
  .strict()
  .refine((c) => c.highLevel > c.lowLevel, {
    message: 'Mực nước cao (highLevel) phải lớn hơn mực nước thấp (lowLevel)',
    path: ['highLevel'],
  });
export type TidalAmbushConfig = z.infer<typeof tidalAmbushConfigSchema>;

const chapterBaseShape = {
  slug: slugSchema,
  era: slugSchema,
  title: z.string().trim().min(1).max(200),
  years: z.object({ start: yearSchema, end: yearSchema }).strict(),
  tiers: z
    .object({
      cards: tierStatusSchema,
      roleplay: tierStatusSchema,
      game3d: tierStatusSchema,
    })
    .strict(),
  cardSlugs: z.array(slugSchema).default([]),
  dialogueRoot: z.string().min(1).max(100).nullable().default(null),
};

/**
 * One variant per mechanic. Adding a new mechanic = adding one variant here
 * plus its config schema; the rest of the system stays untouched.
 */
const chapterVariants = z.discriminatedUnion('mechanic', [
  z
    .object({
      ...chapterBaseShape,
      mechanic: z.literal('tidal_ambush'),
      mechanicConfig: tidalAmbushConfigSchema,
    })
    .strict(),
  z
    .object({
      ...chapterBaseShape,
      mechanic: z.null(),
      mechanicConfig: z.null().default(null),
    })
    .strict(),
]);

export const chapterSchema = chapterVariants.superRefine((chapter, ctx) => {
  if (chapter.years.start > chapter.years.end) {
    ctx.addIssue({
      code: 'custom',
      message: 'Năm bắt đầu không được lớn hơn năm kết thúc',
      path: ['years', 'start'],
    });
  }

  const has3dWork = chapter.tiers.game3d === 'prototype' || chapter.tiers.game3d === 'done';
  if (has3dWork && chapter.mechanic === null) {
    ctx.addIssue({
      code: 'custom',
      message: 'Chương có màn chơi 3D phải khai báo cơ chế (mechanic)',
      path: ['mechanic'],
    });
  }

  const seen = new Set<string>();
  chapter.cardSlugs.forEach((slug, index) => {
    if (seen.has(slug)) {
      ctx.addIssue({
        code: 'custom',
        message: `Thẻ "${slug}" bị lặp`,
        path: ['cardSlugs', index],
      });
    }
    seen.add(slug);
  });
});

export type Chapter = z.infer<typeof chapterSchema>;
export type ChapterInput = z.input<typeof chapterSchema>;
export type Mechanic = NonNullable<Chapter['mechanic']>;
