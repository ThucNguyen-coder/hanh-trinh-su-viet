import { PointLight } from '@babylonjs/core/Lights/pointLight';
import { DynamicTexture } from '@babylonjs/core/Materials/Textures/dynamicTexture';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color';
import { Vector3 } from '@babylonjs/core/Maths/math.vector';
import { ParticleSystem } from '@babylonjs/core/Particles/particleSystem';
import '@babylonjs/core/Particles/particleSystemComponent';
import type { Scene } from '@babylonjs/core/scene';
import type { SceneEffect } from '@su-viet/shared';
import type { Quality } from '../memory';

const AMOUNT: Record<Quality, number> = { low: 0.4, medium: 1, high: 1.4 };
/** Fires beyond this number glow but do not light their surroundings. */
const REAL_LIGHTS = 3;

interface Fire {
  position: Vector3;
  size: number;
  light: number;
  lamp?: PointLight;
  phase: number;
}

/** Fire, smoke, rain, mist, embers and fireflies. */
export class Effects {
  readonly fires: Fire[] = [];
  private readonly around: ParticleSystem[] = [];
  private soft: BaseTexture | undefined;
  private streak: BaseTexture | undefined;

  constructor(
    private readonly scene: Scene,
    private readonly quality: Quality,
  ) {}

  /** A white spot that fades to the edge. */
  private get spot(): BaseTexture {
    this.soft ??= this.draw(64, 64, (c) => {
      const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.35, 'rgba(255,255,255,0.55)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g;
      c.fillRect(0, 0, 64, 64);
    });
    return this.soft;
  }
  private get line(): BaseTexture {
    this.streak ??= this.draw(8, 64, (c) => {
      const g = c.createLinearGradient(0, 0, 0, 64);
      g.addColorStop(0, 'rgba(255,255,255,0)');
      g.addColorStop(0.5, 'rgba(255,255,255,0.9)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = g;
      c.fillRect(3, 0, 2, 64);
    });
    return this.streak;
  }

  private draw(width: number, height: number, paint: (c: CanvasRenderingContext2D) => void) {
    const texture = new DynamicTexture('spot', { width, height }, this.scene, true);
    paint(texture.getContext() as unknown as CanvasRenderingContext2D);
    texture.update();
    texture.hasAlpha = true;
    return texture;
  }

  private system(name: string, count: number, texture = this.spot): ParticleSystem {
    const system = new ParticleSystem(name, Math.ceil(count * AMOUNT[this.quality]), this.scene);
    system.particleTexture = texture;
    system.updateSpeed = 1 / 60;
    return system;
  }

  add(effect: SceneEffect): void {
    switch (effect.type) {
      case 'fire':
        return this.fire(Vector3.FromArray(effect.position), effect.size, effect.light);
      case 'smoke':
        return this.smoke(Vector3.FromArray(effect.position), effect.size);
      case 'rain':
        return this.rain(effect.strength);
      case 'mist':
        return this.mist(effect.color, effect.strength);
      case 'embers':
        return this.sparks(effect.strength, true);
      case 'fireflies':
        return this.sparks(effect.strength, false);
    }
  }

  fire(position: Vector3, size: number, light: number): void {
    const count = Math.round(34 + 26 * Math.min(size, 3));
    const flames = this.system('fire', count);
    flames.emitter = position;
    flames.minEmitBox = new Vector3(-size * 0.17, 0, -size * 0.17);
    flames.maxEmitBox = new Vector3(size * 0.17, size * 0.05, size * 0.17);
    flames.direction1 = new Vector3(-0.12, 1, -0.12);
    flames.direction2 = new Vector3(0.12, 1.5, 0.12);
    flames.minEmitPower = size * 0.9;
    flames.maxEmitPower = size * 1.7;
    flames.minLifeTime = 0.35;
    flames.maxLifeTime = 0.8;
    flames.emitRate = count * 1.7 * AMOUNT[this.quality];
    flames.addSizeGradient(0, size * 0.42, size * 0.55);
    flames.addSizeGradient(1, size * 0.08);
    flames.addColorGradient(0, new Color4(1, 0.72, 0.28, 0));
    flames.addColorGradient(0.12, new Color4(1, 0.62, 0.2, 0.75));
    flames.addColorGradient(0.5, new Color4(0.9, 0.3, 0.06, 0.4));
    flames.addColorGradient(0.8, new Color4(0.5, 0.12, 0.03, 0.08));
    flames.addColorGradient(1, new Color4(0.25, 0.04, 0.01, 0));
    flames.minAngularSpeed = -2;
    flames.maxAngularSpeed = 2;
    flames.maxInitialRotation = Math.PI;
    flames.blendMode = ParticleSystem.BLENDMODE_ADD;
    flames.preWarmCycles = 40;
    flames.start();
    if (size >= 1.4) this.smoke(position.add(new Vector3(0, size * 0.9, 0)), size * 1.1);
    this.fires.push({ position, size, light, phase: this.fires.length * 2.1 });
  }

  smoke(position: Vector3, size: number): void {
    const smoke = this.system('smoke', 46);
    smoke.emitter = position;
    smoke.minEmitBox = new Vector3(-size * 0.2, 0, -size * 0.2);
    smoke.maxEmitBox = new Vector3(size * 0.2, 0, size * 0.2);
    smoke.direction1 = new Vector3(0.25, 1, -0.1);
    smoke.direction2 = new Vector3(0.6, 1.5, 0.2);
    smoke.minEmitPower = size * 0.35;
    smoke.maxEmitPower = size * 0.6;
    smoke.minLifeTime = 4;
    smoke.maxLifeTime = 7;
    smoke.emitRate = 7 * AMOUNT[this.quality];
    smoke.addSizeGradient(0, size * 0.5, size * 0.7);
    smoke.addSizeGradient(1, size * 1.9, size * 2.6);
    smoke.addColorGradient(0, new Color4(0.05, 0.035, 0.03, 0));
    smoke.addColorGradient(0.15, new Color4(0.045, 0.035, 0.032, 0.5));
    smoke.addColorGradient(1, new Color4(0.1, 0.09, 0.09, 0));
    smoke.minAngularSpeed = -0.3;
    smoke.maxAngularSpeed = 0.3;
    smoke.maxInitialRotation = Math.PI;
    smoke.blendMode = ParticleSystem.BLENDMODE_STANDARD;
    smoke.preWarmCycles = 320;
    smoke.start();
  }

  private rain(strength: number): void {
    const rain = this.system('rain', 1500 * strength, this.line);
    rain.emitter = Vector3.Zero();
    rain.minEmitBox = new Vector3(-11, 9, -11);
    rain.maxEmitBox = new Vector3(11, 11, 11);
    rain.direction1 = rain.direction2 = new Vector3(-0.09, -1, 0.03);
    rain.minEmitPower = 15;
    rain.maxEmitPower = 19;
    rain.minLifeTime = rain.maxLifeTime = 0.75;
    rain.emitRate = 1900 * strength * AMOUNT[this.quality];
    rain.billboardMode = ParticleSystem.BILLBOARDMODE_STRETCHED;
    rain.minSize = rain.maxSize = 1;
    rain.minScaleX = rain.maxScaleX = 0.05;
    rain.minScaleY = 0.5;
    rain.maxScaleY = 0.9;
    rain.color1 = rain.color2 = new Color4(0.62, 0.7, 0.82, 0.3);
    rain.colorDead = new Color4(0.6, 0.7, 0.8, 0.2);
    rain.blendMode = ParticleSystem.BLENDMODE_STANDARD;
    rain.preWarmCycles = 60;
    rain.start();
    this.around.push(rain);
  }

  private mist(color: string, strength: number): void {
    const c = Color3.FromHexString(color).toLinearSpace();
    const mist = this.system('mist', 44);
    mist.emitter = Vector3.Zero();
    mist.minEmitBox = new Vector3(-34, 0, -8);
    mist.maxEmitBox = new Vector3(34, 1.5, 55);
    mist.direction1 = new Vector3(0.2, 0, -0.05);
    mist.direction2 = new Vector3(0.6, 0.04, 0.05);
    mist.minEmitPower = 0.4;
    mist.maxEmitPower = 1;
    mist.minLifeTime = 12;
    mist.maxLifeTime = 20;
    mist.emitRate = 3;
    mist.minSize = 10;
    mist.maxSize = 22;
    mist.minScaleY = 0.25;
    mist.maxScaleY = 0.4;
    const alpha = 0.13 * strength;
    mist.addColorGradient(0, new Color4(c.r, c.g, c.b, 0));
    mist.addColorGradient(0.3, new Color4(c.r, c.g, c.b, alpha));
    mist.addColorGradient(0.7, new Color4(c.r, c.g, c.b, alpha));
    mist.addColorGradient(1, new Color4(c.r, c.g, c.b, 0));
    mist.blendMode = ParticleSystem.BLENDMODE_STANDARD;
    mist.preWarmCycles = 900;
    mist.start();
  }

  /** Embers rise from burning ships; fireflies wander close to the ground. */
  private sparks(strength: number, hot: boolean): void {
    const sparks = this.system(hot ? 'embers' : 'fireflies', 160 * strength);
    sparks.emitter = Vector3.Zero();
    sparks.minEmitBox = new Vector3(-9, hot ? -1 : 0.2, -9);
    sparks.maxEmitBox = new Vector3(9, hot ? 2 : 2.4, 9);
    sparks.direction1 = hot ? new Vector3(0.3, 0.7, -0.4) : new Vector3(-0.4, -0.2, -0.4);
    sparks.direction2 = hot ? new Vector3(1.4, 1.6, 0.4) : new Vector3(0.4, 0.3, 0.4);
    sparks.minEmitPower = hot ? 0.7 : 0.2;
    sparks.maxEmitPower = hot ? 1.6 : 0.5;
    sparks.minLifeTime = 3;
    sparks.maxLifeTime = 6;
    sparks.emitRate = 32 * strength * AMOUNT[this.quality];
    sparks.minSize = hot ? 0.02 : 0.035;
    sparks.maxSize = hot ? 0.055 : 0.06;
    const c = hot ? new Color4(1, 0.42, 0.1, 1) : new Color4(0.62, 0.95, 0.3, 1);
    sparks.addColorGradient(0, new Color4(c.r, c.g, c.b, 0));
    sparks.addColorGradient(0.15, c);
    sparks.addColorGradient(0.55, hot ? c : new Color4(c.r, c.g, c.b, 0.1));
    sparks.addColorGradient(0.8, c);
    sparks.addColorGradient(1, new Color4(c.r, c.g * 0.4, 0, 0));
    sparks.noiseStrength = new Vector3(0.6, 0.4, 0.6);
    sparks.blendMode = ParticleSystem.BLENDMODE_ADD;
    sparks.preWarmCycles = 200;
    sparks.start();
    this.around.push(sparks);
  }

  /** Real lights for the fires listed first. */
  light(): void {
    for (const fire of this.fires.filter((f) => f.light > 0).slice(0, REAL_LIGHTS)) {
      const at = fire.position.add(new Vector3(0, fire.size * 0.6, 0));
      fire.lamp = new PointLight('fire', at, this.scene);
      fire.lamp.diffuse = new Color3(1, 0.5, 0.2);
      fire.lamp.specular = new Color3(1, 0.55, 0.25);
      fire.lamp.radius = 0.12;
    }
  }

  update(seconds: number, camera: Vector3): void {
    for (const fire of this.fires) {
      if (!fire.lamp) continue;
      const t = seconds * 9 + fire.phase;
      const flicker = 0.86 + 0.1 * Math.sin(t) + 0.08 * Math.sin(t * 2.7 + 1);
      fire.lamp.intensity = 26 * fire.light * (0.4 + fire.size) * flicker;
    }
    // Rain and sparks travel with the camera, so a few particles are enough.
    for (const system of this.around) {
      const at = system.emitter as Vector3;
      const y = system.name === 'rain' ? camera.y - 3 : Math.max(0, camera.y - 1.6);
      at.set(camera.x, y, camera.z);
    }
  }
}
