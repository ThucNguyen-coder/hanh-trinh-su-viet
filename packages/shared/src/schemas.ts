import { z } from 'zod';
import { GAME_CONFIG } from './config.js';

/**
 * Input rules shared by the web forms and the API, so both show the same
 * Vietnamese message for the same mistake. The API always validates again.
 */
export const ROLES = ['player', 'editor', 'admin'] as const;
export type Role = (typeof ROLES)[number];

export const VISIBILITIES = ['open', 'soon', 'hidden'] as const;
export type Visibility = (typeof VISIBILITIES)[number];

const requiredText = (label: string, max: number) =>
  z
    .string({ error: `Cần nhập ${label}` })
    .trim()
    .min(1, `Cần nhập ${label}`)
    .max(max, `Tối đa ${max} ký tự`);

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Tối đa ${max} ký tự`)
    .nullish()
    .transform((value) => value || null);

const id = z.number({ error: 'Cần chọn một mục' }).int().positive();

export const emailSchema = z
  .string({ error: 'Cần nhập email' })
  .trim()
  .toLowerCase()
  .min(1, 'Cần nhập email')
  .max(254, 'Email quá dài')
  .pipe(z.email('Email không đúng định dạng'));

export const passwordSchema = z
  .string({ error: 'Cần nhập mật khẩu' })
  .min(GAME_CONFIG.passwordMinLength, `Mật khẩu cần ít nhất ${GAME_CONFIG.passwordMinLength} ký tự`)
  // bcrypt ignores everything after 72 bytes, so refuse instead of cutting silently.
  .refine((value) => new TextEncoder().encode(value).length <= 72, 'Mật khẩu quá dài');

export const displayNameSchema = requiredText('tên hiển thị', 50);

/** What the API receives. The web form adds the "type it again" field. */
export const registerSchema = z.object({
  displayName: displayNameSchema,
  email: emailSchema,
  password: passwordSchema,
  consent: z.literal(true, { error: 'Cần đồng ý với điều khoản và chính sách quyền riêng tư' }),
});

const passwordsMatch = {
  error: 'Hai mật khẩu không khớp',
  path: ['passwordConfirm'],
  // Report the mismatch together with the other mistakes, not after them.
  when: () => true,
};

export const registerFormSchema = registerSchema
  .extend({ passwordConfirm: z.string() })
  .refine((value) => value.password === value.passwordConfirm, passwordsMatch);

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string({ error: 'Cần nhập mật khẩu' }).min(1, 'Cần nhập mật khẩu').max(200),
});

export const tokenSchema = z.object({ token: z.string().regex(/^[0-9a-f]{64}$/) });
export const emailOnlySchema = z.object({ email: emailSchema });
export const resetPasswordSchema = tokenSchema.extend({ password: passwordSchema });

export const profileSchema = z.object({ displayName: displayNameSchema });
export const passwordChangeSchema = z.object({
  currentPassword: z
    .string({ error: 'Cần nhập mật khẩu hiện tại' })
    .min(1, 'Cần nhập mật khẩu hiện tại')
    .max(200),
  password: passwordSchema,
});
export const accountDeleteSchema = z.object({
  password: z.string({ error: 'Cần nhập mật khẩu' }).min(1, 'Cần nhập mật khẩu').max(200),
});

export const answerSchema = z.object({ optionId: id, requestKey: z.uuid() });
export const trialAnswerSchema = z.object({ optionId: id });
export const retrySchema = z.object({ requestKey: z.uuid() });

// ---------------------------------------------------------------- authoring

/** Historical content carries its sources and the "needs checking" flag (US-28). */
const evidence = {
  sourceIds: z.array(id).max(50).default([]),
  needsCheck: z.boolean().default(false),
};

export const chapterCreateSchema = z.object({
  title: requiredText('tên chương', 200),
  description: requiredText('mô tả', 1000),
  era: requiredText('thời kỳ', 100),
});

export const chapterUpdateSchema = chapterCreateSchema.extend({
  intro: optionalText(10_000),
  summary: optionalText(20_000),
  ...evidence,
});

export const sceneSchema = z.object({
  title: requiredText('tên cảnh', 200),
  assetId: z.number({ error: 'Cần chọn tài nguyên 3D' }).int().positive(),
  ...evidence,
});

export const dialoguesSchema = z.object({
  lines: z
    .array(
      z.object({
        lineId: id.nullish(),
        /** null = caption, not speech */
        speaker: optionalText(100),
        content: requiredText('nội dung lời thoại', 1000),
        ...evidence,
      }),
    )
    .max(100),
});

/** Where an option leads. "end" finishes the chapter. */
export const optionTargetSchema = z.discriminatedUnion(
  'type',
  [
    z.object({ type: z.literal('scene'), sceneId: id }),
    z.object({ type: z.literal('end') }),
    z.object({ type: z.literal('ending'), endingId: id }),
  ],
  { error: 'Cần chọn nơi phương án dẫn tới' },
);
export type OptionTarget = z.infer<typeof optionTargetSchema>;

export const choicePointSchema = z.object({
  question: requiredText('câu hỏi', 500),
  options: z
    .array(
      z
        .object({
          optionId: id.nullish(),
          content: requiredText('nội dung phương án', 500),
          isCorrect: z.boolean(),
          target: optionTargetSchema,
          ...evidence,
        })
        .refine((o) => o.isCorrect === (o.target.type !== 'ending'), {
          error: 'Phương án đúng phải dẫn tới cảnh kế hoặc hết chương, phương án sai tới kết cục',
          path: ['target'],
        }),
    )
    .min(2, 'Cần ít nhất hai phương án')
    .max(6, 'Tối đa 6 phương án')
    .refine((options) => options.some((o) => o.isCorrect), 'Cần ít nhất một phương án đúng'),
});

export const endingSchema = z.object({
  title: requiredText('tiêu đề', 200),
  consequence: requiredText('hệ quả', 2000),
  explanation: requiredText('phần giải thích', 4000),
  ...evidence,
});

export const sourceSchema = z.object({
  title: requiredText('tên tài liệu', 300),
  author: optionalText(200),
  year: optionalText(50),
  pageOrUrl: requiredText('trang hoặc đường dẫn', 1000),
});

export const orderSchema = z.object({ ids: z.array(id).min(1) });
export const startSceneSchema = z.object({ sceneId: id });
export const visibilitySchema = z.object({ visibility: z.enum(VISIBILITIES) });

export const userUpdateSchema = z
  .object({ isLocked: z.boolean(), role: z.enum(ROLES) })
  .partial()
  .refine((v) => v.isLocked !== undefined || v.role !== undefined, 'Không có gì để thay đổi');

export const rejectSchema = z.object({ reason: requiredText('lý do trả lại', 1000) });
export const assetNameSchema = z.object({ name: requiredText('tên tài nguyên', 200) });

// ---------------------------------------------------------------- feedback and errors
export const FEEDBACK_TYPES = ['history', 'display', 'other'] as const;
export type FeedbackType = (typeof FEEDBACK_TYPES)[number];
export const FEEDBACK_STATUSES = ['new', 'processing', 'done'] as const;
export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number];

/** What the player fills in; the game adds the place. */
export const feedbackFormSchema = z.object({
  type: z.enum(FEEDBACK_TYPES, 'Cần chọn loại phản hồi'),
  message: requiredText('mô tả', 2000),
});
export const feedbackSchema = feedbackFormSchema
  .extend({ sceneId: id.optional(), endingId: id.optional() })
  .refine((v) => (v.sceneId === undefined) !== (v.endingId === undefined), 'Cần một vị trí');
export const feedbackStatusSchema = z.object({ status: z.enum(FEEDBACK_STATUSES) });

/** An error seen in the browser. Paths come without query: it can hold secret tokens. */
export const clientErrorSchema = z.object({
  message: z.string().trim().min(1).max(500),
  path: z
    .string()
    .max(300)
    .regex(/^\/[^?#]*$/),
});
