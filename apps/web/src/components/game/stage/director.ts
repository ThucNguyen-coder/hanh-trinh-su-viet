import { TargetCamera } from '@babylonjs/core/Cameras/targetCamera';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode';
import type { Scene } from '@babylonjs/core/scene';
import type { Moment, SceneFile, SceneShot } from '@su-viet/shared';
import type { Actor } from './actors';

const RAD = Math.PI / 180;

/**
 * Chooses a camera position for every dialogue line, as a film would: a planned shot
 * if the scene file has one, otherwise close to the person speaking, otherwise one of
 * the wide shots in turn.
 */
export class Director {
  readonly camera: TargetCamera;
  private shot:
    | { from: Vector3; look: Vector3; drift: Vector3; fov: number; on?: TransformNode | undefined }
    | undefined;
  private time = 0;
  private wide = 0;
  private side = 1;
  private lastSpeaker: string | undefined;

  constructor(
    scene: Scene,
    private readonly file: SceneFile,
    private readonly objects: ReadonlyMap<string, TransformNode>,
  ) {
    this.camera = new TargetCamera('film', Vector3.Zero(), scene);
    this.camera.minZ = 0.15;
    this.camera.maxZ = 900;
  }

  get hasShot(): boolean {
    return this.shot !== undefined;
  }

  /** Follow somebody on a boat: everything the camera sees goes up and down with it. */
  show(moment: Moment, speaker: Actor | undefined): void {
    const { shots } = this.file;
    const planned = shots.find((s) => s.line === moment);
    if (planned) return this.set(planned);
    if (speaker) return this.close(speaker);
    const wide = shots.filter((s) => s.line === undefined);
    if (!wide.length) return;
    this.set(wide[this.wide % wide.length]!);
    this.wide += 1;
    this.lastSpeaker = undefined;
  }

  private set(shot: SceneShot): void {
    this.shot = {
      from: Vector3.FromArray(shot.from),
      look: Vector3.FromArray(shot.look),
      drift: Vector3.FromArray(shot.drift),
      fov: shot.fov * RAD,
      on: shot.on === undefined ? undefined : this.objects.get(shot.on),
    };
    this.time = 0;
    this.lastSpeaker = undefined;
  }

  private close(actor: Actor): void {
    // Two lines by the same person: come a little closer instead of jumping around.
    const again = this.lastSpeaker === actor.name;
    if (!again) this.side = -this.side;
    this.lastSpeaker = actor.name;
    const { scale } = actor.place;
    const angle = actor.heading + this.side * (again ? 18 : 30) * RAD;
    const distance = (again ? 1.3 : 1.6) * scale;
    // On a boat everything is measured from the boat, so that the camera sails along.
    const { on } = actor;
    const head = on
      ? Vector3.TransformCoordinates(actor.face, on.getWorldMatrix().clone().invert())
      : actor.face;
    const out = new Vector3(Math.sin(angle), 0, Math.cos(angle));
    const right = new Vector3(out.z, 0, -out.x);
    this.shot = {
      from: head.add(out.scale(distance)).add(new Vector3(0, 0.05, 0)),
      // The dialogue box covers the lower part of the picture, so the face sits high.
      look: head.add(right.scale(0.12 * this.side)).add(new Vector3(0, -0.2 * scale, 0)),
      drift: out.scale(-0.14).add(right.scale(0.1 * this.side)),
      fov: 40 * RAD,
      on,
    };
    this.time = 0;
  }

  update(delta: number, lift: number): void {
    if (!this.shot) return;
    this.time += delta;
    const { from, look, drift, fov, on } = this.shot;
    const part = 1 - Math.exp(-this.time / 7);
    const breath = Math.sin(this.time * 0.7) * 0.008;
    const at = from.add(drift.scale(part));
    const world = on?.getWorldMatrix();
    this.camera.position.copyFrom(world ? Vector3.TransformCoordinates(at, world) : at);
    this.camera.position.y += breath + (on ? 0 : lift);
    this.camera.fov = fov;
    this.camera.setTarget(
      world ? Vector3.TransformCoordinates(look, world) : look.add(new Vector3(0, lift, 0)),
    );
  }
}
