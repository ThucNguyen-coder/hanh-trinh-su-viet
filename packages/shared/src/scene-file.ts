import { z } from 'zod';

/**
 * Format of the 3D files. Everything visible comes from data:
 *
 * - A SCENE file (/assets/scenes/...json) places models in a world, says how it
 *   looks (sky, light, weather), who acts in it and where the camera stands.
 * - A MODEL file (/assets/models/...json) is either a list of simple shapes, or
 *   `{ "glb": "/assets/models/boat.glb" }` once a real model exists. Replacing
 *   the shapes by a .glb therefore never touches code.
 * - The LIBRARY (/assets/textures/library.json) holds the surfaces. A material of a
 *   .glb whose name is in the library takes its look from there, so that many
 *   models share one set of pictures.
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

const picturePathSchema = z.string().regex(/^\/assets\/[A-Za-z0-9/_-]+\.webp$/);

/** A point where something burns; the closest ones also light their surroundings. */
const fireSchema = z.object({
  position: vec3,
  /** Height of the flames in metres. */
  size: z.number().positive().max(6).default(0.5),
  light: z.number().min(0).max(4).default(1),
});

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
    fires: z.array(fireSchema).max(4).default([]),
  }),
  z.object({ parts: z.array(partSchema).min(1).max(100) }),
]);
export type ModelFile = z.infer<typeof modelFileSchema>;

export const LIBRARY_PATH = '/assets/textures/library.json';
export const surfaceSchema = z.object({
  /** Base name: <name>-color.webp, -normal.webp and -orm.webp in /assets/textures. */
  textures: z
    .string()
    .regex(/^[A-Za-z0-9-]+$/)
    .optional(),
  color: color.optional(),
  /** Multiplied with the picture. */
  tint: color.optional(),
  /** Strength of the relief; without it no normal map is loaded. */
  normal: z.number().optional(),
  roughness: z.number().min(0).max(2).optional(),
  emissive: color.optional(),
  /** Leaves and grass: transparent where the picture is. */
  alphaTest: z.boolean().default(false),
  twoSided: z.boolean().default(false),
});
export type Surface = z.infer<typeof surfaceSchema>;
export const librarySchema = z.record(z.string(), surfaceSchema);
export type SurfaceLibrary = z.infer<typeof librarySchema>;

const idSchema = z.string().regex(/^[a-z0-9-]{1,40}$/);

const areaSchema = z.object({
  minX: z.number(),
  maxX: z.number(),
  minZ: z.number(),
  maxZ: z.number(),
});

const objectSchema = z.object({
  /** Lets actors and shots travel with this object. */
  id: idSchema.optional(),
  model: assetPathSchema,
  position: vec3,
  rotation: vec3.default([0, 0, 0]),
  scale: z.number().positive().default(1),
  /** Copies in a row: `count` in total, each `step` further than the previous one. */
  repeat: z.object({ count: z.number().int().min(1).max(60), step: vec3 }).optional(),
  /**
   * Copies spread over an area (relative to `position`) with random turns and sizes.
   * The same seed always gives the same places.
   */
  scatter: z
    .object({
      count: z.number().int().min(1).max(600),
      area: areaSchema,
      seed: z.number().int().default(1),
      size: z.tuple([z.number().positive(), z.number().positive()]).default([1, 1]),
      /** Largest random turn in degrees. */
      turn: z.number().min(0).max(180).default(180),
    })
    .optional(),
  /** Moves with the water level, e.g. boats. */
  floats: z.boolean().default(false),
  /** Slides to this position over `seconds`, then stops; starts at dialogue line `line`. */
  moveTo: z
    .object({ position: vec3, seconds: z.number().positive(), line: z.number().int().default(0) })
    .optional(),
  /** Things that travel with this one, e.g. the crew of a boat; placed relative to it. */
  carries: z
    .array(
      z.object({
        model: assetPathSchema,
        position: vec3,
        rotation: vec3.default([0, 0, 0]),
        scale: z.number().positive().default(1),
      }),
    )
    .max(30)
    .default([]),
  /** Name shown when the player stands close and looks at the object. */
  label: z.string().max(60).optional(),
});

/** Movements that the figures know; one that a model lacks is replaced by "idle". */
export const clipSchema = z.enum([
  'idle',
  'talk',
  'command',
  'bow',
  'walk',
  'fight',
  'row',
  'haul',
  'kneel',
  'sit',
]);
export type Clip = z.infer<typeof clipSchema>;

/** A person who takes part in the scene. */
const actorSchema = z.object({
  id: idSchema,
  model: assetPathSchema,
  /** Id of a moving object; position and facing are then relative to it. */
  on: idSchema.optional(),
  /** Speaker name in the dialogue: the camera turns to this actor on those lines. */
  speaker: z.string().max(100).optional(),
  position: vec3,
  /** Degrees; 0 looks towards +z, 90 towards +x. */
  facing: z.number().default(0),
  scale: z.number().positive().default(1),
  clip: clipSchema.default('idle'),
  /** Stands on something that floats. */
  floats: z.boolean().default(false),
  label: z.string().max(60).optional(),
});

