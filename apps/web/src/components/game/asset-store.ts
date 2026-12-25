import {
  LIBRARY_PATH,
  librarySchema,
  modelFileSchema,
  sceneFileSchema,
  type AssetRef,
  type ModelFile,
  type SceneFile,
  type Surface,
  type SurfaceLibrary,
} from '@su-viet/shared';
import { reportError } from '@/lib/report-error';

/** What the renderer needs for one scene, already downloaded and checked. */
export interface SceneBundle {
  scene: SceneFile;
  models: Map<string, ModelFile>;
  /** Contents of the .glb files, by path. */
  binaries: Map<string, ArrayBuffer>;
  /** Surfaces used by this scene, by name. */
  surfaces: SurfaceLibrary;
  /** Pictures and light files, by path. */
  pictures: Map<string, ArrayBuffer>;
}

export class AssetLoadError extends Error {
  constructor(readonly path: string) {
    super(`Could not load ${path}`);
  }
}

export const pictureOf = (textures: string, kind: 'color' | 'normal' | 'orm'): string =>
  `/assets/textures/${textures}-${kind}.webp`;
export const WATER_PICTURE = '/assets/textures/water-normal.webp';

const picturesOf = (surface: Surface): string[] => {
  if (!surface.textures) return [];
  const relief = surface.normal !== undefined;
  return [
    pictureOf(surface.textures, 'color'),
    ...(relief ? [pictureOf(surface.textures, 'normal'), pictureOf(surface.textures, 'orm')] : []),
  ];
};

/** Names of the materials in a .glb, read from its JSON part. */
export function materialNames(glb: ArrayBuffer): string[] {
  const view = new DataView(glb);
  if (glb.byteLength < 20 || view.getUint32(0, true) !== 0x46546c67) return [];
  const json = new TextDecoder().decode(new Uint8Array(glb, 20, view.getUint32(12, true)));
  const { materials = [] } = JSON.parse(json) as { materials?: { name?: string }[] };
  return materials.flatMap((m) => (m.name ? [m.name] : []));
}

const modelsOf = (scene: SceneFile): Set<string> =>
  new Set([
    scene.player.model,
    ...scene.objects.flatMap((o) => [o.model, ...o.carries.map((c) => c.model)]),
    ...scene.actors.map((a) => a.model),
  ]);

/** A single .glb used as a whole scene, on an empty ground the player can walk on. */
const sceneAround = (path: string): SceneFile =>
  sceneFileSchema.parse({
    sky: '#b9cfd6',
    skyImage: '/assets/skies/ban-ngay',
    ground: { color: '#7c8a55', size: 80 },
    player: {
      model: '/assets/models/nhan-vat/nghia-binh.glb',
      start: [0, 0, -7],
      area: { minX: -15, maxX: 15, minZ: -15, maxZ: 15 },
    },
    objects: [{ model: path, position: [0, 0, 0] }],
  });

/**
 * Downloads every file once and keeps it for the whole chapter, so retrying or
 * entering the next scene does not download again (US-40). A failed download is
 * forgotten, which lets the player try again.
 */
export class AssetStore {
  private readonly files = new Map<string, Promise<unknown>>();

  private readonly urls = new Map<string, string>();

  constructor(private readonly fetcher: typeof fetch = (...args) => fetch(...args)) {}

  private file<T>(path: string, read: (response: Response) => Promise<T>): Promise<T> {
    let file = this.files.get(path) as Promise<T> | undefined;
    if (!file) {
      file = this.fetcher(path)
        .then((response) => {
          if (!response.ok) throw new Error(String(response.status));
          return read(response);
        })
        .catch(() => {
          this.files.delete(path);
          reportError(`Không tải được tệp ${path}`);
          throw new AssetLoadError(path);
        });
      this.files.set(path, file);
    }
    return file;
  }

