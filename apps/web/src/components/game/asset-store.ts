import {
  modelFileSchema,
  sceneFileSchema,
  type AssetRef,
  type ModelFile,
  type SceneFile,
} from '@su-viet/shared';
import { reportError } from '@/lib/report-error';

/** What the renderer needs for one scene, already downloaded and checked. */
export interface SceneBundle {
  scene: SceneFile;
  models: Map<string, ModelFile>;
  /** Contents of the .glb files, by path. */
  binaries: Map<string, ArrayBuffer>;
}

export class AssetLoadError extends Error {
  constructor(readonly path: string) {
    super(`Could not load ${path}`);
  }
}

/** A single .glb used as a whole scene, on an empty ground the player can walk on. */
const sceneAround = (path: string): SceneFile =>
  sceneFileSchema.parse({
    sky: '#b9cfd6',
    ground: { color: '#7c8a55', size: 80 },
    player: {
      model: '/assets/models/nguoi-choi.json',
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
    if (path.endsWith('.glb')) return { glb: path, scale: 1, rotationY: 0 };
    return this.file(path, async (r) => modelFileSchema.parse(await r.json()));
  }

  private scene(asset: AssetRef): Promise<SceneFile> {
    return asset.type === 'glb'
      ? Promise.resolve(sceneAround(asset.path))
      : this.file(asset.path, async (r) => sceneFileSchema.parse(await r.json()));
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
    const modelPaths = new Set(
      scenes.flatMap((s) => [s.player.model, ...s.objects.map((o) => o.model)]),
    );
    total += modelPaths.size;
    await Promise.all(
      [...modelPaths].map((path) =>
        track(
          this.model(path).then((m) =>
            'glb' in m ? this.file(m.glb, (r) => r.arrayBuffer()) : undefined,
          ),
        ),
      ),
    );
    onProgress(1);
  }

  async bundle(asset: AssetRef, onProgress?: (part: number) => void): Promise<SceneBundle> {
    await this.load([asset], onProgress);
    const scene = await this.scene(asset);
    const models = new Map<string, ModelFile>();
    const binaries = new Map<string, ArrayBuffer>();
    for (const path of new Set([scene.player.model, ...scene.objects.map((o) => o.model)])) {
      const model = await this.model(path);
      models.set(path, model);
      if ('glb' in model) {
        binaries.set(model.glb, await this.file(model.glb, (r) => r.arrayBuffer()));
      }
    }
    return { scene, models, binaries };
  }
}