/** Dialogue line that a cue belongs to, counted from 0; "choice" is the choice point. */
const momentSchema = z.union([z.number().int().min(0), z.literal('choice')]);

const shotSchema = z.object({
  /** Without a line the shot is used in turn for lines without a visible speaker. */
  line: momentSchema.optional(),
  /** Id of a moving object that the camera travels with; the points are relative to it. */
  on: idSchema.optional(),
  from: vec3,
  look: vec3,
  /** Slow camera travel over the line, in metres. */
  drift: vec3.default([0, 0, 0]),
  /** Field of view in degrees. */
  fov: z.number().min(15).max(90).default(42),
});

const cueSchema = z.object({
  line: momentSchema,
  actor: z.string(),
  clip: clipSchema.optional(),
  /** Walks there, then does `clip`. */
  walkTo: z.object({ position: vec3, seconds: z.number().positive() }).optional(),
  facing: z.number().optional(),
});

const effectSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('rain'), strength: z.number().positive().max(3).default(1) }),
  z.object({ type: z.literal('embers'), strength: z.number().positive().max(3).default(1) }),
  z.object({
    type: z.literal('mist'),
    color: color.default('#cfd6d8'),
    strength: z.number().positive().max(3).default(1),
  }),
  z.object({ type: z.literal('fireflies'), strength: z.number().positive().max(3).default(1) }),
  z.object({ type: z.literal('smoke'), position: vec3, size: z.number().positive().default(3) }),
  z.object({ type: z.literal('fire') }).extend(fireSchema.shape),
]);

export const sceneFileSchema = z.object({
  sky: color,
  ambient: z.number().min(0).max(2).default(0.8),
  sun: z.number().min(0).max(12).default(1),
  sunColor: color.default('#ffffff'),
  /** Direction in which the sunlight travels. */
  sunDirection: vec3.default([-0.5, -1, 0.4]),
  /** A sky photo: <path>.webp is what you see, <path>.hdr lights the scene. */
  skyImage: z
    .string()
    .regex(/^\/assets\/skies\/[A-Za-z0-9-]+$/)
    .optional(),
  /** Multiplied with the photo, e.g. dark blue for a night. */
  skyTint: color.default('#ffffff'),
  /** Turns the sky, in degrees. */
  skyTurn: z.number().default(0),
  /** Soft light on people from the side of the camera. */
  faceLight: z.number().min(0).max(5).default(1),
  exposure: z.number().positive().max(4).default(1),
  fog: z.object({ color, start: z.number().min(0), end: z.number().positive() }).optional(),
  ground: z.object({
    color,
    size: z.number().positive().max(400),
    z: z.number().default(0),
    y: z.number().default(0),
    /** Name of a surface in the library. */
    surface: z.string().optional(),
    /** Metres covered by one picture. */
    tile: z.number().positive().default(4),
    /** Height of the bumps outside the walking area. */
    relief: z.number().min(0).max(8).default(0),
    /** From this z on the ground slopes down into the water. */
    shore: z.number().optional(),
  }),
  water: z
    .object({
      color,
      level: z.number(),
      /** Where the water begins and how far it reaches. */
      from: z.number().default(0),
      waves: z.number().min(0).max(3).default(1),
      /** The tide: the level moves to `to` over `seconds`. */
      tide: z
        .object({
          to: z.number(),
          seconds: z.number().positive(),
          line: z.number().int().default(0),
        })
        .optional(),
    })
    .optional(),
  player: z.object({
    model: assetPathSchema,
    start: vec3,
    /** Where the camera looks when the scene opens, in degrees. */
    facing: z.number().default(0),
    /** The player can walk inside this rectangle. */
    area: areaSchema,
    clip: clipSchema.default('idle'),
    /** Stands on something that floats. */
    floats: z.boolean().default(false),
  }),
  objects: z.array(objectSchema).max(300),
  actors: z.array(actorSchema).max(12).default([]),
  /** Pictures shown beside the dialogue, by speaker name. */
  portraits: z.record(z.string(), picturePathSchema).default({}),
  /** In the first scene of a chapter: the picture behind its introduction. */
  cover: picturePathSchema.optional(),
  shots: z.array(shotSchema).max(40).default([]),
  cues: z.array(cueSchema).max(60).default([]),
  effects: z.array(effectSchema).max(12).default([]),
  /** Mood of the music that the game plays by itself. */
  mood: z.enum(['calm', 'tense', 'sad', 'battle', 'glory']).optional(),
  /** Sound around the player, made by the game when there is no file. */
  noise: z.enum(['water', 'rain', 'night', 'wind', 'fire']).default('water'),
  /** Background sound. Without a file the game makes a soft wave noise itself. */
  ambientSound: z
    .string()
    .regex(/^\/assets\/[A-Za-z0-9/_-]+\.(mp3|ogg)$/)
    .optional(),
});
export type SceneFile = z.infer<typeof sceneFileSchema>;
export type SceneObject = SceneFile['objects'][number];
export type SceneActor = SceneFile['actors'][number];
export type SceneShot = SceneFile['shots'][number];
export type SceneEffect = SceneFile['effects'][number];
/** The dialogue line being shown, or the choice point. */
export type Moment = z.infer<typeof momentSchema>;
