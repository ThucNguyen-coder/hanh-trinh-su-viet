import { PBRMaterial } from '@babylonjs/core/Materials/PBR/pbrMaterial';
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial';
import { Texture } from '@babylonjs/core/Materials/Textures/texture';
import { Color3 } from '@babylonjs/core/Maths/math.color';
import type { Scene } from '@babylonjs/core/scene';
import type { SurfaceLibrary } from '@su-viet/shared';
import { pictureOf } from '../asset-store';

/** Lights that may touch one surface; more would slow every pixel down. */
export const MAX_LIGHTS = 5;

/** Turns downloaded files into Babylon textures and library entries into materials. */
export class Surfaces {
  private readonly urls = new Map<string, string>();
  private readonly textures = new Map<string, Texture>();
  private readonly materials = new Map<string, PBRMaterial>();
  private readonly flats = new Map<string, StandardMaterial>();

  constructor(
    private readonly scene: Scene,
    private readonly library: SurfaceLibrary,
    private readonly pictures: Map<string, ArrayBuffer>,
  ) {}

  /** A local address of a file that is already in memory. */
  url(path: string): string {
    let url = this.urls.get(path);
    if (!url) {
      const data = this.pictures.get(path);
      if (!data) throw new Error(`${path} was not downloaded`);
      url = URL.createObjectURL(new Blob([data], { type: 'image/webp' }));
      this.urls.set(path, url);
    }
    return url;
  }

  texture(path: string, options: { data?: boolean; tile?: number } = {}): Texture {
    const key = `${path}@${options.tile ?? 1}`;
    let texture = this.textures.get(key);
    if (!texture) {
      texture = new Texture(this.url(path), this.scene, { invertY: false });
      texture.anisotropicFilteringLevel = 8;
      texture.gammaSpace = !options.data;
      const scale = 1 / (options.tile ?? 1);
      [texture.uScale, texture.vScale] = [scale, scale];
      this.textures.set(key, texture);
    }
    return texture;
  }

  has(name: string): boolean {
    return name in this.library;
  }

  /** The material `name`; `tile` is the size of one picture when UVs are in metres. */
  get(name: string, tile = 1): PBRMaterial {
    const key = `${name}@${tile}`;
    let material = this.materials.get(key);
    if (material) return material;
    const surface = this.library[name];
    if (!surface) throw new Error(`No surface "${name}" in the library`);
    material = new PBRMaterial(key, this.scene);
    material.maxSimultaneousLights = MAX_LIGHTS;
    material.albedoColor = Color3.FromHexString(
      surface.tint ?? surface.color ?? '#ffffff',
    ).toLinearSpace();
    material.metallic = 0;
    material.roughness = surface.roughness ?? 0.85;
    if (surface.textures) {
      const color = this.texture(pictureOf(surface.textures, 'color'), { tile });
      material.albedoTexture = color;
      if (surface.alphaTest) {
        color.hasAlpha = true;
        material.useAlphaFromAlbedoTexture = true;
        material.transparencyMode = PBRMaterial.PBRMATERIAL_ALPHATEST;
        material.alphaCutOff = 0.4;
      }
      if (surface.normal !== undefined) {
        const bump = this.texture(pictureOf(surface.textures, 'normal'), { data: true, tile });
        bump.level = surface.normal;
        material.bumpTexture = bump;
        material.invertNormalMapX = true; // the pictures follow the glTF convention
        material.metallicTexture = this.texture(pictureOf(surface.textures, 'orm'), {
          data: true,
          tile,
        });
        material.useRoughnessFromMetallicTextureAlpha = false;
        material.useRoughnessFromMetallicTextureGreen = true;
        material.useMetallnessFromMetallicTextureBlue = true;
        material.useAmbientOcclusionFromMetallicTextureRed = true;
        material.metallic = 1;
        material.roughness = surface.roughness ?? 1;
      }
    }
    if (surface.emissive) {
      material.emissiveColor = Color3.FromHexString(surface.emissive).toLinearSpace();
      material.emissiveIntensity = 1.6;
    }
    if (surface.twoSided || surface.alphaTest) {
      material.backFaceCulling = false;
      material.twoSidedLighting = true;
    }
    this.materials.set(key, material);
    return material;
  }

  /** One plain colour, for models made of simple shapes. */
  flat(color: string): StandardMaterial {
    let material = this.flats.get(color);
    if (!material) {
      material = new StandardMaterial(color, this.scene);
      material.diffuseColor = Color3.FromHexString(color);
      material.specularColor = Color3.Black();
      material.maxSimultaneousLights = MAX_LIGHTS;
      this.flats.set(color, material);
    }
    return material;
  }

  dispose(): void {
    this.urls.forEach((url) => URL.revokeObjectURL(url));
    this.urls.clear();
  }
}
