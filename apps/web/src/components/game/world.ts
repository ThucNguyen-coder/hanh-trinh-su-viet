import '@babylonjs/core/Culling/ray';
import '@babylonjs/core/Meshes/thinInstanceMesh';
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent';
import '@babylonjs/loaders/glTF/2.0';
import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera';
import { Engine } from '@babylonjs/core/Engines/engine';
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight';
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight';
import { CascadedShadowGenerator } from '@babylonjs/core/Lights/Shadows/cascadedShadowGenerator';
import { LoadAssetContainerAsync } from '@babylonjs/core/Loading/sceneLoader';
import type { AssetContainer } from '@babylonjs/core/assetContainer';
import { ImageProcessingConfiguration } from '@babylonjs/core/Materials/imageProcessingConfiguration';
import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import { DefaultRenderingPipeline } from '@babylonjs/core/PostProcesses/RenderPipeline/Pipelines/defaultRenderingPipeline';
import { Scene } from '@babylonjs/core/scene';
import type { ModelFile, Moment, SceneObject } from '@su-viet/shared';
import type { SceneBundle } from './asset-store';
import type { Quality } from './memory';
import { Actor } from './stage/actors';
import { Director } from './stage/director';
import { Effects } from './stage/effects';
import { linear, Outdoors } from './stage/sky';
import { makeGround, reliefAt } from './stage/ground';
import { MAX_LIGHTS, Surfaces } from './stage/surfaces';

const RAD = Math.PI / 180;
const WALK_SPEED = 3.4; // metres per second
const LOOK_DISTANCE = 6;
const PLAYER = 'Bạn';
/** At the choice point everything that waited for a line has begun. */
const LAST_LINE = 60;
/** Direction of the light on faces, as seen from the camera: from the upper left. */
const FACE_LIGHT = new Vector3(0.55, -0.35, 0.75);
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

/** Repeatable random numbers, so a scene looks the same every time. */
const seeded = (seed: number) => () => {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
};

/**
 * Draws one scene file with Babylon.js: the place, the weather, the people and the
 * camera. It also handles walking, looking and the tide. It knows nothing about
 * choices or the server; the page only tells it which dialogue line is shown.
 */
export class World {
  private readonly engine: Engine;
  private readonly scene: Scene;
  private readonly camera: ArcRotateCamera;
  private readonly director: Director;
  private readonly surfaces: Surfaces;
  private readonly effects: Effects;
  private readonly keys = new Set<string>();
  private readonly containers = new Map<string, AssetContainer>();
  /** Meshes of scenery, moved to the origin and ready to be repeated. */
  private readonly scenery = new Map<string, Mesh[]>();
  private readonly placed = new Map<string, Matrix[]>();
  private readonly moving: Moving[] = [];
  /** Moving objects that people stand on, by id. */
  private readonly named = new Map<string, TransformNode>();
  /** Second at which each dialogue line was first shown. */
  private readonly startedAt: number[] = [];
  private readonly labelled: { label: string; position: Vector3 }[] = [];
  private readonly actors = new Map<string, Actor>();
  private readonly speakers = new Map<string, Actor>();
  private readonly shadowCasters: AbstractMesh[] = [];
  private outdoors!: Outdoors;
  private sun!: DirectionalLight;
  private face!: DirectionalLight;
  private shadows: CascadedShadowGenerator | undefined;
  private film: DefaultRenderingPipeline | undefined;
  private player!: Actor;
  private waterLevel = 0;
  private seconds = 0;
  private paused = false;
  /** The player took over the camera; the next line gives it back to the director. */
  private free = true;
  private near: { label: string; position: Vector3 } | undefined;
  private focusUntil = 0;
  private focusAt = Vector3.Zero();
  private readonly resizer: ResizeObserver;

