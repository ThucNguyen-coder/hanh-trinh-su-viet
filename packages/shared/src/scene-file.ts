import { z } from 'zod';

/**
 * Format of the 3D files. Everything visible comes from data:
 *
 * - A SCENE file (/assets/scenes/...json) places models in a world.
 * - A MODEL file (/assets/models/...json) is either a list of simple shapes, or
 *   `{ "glb": "/assets/models/boat.glb" }` once a real model exists. Replacing
 *   the shapes by a .glb therefore never touches code.
 */
const vec3 = z.tuple([z.number(), z.number(), z.number()]);
const color = z.string().regex(/^#[0-9a-f]{6}$/i);
/** Only files of this site: an uploaded scene must not load things from elsewhere. */
export const assetPathSchema = z
  .string()
  .regex(
    /^\/(assets|api\/v1\/uploads)\/[A-Za-z0-9/_-]+\.(json|glb)$/,
    'Đường dẫn phải bắt đầu bằng /assets/',
  );

const partSchema = z.object({
  shape: z.enum(['box', 'cylinder', 'cone', 'sphere']),
  position: vec3.default([0, 0, 0]),
  /** degrees */
  rotation: vec3.default([0, 0, 0]),
  /** width, height, depth in metres */
  size: vec3,
  color,
});

export const modelFileSchema = z.union([
  z.object({
    glb: assetPathSchema,
    scale: z.number().positive().default(1),
    rotationY: z.number().default(0),
  }),
  z.object({ parts: z.array(partSchema).min(1).max(100) }),
]);
export type ModelFile = z.infer<typeof modelFileSchema>;

const objectSchema = z.object({
  model: assetPathSchema,
  position: vec3,
  rotation: vec3.default([0, 0, 0]),
  scale: z.number().positive().default(1),
  /** Copies in a row: `count` in total, each `step` further than the previous one. */
  repeat: z.object({ count: z.number().int().min(1).max(60), step: vec3 }).optional(),
  /** Moves with the water level, e.g. boats. */
  floats: z.boolean().default(false),
  /** Slides to this position over `seconds`, then stops. */
  moveTo: z.object({ position: vec3, seconds: z.number().positive() }).optional(),
  /** Name shown when the player stands close and looks at the object. */
  label: z.string().max(60).optional(),
});

export const sceneFileSchema = z.object({
  sky: color,
  ambient: z.number().min(0).max(2).default(0.8),
  sun: z.number().min(0).max(3).default(1),
  ground: z.object({ color, size: z.number().positive().max(400), z: z.number().default(0) }),
  water: z
    .object({
      color,
      level: z.number(),
      /** The tide: the level moves to `to` over `seconds`. */
      tide: z.object({ to: z.number(), seconds: z.number().positive() }).optional(),
    })
    .optional(),
  player: z.object({
    model: assetPathSchema,
    start: vec3,
    /** Where the camera looks when the scene opens, in degrees. */
    facing: z.number().default(0),
    /** The player can walk inside this rectangle. */
    area: z.object({ minX: z.number(), maxX: z.number(), minZ: z.number(), maxZ: z.number() }),
  }),
  objects: z.array(objectSchema).max(300),
  /** Background sound. Without a file the game makes a soft wave noise itself. */
  ambientSound: z
    .string()
    .regex(/^\/assets\/[A-Za-z0-9/_-]+\.(mp3|ogg)$/)
    .optional(),
});
export type SceneFile = z.infer<typeof sceneFileSchema>;
export type SceneObject = SceneFile['objects'][number];
