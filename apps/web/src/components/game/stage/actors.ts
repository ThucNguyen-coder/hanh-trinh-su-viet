import type { AnimationGroup } from '@babylonjs/core/Animations/animationGroup';
import type { AssetContainer } from '@babylonjs/core/assetContainer';
import type { AbstractMesh } from '@babylonjs/core/Meshes/abstractMesh';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import type { Clip } from '@su-viet/shared';

const RAD = Math.PI / 180;
const FADE_SECONDS = 0.35;
/** Clips in which the sword is out of its sheath. */
const ARMED = new Set<Clip>(['fight', 'command']);

/** A figure that moves: the player or somebody in the story. */
export class Actor {
  readonly root: TransformNode;
  readonly meshes: AbstractMesh[] = [];
  readonly height: number;
  private readonly clips = new Map<string, AnimationGroup>();
  private readonly weights = new Map<AnimationGroup, number>();
  private readonly head: TransformNode | undefined;
  private readonly weapon: AbstractMesh[];
  private current: AnimationGroup | undefined;
  private walk:
    { from: Vector3; to: Vector3; seconds: number; time: number; then: Clip } | undefined;
  private wantedTurn = 0;

  constructor(
    scene: Scene,
    readonly name: string,
    fill: (
      parent: TransformNode,
    ) => ReturnType<AssetContainer['instantiateModelsToScene']> | undefined,
    readonly place: {
      position: number[];
      facing: number;
      clip: Clip;
      floats: boolean;
      scale: number;
    },
    /** What the person stands on, if it moves. */
    readonly on?: TransformNode,
  ) {
    this.root = new TransformNode(name, scene);
    if (on) this.root.parent = on;
    const entries = fill(this.root);
    this.root.position = Vector3.FromArray(place.position);
    this.root.scaling.setAll(place.scale);
    this.height = place.position[1] ?? 0;
    this.turn(place.facing, true);
    this.meshes = this.root.getChildMeshes();
    this.head = this.root.getChildTransformNodes(false, (n) => n.name === 'head')[0];
    this.weapon = this.meshes.filter(
      (m) => /_weapon/.test(m.name) || /_weapon/.test(m.parent?.name ?? ''),
    );
    for (const group of entries?.animationGroups ?? []) {
      group.stop();
      this.clips.set(group.name, group);
    }
    for (const mesh of this.meshes) {
      mesh.isPickable = false;
      mesh.alwaysSelectAsActiveMesh = true; // bones move it out of its resting box
    }
    // People who stand together should not breathe in step.
    this.play(place.clip, (place.position[0]! * 0.37 + place.position[2]! * 0.21) % 1);
  }

  get position(): Vector3 {
    return this.root.position;
  }
  /** Where the person will look once they have turned, in radians. */
  get heading(): number {
    return this.wantedTurn;
  }

  /** Where the face is (after a walk: where it will be), whether the person stands, kneels or sits. */
  get face(): Vector3 {
    const ahead = this.walk ? this.walk.to.subtract(this.position) : Vector3.Zero();
    if (!this.head) return this.position.add(ahead).add(new Vector3(0, 1.5 * this.place.scale, 0));
    this.root.computeWorldMatrix(true);
    this.head.computeWorldMatrix(true);
    return this.head.absolutePosition.add(ahead).add(new Vector3(0, 0.07 * this.place.scale, 0));
  }

  turn(degrees: number, now = false): void {
    this.wantedTurn = degrees * RAD;
    if (now) this.root.rotation.y = this.wantedTurn;
  }

  play(clip: Clip, offset = 0): void {
    const next = this.clips.get(clip) ?? this.clips.get('idle');
    this.weapon.forEach((m) => m.setEnabled(ARMED.has(clip) && this.clips.has(clip)));
    if (!next || next === this.current) return;
    next.start(true, 1);
    if (offset) next.goToFrame(next.from + (next.to - next.from) * Math.abs(offset));
    this.weights.set(next, this.current ? 0 : 1);
    next.setWeightForAllAnimatables(this.current ? 0 : 1);
    this.current = next;
  }

  walkTo(to: number[], seconds: number, then: Clip): void {
    const target = Vector3.FromArray(to);
    this.walk = { from: this.position.clone(), to: target, seconds, time: 0, then };
    this.wantedTurn = Math.atan2(target.x - this.position.x, target.z - this.position.z);
    this.play('walk');
  }

  /** Ends a walk at once. */
  arrive(): void {
    if (!this.walk) return;
    this.position.copyFrom(this.walk.to);
    this.root.rotation.y = this.wantedTurn;
    this.play(this.walk.then);
    this.walk = undefined;
  }

  update(delta: number): void {
    if (this.walk) {
      this.walk.time += delta;
      const part = Math.min(this.walk.time / this.walk.seconds, 1);
      Vector3.LerpToRef(this.walk.from, this.walk.to, part, this.root.position);
      if (part === 1) {
        this.play(this.walk.then);
        this.walk = undefined;
      }
    }
    const away = this.wantedTurn - this.root.rotation.y;
    const shortest = Math.atan2(Math.sin(away), Math.cos(away));
    this.root.rotation.y += shortest * (1 - Math.exp(-9 * delta));
    for (const [group, weight] of this.weights) {
      const next = weight + (group === this.current ? 1 : -1) * (delta / FADE_SECONDS);
      const clamped = Math.min(Math.max(next, 0), 1);
      if (clamped === weight) continue;
      group.setWeightForAllAnimatables(clamped);
      this.weights.set(group, clamped);
      if (clamped === 0) {
        group.stop();
        this.weights.delete(group);
      }
    }
  }
}
