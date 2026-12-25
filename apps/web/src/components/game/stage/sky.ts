import { HDRCubeTexture } from '@babylonjs/core/Materials/Textures/hdrCubeTexture';
import { Effect } from '@babylonjs/core/Materials/effect';
import { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture';
import type { BaseTexture } from '@babylonjs/core/Materials/Textures/baseTexture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import { Vector2, Vector3 } from '@babylonjs/core/Maths/math.vector';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import type { Scene } from '@babylonjs/core/scene';
import type { SceneFile } from '@su-viet/shared';
import { WATER_PICTURE } from '../asset-store';
import type { Surfaces } from './surfaces';

const RAD = Math.PI / 180;

/** Colour of the sky photo in a direction; its lower edge is the horizon. */
const SKY = `
uniform sampler2D sky; uniform float turn; uniform float hasSky; uniform vec3 fogColor; uniform vec3 tint;
vec3 skyColor(vec3 d) {
  if (hasSky < 0.5) return fogColor;
  vec2 uv = vec2(fract(atan(d.x, d.z) / 6.2831853 + turn), clamp(asin(clamp(d.y, -1.0, 1.0)) / 1.5707963, 0.002, 0.998));
  vec3 c = pow(texture2DLodEXT(sky, uv, 0.0).rgb, vec3(2.2)) * tint;
  return mix(fogColor, c, smoothstep(0.0, 0.16, d.y));
}
// The last step when no picture effects run after this shader.
uniform float finish; uniform float exposure;
vec3 finishColor(vec3 c) {
  if (finish < 0.5) return c;
  c *= exposure;
  return pow(clamp(c * (2.51 * c + 0.03) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0), vec3(1.0 / 2.2));
}`;
const EXT = '#extension GL_EXT_shader_texture_lod : enable\nprecision highp float;';

Effect.ShadersStore.svhSkyVertexShader = `precision highp float;
attribute vec3 position; uniform mat4 worldViewProjection; varying vec3 dir;
void main() { dir = position; vec4 p = worldViewProjection * vec4(position, 1.0); gl_Position = p.xyww; }`;
Effect.ShadersStore.svhSkyFragmentShader = `${EXT}
varying vec3 dir; ${SKY}
void main() { gl_FragColor = vec4(finishColor(skyColor(normalize(dir))), 1.0); }`;

Effect.ShadersStore.svhWaterVertexShader = `precision highp float;
attribute vec3 position; uniform mat4 world; uniform mat4 viewProjection; uniform float time; uniform float waves;
varying vec3 at; varying float crest;
void main() {
  vec4 p = world * vec4(position, 1.0);
  float a = sin(p.x * 0.21 + time * 0.9) + sin(p.z * 0.33 - time * 1.1 + p.x * 0.07) + 0.5 * sin((p.x + p.z) * 0.55 + time * 1.7);
  crest = a; p.y += a * 0.045 * waves; at = p.xyz;
  gl_Position = viewProjection * p;
}`;
Effect.ShadersStore.svhWaterFragmentShader = `${EXT}
varying vec3 at; varying float crest;
uniform sampler2D ripples; uniform vec3 eye; uniform float time; uniform vec3 deep; uniform vec3 sunDir; uniform vec3 sunColor;
uniform vec2 fogRange; uniform float waves; uniform vec4 fires[4]; uniform float shoreZ; ${SKY}
void main() {
  vec3 toEye = eye - at; float far = length(toEye); vec3 v = toEye / far;
  vec2 a = texture2D(ripples, at.xz * 0.045 + vec2(time * 0.011, time * 0.017)).xy;
  vec2 b = texture2D(ripples, at.zx * 0.13 + vec2(-time * 0.026, time * 0.02)).xy;
  vec2 c = texture2D(ripples, at.xz * 0.41 + vec2(time * 0.05, -time * 0.04)).xy;
  vec2 slope = ((a + b * 0.8 + c * 0.5) - 1.15) * (0.3 + 0.35 * waves) * mix(1.0, 0.25, smoothstep(10.0, 130.0, far));
  vec3 n = normalize(vec3(slope.x, 1.0, slope.y));
  float fresnel = 0.03 + 0.97 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
  vec3 r = reflect(-v, n); r.y = abs(r.y);
  vec3 body = deep * (0.75 + 0.25 * dot(n, -sunDir)) + sunColor * deep * 0.25 * max(crest, 0.0);
  vec3 color = mix(body, skyColor(r), fresnel);
  vec3 h = normalize(v - sunDir);
  color += sunColor * (pow(max(dot(n, h), 0.0), 420.0) * 7.0 + pow(max(dot(n, h), 0.0), 60.0) * 0.18);
  for (int i = 0; i < 4; i++) { // fires glitter on the water
    vec3 l = vec3(fires[i].xyz) - at; float d = length(l);
    color += vec3(1.0, 0.42, 0.12) * fires[i].w * (pow(max(dot(n, normalize(v + l / d)), 0.0), 90.0) * 2.2 + 0.05) / (1.0 + d * d * 0.012);
  }
  float edge = 1.0 - smoothstep(0.0, 2.6, at.z - shoreZ + (a.x - 0.5) * 5.0);
  color = mix(color, vec3(0.55, 0.52, 0.45) * (0.25 + sunColor * 0.2), edge * smoothstep(0.5, 0.62, c.x + b.y * 0.12) * 0.6);
  color = mix(color, fogColor, smoothstep(fogRange.x, fogRange.y, far));
  gl_FragColor = vec4(finishColor(color), mix(0.99, 0.72, edge));
}`;

export const linear = (hex: string): Color3 => Color3.FromHexString(hex).toLinearSpace();

/** Sky dome, light from the sky and water. */
export class Outdoors {
  readonly water: Mesh | undefined;
  private readonly shaders: ShaderMaterial[] = [];
  private readonly fires: number[] = new Array<number>(16).fill(0);

  constructor(
    private readonly scene: Scene,
    private readonly file: SceneFile,
    private readonly surfaces: Surfaces,
  ) {
    if (file.skyImage) {
      // A small prefiltered cube: gives metal something to mirror and soft light to shadows.
      const light = new HDRCubeTexture(
        surfaces.url(`${file.skyImage}.hdr`),
        scene,
        128,
        false,
        true,
        false,
        true,
      );
      light.rotationY = -file.skyTurn * RAD;
      scene.environmentTexture = light;
      scene.environmentIntensity = file.ambient;
    }
    const dome = MeshBuilder.CreateSphere('sky', { diameter: 2, segments: 16 }, scene);
    dome.infiniteDistance = true;
    dome.scaling.setAll(400);
    dome.isPickable = false;
    dome.applyFog = false;
    dome.renderingGroupId = 0;
    const material = this.shader('svhSky', ['position'], []);
    material.backFaceCulling = false;
    material.disableDepthWrite = true;
    dome.material = material;
    dome.alwaysSelectAsActiveMesh = true;
    if (file.water) this.water = this.makeWater(file.water);
  }

  private get fogColor(): Color3 {
    return linear(this.file.fog?.color ?? this.file.sky);
  }

  private shader(name: string, attributes: string[], uniforms: string[]): ShaderMaterial {
    const material = new ShaderMaterial(name, this.scene, name, {
      attributes,
      uniforms: [
        'worldViewProjection',
        'world',
        'viewProjection',
        'turn',
        'hasSky',
        'fogColor',
        'tint',
        'finish',
        'exposure',
        ...uniforms,
      ],
      samplers: ['sky', 'ripples'],
    });
    const { file } = this;
    if (file.skyImage) {
      const sky = new Texture(this.surfaces.url(`${file.skyImage}.webp`), this.scene, {
        noMipmap: true,
        invertY: true,
      });
      sky.wrapV = Texture.CLAMP_ADDRESSMODE;
      material.setTexture('sky', sky);
    } else {
      material.setTexture('sky', this.blank());
    }
    material.setFloat('hasSky', file.skyImage ? 1 : 0);
    material.setFloat('turn', file.skyTurn / 360);
    material.setColor3('tint', linear(file.skyTint));
    material.setColor3('fogColor', this.fogColor);
    material.setFloat('exposure', file.exposure);
    material.setFloat('finish', 1);
    this.shaders.push(material);
    return material;
  }

  /** Stands in when a scene has no sky picture. An empty Texture would never be ready. */
  private blank(): BaseTexture {
    return RawTexture.CreateRGBATexture(new Uint8Array(4), 1, 1, this.scene);
  }

  private makeWater(water: NonNullable<SceneFile['water']>): Mesh {
    const { scene, file } = this;
    const mesh = MeshBuilder.CreateGround(
      'water',
      { width: 520, height: 420, subdivisions: 90 },
      scene,
    );
    mesh.position.set(0, water.level, water.from + 210);
    const material = this.shader(
      'svhWater',
      ['position'],
      ['time', 'waves', 'eye', 'deep', 'sunDir', 'sunColor', 'fogRange', 'fires', 'shoreZ'],
    );
    material.setTexture('ripples', this.surfaces.texture(WATER_PICTURE, { data: true }));
    material.setColor3('deep', linear(water.color));
    material.setVector3('sunDir', Vector3.FromArray(file.sunDirection).normalize());
    material.setColor3('sunColor', linear(file.sunColor).scale(Math.min(file.sun, 3) / 3));
    material.setFloat('waves', water.waves);
    material.setFloat('shoreZ', file.ground.shore ?? -1000);
    material.setVector2('fogRange', new Vector2(file.fog?.start ?? 60, file.fog?.end ?? 220));
    material.needAlphaBlending = () => true;
    material.backFaceCulling = false;
    mesh.material = material;
    mesh.isPickable = false;
    mesh.alwaysSelectAsActiveMesh = true;
    return mesh;
  }

  /** With picture effects the shaders leave brightness and gamma to them. */
  setFinish(own: boolean): void {
    this.shaders.forEach((s) => s.setFloat('finish', own ? 1 : 0));
  }

  setFires(fires: { position: Vector3; power: number }[]): void {
    this.fires.fill(0);
    fires.slice(0, 4).forEach(({ position, power }, i) => {
      [position.x, position.y, position.z, power].forEach((n, k) => (this.fires[i * 4 + k] = n));
    });
  }

  update(seconds: number, eye: Vector3): void {
    if (!this.water) return;
    const material = this.water.material as ShaderMaterial;
    material.setFloat('time', seconds);
    material.setVector3('eye', eye);
    material.setArray4('fires', this.fires);
  }
}