  private constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly bundle: SceneBundle,
    private readonly quality: Quality,
    private readonly onNear: (label: string | null) => void,
  ) {
    this.engine = new Engine(canvas, true, { preserveDrawingBuffer: false, stencil: false });
    this.scene = new Scene(this.engine);
    this.surfaces = new Surfaces(this.scene, bundle.surfaces, bundle.pictures);
    this.effects = new Effects(this.scene, quality);
    this.camera = new ArcRotateCamera('camera', 0, 1.2, 9, Vector3.Zero(), this.scene);
    this.director = new Director(this.scene, bundle.scene, this.named);
    this.resizer = new ResizeObserver(() => this.engine.resize());
  }

  static async create(
    canvas: HTMLCanvasElement,
    bundle: SceneBundle,
    options: { quality: Quality; onNear: (label: string | null) => void },
  ): Promise<World> {
    const world = new World(canvas, bundle, options.quality, options.onNear);
    try {
      await world.build();
      world.setQuality(options.quality);
      // Shaders are ready before the scene shows, so nothing pops up later.
      await world.scene.whenReadyAsync(true);
      world.start();
      return world;
    } catch (error) {
      world.dispose();
      throw error;
    }
  }

  setQuality(quality: Quality): void {
    this.engine.setHardwareScalingLevel(1 / PIXEL_SCALE[quality]);
    const rich = quality !== 'low';
    if (rich && !this.film) this.film = this.makeFilm();
    if (!rich) {
      this.film?.dispose();
      this.film = undefined;
    }
    if (this.film) this.film.samples = quality === 'high' ? 4 : 2;
    this.outdoors.setFinish(!this.film);
    this.shadows?.dispose();
    this.shadows = rich && this.bundle.scene.sun > 0 ? this.makeShadows(quality) : undefined;
  }

  /** Paused: the picture stays, nothing moves and keys are ignored (US-12 AC4). */
  setPaused(paused: boolean): void {
    this.paused = paused;
    this.keys.clear();
    this.scene.animationsEnabled = !paused;
    this.scene.particlesEnabled = true;
    if (paused) this.camera.detachControl();
    else this.camera.attachControl(this.canvas, true);
  }

  /** A new dialogue line, or the choice point, is on the screen. */
  setMoment(moment: Moment, speaker: string | null): void {
    const speaking = speaker ? this.speakers.get(speaker) : undefined;
    const line = moment === 'choice' ? LAST_LINE : moment;
    for (let i = 0; i <= line; i += 1) this.startedAt[i] ??= this.seconds;
    // A quick reader must not find people halfway through the previous line's walk.
    for (const actor of [this.player, ...this.actors.values()]) actor.arrive();
    const cues = this.bundle.scene.cues.filter((c) => c.line === moment);
    for (const cue of cues) {
      const actor = cue.actor === 'player' ? this.player : this.actors.get(cue.actor);
      if (!actor) continue;
      if (cue.clip) actor.place.clip = cue.clip;
      if (cue.walkTo) actor.walkTo(cue.walkTo.position, cue.walkTo.seconds, actor.place.clip);
      else if (cue.clip) actor.play(cue.clip);
      if (cue.facing !== undefined && !cue.walkTo) actor.turn(cue.facing);
    }
    for (const actor of [this.player, ...this.actors.values()]) {
      if (
        cues.some((c) => c.actor === actor.name || (c.actor === 'player' && actor === this.player))
      )
        continue;
      const talks = actor === speaking && actor.place.clip === 'idle';
      actor.play(talks ? 'talk' : actor.place.clip);
    }
    this.director.show(moment, speaking);
    if (this.director.hasShot) this.setFree(false);
  }

  get fps(): number {
    return this.engine.getFps();
  }
  /** For tests: where the player stands and where the camera looks from. */
  get state() {
    const { x, z } = this.player.position;
    return { x, z, cameraAngle: this.camera.alpha, waterLevel: this.waterLevel, free: this.free };
  }

  dispose(): void {
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    this.canvas.removeEventListener('pointerdown', this.onPointerDown);
    this.resizer.disconnect();
    this.surfaces.dispose();
    this.scene.dispose();
    this.engine.dispose();
  }

  private async build(): Promise<void> {
    const { scene: file } = this.bundle;
    const { scene } = this;
    const fog = file.fog ?? { color: file.sky, start: 45, end: 110 };
    scene.clearColor = Color4.FromColor3(linear(fog.color), 1);
    scene.fogMode = Scene.FOGMODE_LINEAR;
    scene.fogColor = linear(fog.color);
    scene.fogStart = fog.start;
    scene.fogEnd = fog.end;
    scene.skipPointerMovePicking = true;
    const look = scene.imageProcessingConfiguration;
    look.toneMappingEnabled = true;
    look.toneMappingType = ImageProcessingConfiguration.TONEMAPPING_ACES;
    look.exposure = file.exposure;
    look.contrast = 1.12;

    const ambient = new HemisphericLight('ambient', new Vector3(0, 1, 0), scene);
    ambient.intensity = file.skyImage ? file.ambient * 0.25 : file.ambient * 0.9;
    ambient.diffuse = file.skyImage ? linear(fog.color) : Color3.White();
    ambient.groundColor = new Color3(0.2, 0.18, 0.15);
    this.sun = new DirectionalLight('sun', Vector3.FromArray(file.sunDirection).normalize(), scene);
    this.sun.position = this.sun.direction.scale(-60);
    this.sun.intensity = file.sun;
    this.sun.diffuse = linear(file.sunColor);
    this.sun.specular = this.sun.diffuse;

    this.outdoors = new Outdoors(scene, file, this.surfaces);
    this.waterLevel = file.water?.level ?? 0;
    const ground = makeGround(scene, file, this.surfaces);
    ground.receiveShadows = true;

    await Promise.all([...this.bundle.models.keys()].map((path) => this.load(path)));
    file.objects.forEach((object, index) => this.place(object, index));
    this.finishScenery();

    const { player } = file;
    this.player = this.cast(PLAYER, player.model, {
      ...player,
      position: player.start,
      scale: 1,
    });
    this.speakers.set(PLAYER, this.player);
    for (const person of file.actors) {
      const actor = this.cast(person.id, person.model, person, this.named.get(person.on ?? ''));
      this.actors.set(person.id, actor);
      if (person.speaker) this.speakers.set(person.speaker, actor);
      if (person.label) this.labelled.push({ label: person.label, position: actor.position });
    }
    file.effects.forEach((effect) => this.effects.add(effect));
    this.effects.light();
    this.makeFaceLight();
    this.outdoors.setFires(
      this.effects.fires.map((f) => ({ position: f.position, power: f.size * f.light })),
    );
    for (const material of scene.materials) {
      if (material instanceof PBRMaterial) material.maxSimultaneousLights = MAX_LIGHTS;
    }
    this.setUpCamera(player.facing);
  }

  /** A soft light beside the camera, only for people: faces stay readable against the sun. */
  private makeFaceLight(): void {
    const { faceLight, sunColor } = this.bundle.scene;
    this.face = new DirectionalLight('face', Vector3.Forward(), this.scene);
    this.face.diffuse = Color3.Lerp(linear(sunColor), Color3.White(), 0.4);
    this.face.specular = this.face.diffuse.scale(0.4);
    this.face.intensity = faceLight;
    this.face.includedOnlyMeshes = [this.player, ...this.actors.values()].flatMap((a) => a.meshes);
  }

  private setUpCamera(facing: number): void {
    const { camera } = this;
    camera.minZ = 0.15;
    camera.maxZ = 900;
    camera.setTarget(this.player.position.add(new Vector3(0, 1.4, 0)));
    camera.alpha = -Math.PI / 2 - facing * RAD;
    camera.beta = 1.3;
    camera.radius = 5;
    camera.lowerRadiusLimit = 2.2;
    camera.upperRadiusLimit = 12;
    camera.lowerBetaLimit = 0.4;
    camera.upperBetaLimit = 1.5; // stay above the ground
    camera.panningSensibility = 0; // dragging only turns the view
    camera.inputs.removeByType('ArcRotateCameraKeyboardMoveInput');
    camera.attachControl(this.canvas, true);
    this.scene.activeCamera = camera;
  }

  private setFree(free: boolean): void {
    if (this.free === free) return;
    this.free = free;
    if (free) {
      this.camera.setTarget(this.player.position.add(new Vector3(0, 1.4, 0)));
      this.camera.radius = 5;
    }
    this.scene.activeCamera = free ? this.camera : this.director.camera;
  }

  /** Glow around fires, soft edges, darker corners. */
  private makeFilm(): DefaultRenderingPipeline {
    const film = new DefaultRenderingPipeline('film', true, this.scene, [
      this.camera,
      this.director.camera,
    ]);
    film.bloomEnabled = true;
    film.bloomThreshold = 0.82;
    film.bloomWeight = 0.32;
    film.bloomKernel = 56;
    film.bloomScale = 0.5;
    film.fxaaEnabled = true;
    const look = this.scene.imageProcessingConfiguration;
    look.vignetteEnabled = true;
    look.vignetteWeight = 1.1;
    look.vignetteColor = new Color4(0, 0, 0, 0);
    return film;
  }

  private makeShadows(quality: Quality): CascadedShadowGenerator {
    const shadows = new CascadedShadowGenerator(quality === 'high' ? 2048 : 1024, this.sun);
    shadows.numCascades = quality === 'high' ? 4 : 3;
    shadows.shadowMaxZ = 55;
    shadows.lambda = 0.85;
    shadows.stabilizeCascades = true;
    shadows.bias = 0.006;
    shadows.normalBias = 0.02;
    shadows.transparencyShadow = false;
    shadows.filteringQuality = CascadedShadowGenerator.QUALITY_MEDIUM;
    for (const mesh of this.shadowCasters) shadows.addShadowCaster(mesh, false);
    return shadows;
  }

  private async load(path: string): Promise<void> {
    const model = this.bundle.models.get(path) as ModelFile;
    if (!('glb' in model)) return;
    const data = this.bundle.binaries.get(model.glb) as ArrayBuffer;
    // The name must differ per model: Babylon shares pictures between files of one name.
    const file = new File([data], `${path.replace(/\W/g, '-')}.glb`);
    const container = await LoadAssetContainerAsync(file, this.scene, {
      pluginExtension: '.glb',
    });
    for (const mesh of container.meshes) {
      mesh.hasVertexAlpha = false;
      const name = mesh.material?.name;
      if (name && this.surfaces.has(name)) mesh.material = this.surfaces.get(name);
    }
    this.containers.set(path, container);
  }

  /** Meshes of a model that never moves by itself, standing at the origin. */
  private template(path: string): Mesh[] {
    let meshes = this.scenery.get(path);
    if (meshes) return meshes;
    const model = this.bundle.models.get(path) as ModelFile;
    meshes = 'glb' in model ? this.fromFile(path, model) : this.fromShapes(path, model);
    for (const mesh of meshes) {
      mesh.isPickable = false;
      mesh.receiveShadows = true;
      mesh.setEnabled(false);
    }
    this.scenery.set(path, meshes);
    return meshes;
  }

  private fromFile(path: string, model: Extract<ModelFile, { glb: string }>): Mesh[] {
    const entries = this.containers.get(path)!.instantiateModelsToScene(undefined, false, {
      doNotInstantiate: true,
    });
    entries.animationGroups.forEach((group) => group.dispose());
    const outer = Matrix.Compose(
      new Vector3(model.scale, model.scale, model.scale),
      Quaternion.FromEulerAngles(0, model.rotationY * RAD, 0),
      Vector3.Zero(),
    );
    const meshes: Mesh[] = [];
    for (const root of entries.rootNodes) {
      for (const mesh of [root, ...root.getChildMeshes()]) {
        if (!(mesh instanceof Mesh) || !mesh.getTotalVertices()) continue;
        const world = mesh.computeWorldMatrix(true).multiply(outer);
        const flat = mesh.clone(`${path}#${meshes.length}`, null, true);
        flat.makeGeometryUnique();
        flat.parent = null;
        flat.position.setAll(0);
        flat.rotationQuaternion = null;
        flat.rotation.setAll(0);
        flat.scaling.setAll(1);
        flat.bakeTransformIntoVertices(world);
        flat.hasVertexAlpha = false;
        meshes.push(flat);
      }
    }
    entries.dispose();
    return meshes;
  }

  private fromShapes(path: string, model: Extract<ModelFile, { parts: unknown[] }>): Mesh[] {
    return model.parts.map((part, index) => {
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
      mesh.material = this.surfaces.flat(part.color);
      return mesh;
    });
  }

  /** A person: their own skeleton and movements. Models made of shapes just stand there. */
  private cast(
    name: string,
    path: string,
    place: ConstructorParameters<typeof Actor>[3],
    on?: TransformNode,
  ): Actor {
    const model = this.bundle.models.get(path) as ModelFile;
    const actor = new Actor(
      this.scene,
      name,
      (parent) => {
        const container = this.containers.get(path);
        if (!container || !('glb' in model)) {
          this.template(path).forEach((mesh) => mesh.clone(mesh.name, parent).setEnabled(true));
          return undefined;
        }
        const entries = container.instantiateModelsToScene((n) => n, false, {
          doNotInstantiate: true,
        });
        const holder = new TransformNode(`${name}:model`, this.scene);
        holder.parent = parent;
        holder.scaling.setAll(model.scale);
        holder.rotation.y = model.rotationY * RAD;
        entries.rootNodes.forEach((node) => (node.parent = holder));
        return entries;
      },
      place,
      on,
    );
    for (const mesh of actor.meshes) {
      mesh.receiveShadows = true;
      this.shadowCasters.push(mesh);
    }
    return actor;
  }

  private place(object: SceneObject, index: number): void {
    const { ground, player } = this.bundle.scene;
    const base = Vector3.FromArray(object.position);
    const angles = Vector3.FromArray(object.rotation).scale(RAD);
    const spots: { at: Vector3; turn: number; size: number }[] = [];
    if (object.scatter) {
      const { count, area, seed, size, turn } = object.scatter;
      const random = seeded(seed);
      for (let i = 0; i < count; i += 1) {
        const x = area.minX + random() * (area.maxX - area.minX);
        const z = area.minZ + random() * (area.maxZ - area.minZ);
        spots.push({
          at: base.add(new Vector3(x, 0, z)),
          turn: (random() * 2 - 1) * turn * RAD,
          size: size[0] + random() * (size[1] - size[0]),
        });
      }
    } else {
      const step = Vector3.FromArray(object.repeat?.step ?? [0, 0, 0]);
      for (let i = 0; i < (object.repeat?.count ?? 1); i += 1) {
        spots.push({ at: base.add(step.scale(i)), turn: 0, size: 1 });
      }
    }
    spots.forEach(({ at, turn, size }, i) => {
      if (object.floats || object.moveTo) {
        const node = new TransformNode(object.model, this.scene);
        node.position = at;
        node.rotation = angles.add(new Vector3(0, turn, 0));
        node.scaling.setAll(object.scale * size);
        for (const part of [
          { ...object, position: [0, 0, 0], rotation: [0, 0, 0], scale: 1 },
          ...object.carries,
        ]) {
          const holder = new TransformNode(part.model, this.scene);
          holder.parent = node;
          holder.position = Vector3.FromArray(part.position);
          holder.rotation = Vector3.FromArray(part.rotation).scale(RAD);
          holder.scaling.setAll(part.scale);
          this.copy(part.model, holder);
        }
        if (object.id && i === 0) this.named.set(object.id, node);
        this.moving.push({ node, object, from: at.clone(), phase: index * 1.7 + i });
      } else {
        at.y += reliefAt(ground, player.area, at.x, at.z);
        const world = Matrix.Compose(
          new Vector3(1, 1, 1).scale(object.scale * size),
          Quaternion.FromEulerAngles(angles.x, angles.y + turn, angles.z),
          at,
        );
        this.put(object.model, world);
        for (const part of object.carries) {
          const local = Matrix.Compose(
            new Vector3(1, 1, 1).scale(part.scale),
            Quaternion.FromEulerVector(Vector3.FromArray(part.rotation).scale(RAD)),
            Vector3.FromArray(part.position),
          );
          this.put(part.model, local.multiply(world));
        }
      }
      if (i === 0 && object.label) this.labelled.push({ label: object.label, position: at });
    });
  }

  private put(path: string, world: Matrix): void {
    this.template(path);
    this.placed.set(path, [...(this.placed.get(path) ?? []), world]);
    this.burn(path, (p) => Vector3.TransformCoordinates(p, world));
  }

  private copy(path: string, parent: TransformNode): void {
    for (const mesh of this.template(path)) {
      const copy = mesh.clone(mesh.name, parent);
      copy.setEnabled(true);
      copy.receiveShadows = true;
      this.shadowCasters.push(copy);
    }
    const world = parent.computeWorldMatrix(true);
    this.burn(path, (p) => Vector3.TransformCoordinates(p, world));
  }

  private burn(path: string, toWorld: (p: Vector3) => Vector3): void {
    const model = this.bundle.models.get(path) as ModelFile;
    if (!('glb' in model)) return;
    for (const fire of model.fires) {
      this.effects.fire(toWorld(Vector3.FromArray(fire.position)), fire.size, fire.light);
    }
  }

  /** All copies of one model are drawn in one go. */
  private finishScenery(): void {
    for (const [path, matrices] of this.placed) {
      const buffer = new Float32Array(matrices.length * 16);
      matrices.forEach((m, i) => m.copyToArray(buffer, i * 16));
      for (const mesh of this.template(path)) {
        const crowd = mesh.clone(`${mesh.name}:all`, null);
        crowd.makeGeometryUnique();
        crowd.setEnabled(true);
        crowd.receiveShadows = true;
        crowd.thinInstanceSetBuffer('matrix', buffer, 16, true);
        crowd.thinInstanceRefreshBoundingInfo(true);
        crowd.freezeWorldMatrix();
        crowd.doNotSyncBoundingInfo = true;
        // Mountains are far away: a shadow of them would only cost time.
        if (!crowd.material?.name.startsWith('karst')) this.shadowCasters.push(crowd);
      }
    }
  }

  private start(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    this.canvas.addEventListener('pointerdown', this.onPointerDown);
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
    const lift = this.liftOf(this.bundle.scene.player.floats, 0);
    for (const actor of [this.player, ...this.actors.values()]) {
      actor.update(delta);
      if (actor.place.floats) actor.position.y = actor.height + this.liftOf(true, 0);
    }
    const target = this.player.position.add(new Vector3(0, 1.4, 0));
    const wanted = this.seconds < this.focusUntil ? this.focusAt : target;
    const follow = 1 - Math.exp(-8 * delta);
    this.camera.target.addInPlace(wanted.subtract(this.camera.target).scale(follow));
    this.director.update(delta, lift);
    const camera = this.scene.activeCamera!;
    const eye = camera.globalPosition;
    camera.getDirectionToRef(FACE_LIGHT, this.face.direction);
    this.effects.update(this.seconds, eye);
    this.outdoors.update(this.seconds, eye);
    this.findNear();
  }

  /** How high something that floats is now; the player's own boat has phase 0. */
  private liftOf(floats: boolean, phase: number): number {
    return floats ? this.waterLevel + Math.sin(this.seconds * 1.1 + phase) * 0.06 : 0;
  }

  /** 0 before the line that starts a movement, 1 when it is over. */
  private progress({ line, seconds }: { line: number; seconds: number }): number {
    const start = this.startedAt[line];
    return start === undefined ? 0 : Math.min((this.seconds - start) / seconds, 1);
  }

  private moveWater(): void {
    const { water, player } = this.bundle.scene;
    if (water && this.outdoors.water) {
      const part = water.tide ? this.progress(water.tide) : 0;
      this.waterLevel = water.level + ((water.tide?.to ?? water.level) - water.level) * part;
      this.outdoors.water.position.y = this.waterLevel + Math.sin(this.seconds * 0.8) * 0.02;
    }
    const start = Vector3.FromArray(player.start);
    for (const { node, object, from, phase } of this.moving) {
      if (object.moveTo) {
        const part = this.progress(object.moveTo);
        Vector3.LerpToRef(from, Vector3.FromArray(object.moveTo.position), part, node.position);
      }
      if (object.floats) {
        const own = player.floats && Math.hypot(from.x - start.x, from.z - start.z) < 5;
        node.position.y = object.position[1] + this.liftOf(true, own ? 0 : phase);
        if (!own) {
          node.rotation.z = object.rotation[2] * RAD + Math.sin(this.seconds * 0.7 + phase) * 0.025;
        }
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
    if (!x && !z) {
      if (this.free) this.player.play(this.player.place.clip);
      return;
    }
    this.focusUntil = 0;
    // "Forward" is where the camera looks.
    const forward = new Vector3(-Math.cos(this.camera.alpha), 0, -Math.sin(this.camera.alpha));
    const right = new Vector3(forward.z, 0, -forward.x);
    const step = forward.scale(z).add(right.scale(x)).normalize();
    const { area } = this.bundle.scene.player;
    const next = this.player.position.add(step.scale(WALK_SPEED * delta));
    this.player.position.x = Math.min(Math.max(next.x, area.minX), area.maxX);
    this.player.position.z = Math.min(Math.max(next.z, area.minZ), area.maxZ);
    this.player.turn(Math.atan2(step.x, step.z) / RAD);
    this.player.play('walk');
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
      this.setFree(true);
      event.preventDefault(); // arrow keys would scroll the page
    } else if (event.code === 'KeyE' && this.near) {
      this.setFree(true);
      this.focusAt = this.near.position.add(new Vector3(0, 1.4, 0));
      this.focusUntil = this.seconds + 3;
    }
  };
  private readonly onKeyUp = (event: KeyboardEvent): void => {
    this.keys.delete(event.code);
  };
  private readonly onBlur = (): void => this.keys.clear();
  /** Dragging looks around, from behind the player. */
  private readonly onPointerDown = (): void => {
    if (!this.paused) this.setFree(true);
  };
}
