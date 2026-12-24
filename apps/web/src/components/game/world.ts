import '@babylonjs/core/Culling/ray';
import '@babylonjs/loaders/glTF/2.0';
import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera';
import { Engine } from '@babylonjs/core/Engines/engine';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import type { AssetContainer } from '@babylonjs/core/assetContainer';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { Scene } from '@babylonjs/core/scene';
import type { ModelFile, SceneObject } from '@su-viet/shared';
import type { SceneBundle } from './asset-store';
import type { Quality } from './memory';

const RAD = Math.PI / 180;
const WALK_SPEED = 4.5; // metres per second
const LOOK_DISTANCE = 6;
/** Sun and sky light add up; this keeps flat ground from washing out to white. */
const LIGHT = 0.62;
/** Rendered pixels per screen pixel: lower is faster and blurrier. */
const PIXEL_SCALE: Record<Quality, number> = { low: 0.6, medium: 1, high: 1.5 };

const MOVES: Record<string, [x: number, z: number]> = {
  KeyW: [0, 1],
  ArrowUp: [0, 1],
  KeyS: [0, -1],
  ArrowDown: [0, -1],
  KeyA: [-1, 0],
  ArrowLeft: [-1, 0],
  KeyD: [1, 0],
  ArrowRight: [1, 0],
};

interface Moving {
  node: TransformNode;
  object: SceneObject;
  from: Vector3;
  phase: number;
}

/**
 * Draws one scene file with Babylon.js and handles walking, looking and the tide.
 * It knows nothing about dialogue, choices or the server.
 */
export class World {
  private readonly engine: Engine;
  private readonly scene: Scene;
  private readonly camera: ArcRotateCamera;
  private readonly keys = new Set<string>();
  private readonly materials = new Map<string, StandardMaterial>();
  private readonly templates = new Map<string, Mesh[]>();
  private readonly containers = new Map<string, AssetContainer>();
  private readonly moving: Moving[] = [];
  private readonly labelled: { label: string; position: Vector3 }[] = [];
  private player!: TransformNode;
  private water: Mesh | undefined;
  private waterLevel = 0;
  private seconds = 0;
  private paused = false;
  private near: { label: string; position: Vector3 } | undefined;
  private focusUntil = 0;
  private focusAt = Vector3.Zero();
  private readonly resizer: ResizeObserver;