  private async model(path: string): Promise<ModelFile> {
    if (path.endsWith('.glb')) return { glb: path, scale: 1, rotationY: 0, fires: [] };
    return this.file(path, async (r) => modelFileSchema.parse(await r.json()));
  }

  /** The scene file alone, for pictures and sound around the 3D view. */
  scene(asset: AssetRef): Promise<SceneFile> {
    return asset.type === 'glb'
      ? Promise.resolve(sceneAround(asset.path))
      : this.file(asset.path, async (r) => sceneFileSchema.parse(await r.json()));
  }

  /** Address of a downloaded picture for an <img>, so it is not downloaded twice. */
  async pictureUrl(path: string): Promise<string> {
    const bytes = await this.binary(path);
    let url = this.urls.get(path);
    if (!url) this.urls.set(path, (url = URL.createObjectURL(new Blob([bytes]))));
    return url;
  }

  /** Frees the memory of the picture addresses; call when the game closes. */
  release(): void {
    this.urls.forEach((url) => URL.revokeObjectURL(url));
    this.urls.clear();
  }

  private binary(path: string): Promise<ArrayBuffer> {
    return this.file(path, (r) => r.arrayBuffer());
  }

  /** The look of a scene: surfaces from the library and all pictures it needs. */
  private async look(scene: SceneFile): Promise<Pick<SceneBundle, 'surfaces' | 'pictures'>> {
    const names = new Set(scene.ground.surface ? [scene.ground.surface] : []);
    for (const path of modelsOf(scene)) {
      const model = await this.model(path);
      if ('glb' in model) materialNames(await this.binary(model.glb)).forEach((n) => names.add(n));
    }
    const surfaces: SurfaceLibrary = {};
    if (names.size) {
      const library = await this.file(LIBRARY_PATH, async (r) =>
        librarySchema.parse(await r.json()),
      );
      for (const name of names) if (library[name]) surfaces[name] = library[name];
    }
    const paths = new Set(Object.values(surfaces).flatMap(picturesOf));
    if (scene.skyImage) paths.add(`${scene.skyImage}.webp`).add(`${scene.skyImage}.hdr`);
    if (scene.water) paths.add(WATER_PICTURE);
    // Fetched here so that the browser has them ready when the dialogue shows them.
    for (const path of [scene.cover, ...Object.values(scene.portraits)]) if (path) paths.add(path);
    const pictures = new Map<string, ArrayBuffer>();
    await Promise.all([...paths].map(async (path) => pictures.set(path, await this.binary(path))));
    return { surfaces, pictures };
  }

  /** Loads everything the assets need. `onProgress` gets a number from 0 to 1. */
  async load(assets: AssetRef[], onProgress: (part: number) => void = () => undefined) {
    let done = 0;
    let total = assets.length;
    const track = async <T>(work: Promise<T>): Promise<T> => {
      const value = await work;
      done += 1;
      onProgress(done / total);
      return value;
    };
    const scenes = await Promise.all(assets.map((a) => track(this.scene(a))));
    const modelPaths = new Set(scenes.flatMap((s) => [...modelsOf(s)]));
    total += modelPaths.size + scenes.length;
    await Promise.all(
      [...modelPaths].map((path) =>
        track(this.model(path).then((m) => ('glb' in m ? this.binary(m.glb) : undefined))),
      ),
    );
    await Promise.all(scenes.map((scene) => track(this.look(scene))));
    onProgress(1);
  }

  async bundle(asset: AssetRef, onProgress?: (part: number) => void): Promise<SceneBundle> {
    await this.load([asset], onProgress);
    const scene = await this.scene(asset);
    const models = new Map<string, ModelFile>();
    const binaries = new Map<string, ArrayBuffer>();
    for (const path of modelsOf(scene)) {
      const model = await this.model(path);
      models.set(path, model);
      if ('glb' in model) binaries.set(model.glb, await this.binary(model.glb));
    }
    return { scene, models, binaries, ...(await this.look(scene)) };
  }
}