  private constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly bundle: SceneBundle,
    private readonly onNear: (label: string | null) => void,
  ) {
    this.engine = new Engine(canvas, true, { preserveDrawingBuffer: false, stencil: false });
    this.scene = new Scene(this.engine);
    this.camera = new ArcRotateCamera('camera', 0, 1.2, 9, Vector3.Zero(), this.scene);
    this.resizer = new ResizeObserver(() => this.engine.resize());
  }

  static async create(
    canvas: HTMLCanvasElement,
    bundle: SceneBundle,
    options: { quality: Quality; onNear: (label: string | null) => void },
  ): Promise<World> {
    const world = new World(canvas, bundle, options.onNear);
    try {
      world.setQuality(options.quality);
      await world.build();
      world.start();
      return world;
    } catch (error) {
      world.dispose();
      throw error;
    }
  }

  setQuality(quality: Quality): void {
    this.engine.setHardwareScalingLevel(1 / PIXEL_SCALE[quality]);
  }

  /** Paused: the picture stays, nothing moves and keys are ignored (US-12 AC4). */
  setPaused(paused: boolean): void {
    this.paused = paused;
    this.keys.clear();
    if (paused) this.camera.detachControl();
    else this.camera.attachControl(this.canvas, true);
  }

  get fps(): number {
    return this.engine.getFps();
  }
  /** For tests: where the player stands and where the camera looks from. */
  get state() {
    const { x, z } = this.player.position;
    return { x, z, cameraAngle: this.camera.alpha, waterLevel: this.waterLevel };
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    this.resizer.disconnect();
    this.scene.dispose();
    this.engine.dispose();
  }

  private async build(): Promise<void> {
    const { scene: file } = this.bundle;
    const sky = Color3.FromHexString(file.sky);
    this.scene.clearColor = Color4.FromColor3(sky, 1);
    this.scene.fogMode = Scene.FOGMODE_LINEAR;
    this.scene.fogColor = sky;
    this.scene.fogStart = 45;
    this.scene.fogEnd = 110;
    this.scene.skipPointerMovePicking = true;

    const ambient = new HemisphericLight('ambient', new Vector3(0, 1, 0), this.scene);
    ambient.intensity = file.ambient * LIGHT;
    ambient.groundColor = new Color3(0.35, 0.35, 0.32);
    new DirectionalLight('sun', new Vector3(-0.5, -1, 0.4), this.scene).intensity =
      file.sun * LIGHT;

    const ground = MeshBuilder.CreateGround(
      'ground',
      { width: Math.max(file.ground.size, 160), height: file.ground.size },
      this.scene,
    );
    ground.position.z = file.ground.z;
    ground.material = this.material(file.ground.color);
    if (file.water) this.buildWater(file.water);

    for (const path of this.bundle.models.keys()) await this.prepare(path);
    file.objects.forEach((object, index) => this.place(object, index));

    this.player = this.spawn(file.player.model);
    this.player.position = Vector3.FromArray(file.player.start);
    this.player.rotation.y = file.player.facing * RAD;
    this.camera.setTarget(this.player.position.add(new Vector3(0, 1.4, 0)));
    this.camera.alpha = -Math.PI / 2 - file.player.facing * RAD;
    this.camera.beta = 1.25;
    this.camera.radius = 8;
    this.camera.lowerRadiusLimit = 3.5;
    this.camera.upperRadiusLimit = 14;
    this.camera.lowerBetaLimit = 0.4;
    this.camera.upperBetaLimit = 1.48; // stay above the ground
    this.camera.panningSensibility = 0; // dragging only turns the view
    this.camera.inputs.removeByType('ArcRotateCameraKeyboardMoveInput');
    this.camera.attachControl(this.canvas, true);
  }

  private buildWater(water: NonNullable<SceneBundle['scene']['water']>): void {
    this.water = MeshBuilder.CreateGround('water', { width: 240, height: 200 }, this.scene);
    this.water.position.z = 100;
    this.waterLevel = water.level;
    const material = new StandardMaterial('water', this.scene);
    material.diffuseColor = Color3.FromHexString(water.color);
    material.specularColor = new Color3(0.25, 0.25, 0.25);
    material.alpha = 0.86;
    this.water.material = material;
    // The river bed, so falling water shows mud instead of the sky.
    const bed = MeshBuilder.CreateGround('bed', { width: 240, height: 200 }, this.scene);
    bed.position.set(0, -2.6, 100);
    bed.material = this.material('#6d6248');
  }

  private material(color: string): StandardMaterial {
    let material = this.materials.get(color);
    if (!material) {
      material = new StandardMaterial(color, this.scene);
      material.diffuseColor = Color3.FromHexString(color);
      material.specularColor = Color3.Black();
      material.freeze();
      this.materials.set(color, material);
    }
    return material;
  }

  /** Builds each model once; objects are light copies (instances) of it. */
  private async prepare(path: string): Promise<void> {
    const model = this.bundle.models.get(path) as ModelFile;
    if ('glb' in model) {
      const data = this.bundle.binaries.get(model.glb) as ArrayBuffer;
      const file = new File([data], 'model.glb');
      this.containers.set(
        path,
        await LoadAssetContainerAsync(file, this.scene, { pluginExtension: '.glb' }),
      );
      return;
    }
    const meshes = model.parts.map((part, index) => {
      const [width, height, depth] = part.size;
      const name = `${path}#${index}`;
      const options = { height, diameter: 1, tessellation: 12 };
      let mesh: Mesh;
      if (part.shape === 'box') {
        mesh = MeshBuilder.CreateBox(name, { width, height, depth }, this.scene);
      } else if (part.shape === 'sphere') {
        mesh = MeshBuilder.CreateSphere(name, { segments: 8, diameter: 1 }, this.scene);
        mesh.scaling.set(width, height, depth);
      } else {
        mesh = MeshBuilder.CreateCylinder(
          name,
          part.shape === 'cone' ? { ...options, diameterTop: 0, diameterBottom: 1 } : options,
          this.scene,
        );
        mesh.scaling.set(width, 1, depth);
      }
      mesh.position = Vector3.FromArray(part.position);
      mesh.rotation = Vector3.FromArray(part.rotation).scale(RAD);
      mesh.bakeCurrentTransformIntoVertices();
      mesh.material = this.material(part.color);
      mesh.isVisible = false;
      return mesh;
    });
    this.templates.set(path, meshes);
  }

  private spawn(path: string): TransformNode {
    const root = new TransformNode(path, this.scene);
    const container = this.containers.get(path);
    if (container) {
      const model = this.bundle.models.get(path) as Extract<ModelFile, { glb: string }>;
      const holder = new TransformNode(`${path}:glb`, this.scene);
      holder.parent = root;
      holder.scaling.setAll(model.scale);
      holder.rotation.y = model.rotationY * RAD;
      container.instantiateModelsToScene().rootNodes.forEach((node) => (node.parent = holder));
      return root;
    }
    for (const mesh of this.templates.get(path) ?? []) {
      mesh.createInstance(`${mesh.name}:copy`).parent = root;
    }
    return root;
  }

  private place(object: SceneObject, index: number): void {
    const step = Vector3.FromArray(object.repeat?.step ?? [0, 0, 0]);
    for (let i = 0; i < (object.repeat?.count ?? 1); i += 1) {
      const node = this.spawn(object.model);
      node.position = Vector3.FromArray(object.position).add(step.scale(i));
      node.rotation = Vector3.FromArray(object.rotation).scale(RAD);
      node.scaling.setAll(object.scale);
      if (object.floats || object.moveTo) {
        this.moving.push({ node, object, from: node.position.clone(), phase: index * 1.7 + i });
      }
      if (i === 0 && object.label) {
        this.labelled.push({ label: object.label, position: node.position });
      }
    }
  }

  private start(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    this.resizer.observe(this.canvas);
    this.engine.runRenderLoop(() => {
      // A tab in the background must not jump far ahead when it returns.
      const delta = Math.min(this.engine.getDeltaTime() / 1000, 0.1);
      if (!this.paused) this.update(delta);
      this.scene.render();
    });
  }

  private update(delta: number): void {
    this.seconds += delta;
    this.moveWater();
    this.movePlayer(delta);
    const target = this.player.position.add(new Vector3(0, 1.4, 0));
    const wanted = this.seconds < this.focusUntil ? this.focusAt : target;
    const follow = 1 - Math.exp(-8 * delta);
    this.camera.target.addInPlace(wanted.subtract(this.camera.target).scale(follow));
    this.findNear();
  }

  private moveWater(): void {
    const { water } = this.bundle.scene;
    if (water && this.water) {
      const part = water.tide ? Math.min(this.seconds / water.tide.seconds, 1) : 0;
      this.waterLevel = water.level + ((water.tide?.to ?? water.level) - water.level) * part;
      this.water.position.y = this.waterLevel + Math.sin(this.seconds * 0.8) * 0.03;
    }
    for (const { node, object, from, phase } of this.moving) {
      if (object.moveTo) {
        const part = Math.min(this.seconds / object.moveTo.seconds, 1);
        Vector3.LerpToRef(from, Vector3.FromArray(object.moveTo.position), part, node.position);
      }
      if (object.floats) {
        node.position.y =
          object.position[1] + this.waterLevel + Math.sin(this.seconds * 1.1 + phase) * 0.06;
      }
    }
  }

  private movePlayer(delta: number): void {
    let x = 0;
    let z = 0;
    for (const key of this.keys) {
      x += MOVES[key]?.[0] ?? 0;
      z += MOVES[key]?.[1] ?? 0;
    }
    if (!x && !z) return;
    this.focusUntil = 0;
    // "Forward" is where the camera looks.
    const forward = new Vector3(-Math.cos(this.camera.alpha), 0, -Math.sin(this.camera.alpha));
    const right = new Vector3(forward.z, 0, -forward.x);
    const step = forward.scale(z).add(right.scale(x)).normalize();
    const { area } = this.bundle.scene.player;
    const next = this.player.position.add(step.scale(WALK_SPEED * delta));
    this.player.position.x = Math.min(Math.max(next.x, area.minX), area.maxX);
    this.player.position.z = Math.min(Math.max(next.z, area.minZ), area.maxZ);
    this.player.rotation.y = Math.atan2(step.x, step.z);
  }

  private findNear(): void {
    let best: (typeof this.labelled)[number] | undefined;
    let distance = LOOK_DISTANCE;
    for (const item of this.labelled) {
      const d = Vector3.Distance(item.position, this.player.position);
      if (d < distance) [best, distance] = [item, d];
    }
    if (best === this.near) return;
    this.near = best;
    this.onNear(best?.label ?? null);
  }

  private readonly onKeyDown = (event: KeyboardEvent): void => {
    const typing = (event.target as HTMLElement | null)?.closest?.('input, textarea, select');
    if (this.paused || typing || event.ctrlKey || event.metaKey || event.altKey) return;
    if (event.code in MOVES) {
      this.keys.add(event.code);
      event.preventDefault(); // arrow keys would scroll the page
    } else if (event.code === 'KeyE' && this.near) {
      this.focusAt = this.near.position.add(new Vector3(0, 1.4, 0));
      this.focusUntil = this.seconds + 3;
    }
  };
  private readonly onKeyUp = (event: KeyboardEvent): void => {
    this.keys.delete(event.code);
  };
  private readonly onBlur = (): void => this.keys.clear();
}
