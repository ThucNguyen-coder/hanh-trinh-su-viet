import { VertexBuffer } from '@babylonjs/core/Buffers/buffer';
import type { Mesh } from '@babylonjs/core/Meshes/mesh';
import { MeshBuilder } from '@babylonjs/core/Meshes/meshBuilder';
import { VertexData } from '@babylonjs/core/Meshes/mesh.vertexData';
import type { Scene } from '@babylonjs/core/scene';
import type { SceneFile } from '@su-viet/shared';
import type { Surfaces } from './surfaces';

type Area = SceneFile['player']['area'];
const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(Math.max((x - a) / (b - a), 0), 1);
  return t * t * (3 - 2 * t);
};
const bumps = (x: number, z: number): number =>
  (Math.sin(x * 0.11 + 1.3) * Math.cos(z * 0.09 - 0.7) +
    0.5 * Math.sin(x * 0.23 - z * 0.19) +
    0.25 * Math.sin(x * 0.47 + z * 0.41 + 2)) /
  1.75;

/** Extra height of the ground: flat where people walk, hilly further away. */
export function reliefAt(ground: SceneFile['ground'], area: Area, x: number, z: number): number {
  if (!ground.relief) return 0;
  const outside = Math.hypot(
    Math.max(area.minX - x, 0, x - area.maxX),
    Math.max(area.minZ - z, 0, z - area.maxZ),
  );
  const away = smooth(3, 22, outside);
  const shore = ground.shore === undefined ? 1 : 1 - smooth(ground.shore - 8, ground.shore, z);
  return away * shore * ground.relief * (0.35 + 0.65 * bumps(x, z));
}

export function makeGround(scene: Scene, file: SceneFile, surfaces: Surfaces): Mesh {
  const { ground, player } = file;
  const width = Math.max(ground.size, 160);
  const mesh = MeshBuilder.CreateGround(
    'ground',
    { width, height: ground.size, subdivisions: ground.surface ? 110 : 1, updatable: true },
    scene,
  );
  mesh.position.set(0, ground.y, ground.z);
  mesh.isPickable = false;
  if (!ground.surface) {
    mesh.material = surfaces.flat(ground.color);
    return mesh;
  }
  const positions = mesh.getVerticesData(VertexBuffer.PositionKind)!;
  const uvs: number[] = [];
  const colors: number[] = [];
  for (let i = 0; i < positions.length; i += 3) {
    const x = positions[i]!;
    const z = positions[i + 2]! + ground.z;
    const wet = ground.shore === undefined ? 0 : smooth(ground.shore - 1.5, ground.shore + 2.5, z);
    const drop = ground.shore === undefined ? 0 : smooth(ground.shore, ground.shore + 16, z) * 6;
    positions[i + 1] =
      reliefAt(ground, player.area, x, z) - drop - wet * 0.35 * (1 + 0.5 * bumps(x * 3, z * 3));
    uvs.push(x / ground.tile, z / ground.tile);
    // Large soft patches hide that one picture repeats; the bank is dark and wet.
    const k = (0.86 + 0.2 * bumps(x * 1.7 + 9, z * 1.9)) * (1 - 0.45 * wet);
    colors.push(k, k, k * (1 + 0.05 * wet), 1);
  }
  mesh.setVerticesData(VertexBuffer.PositionKind, positions);
  mesh.setVerticesData(VertexBuffer.UVKind, uvs);
  mesh.setVerticesData(VertexBuffer.ColorKind, colors);
  const normals: number[] = [];
  VertexData.ComputeNormals(positions, mesh.getIndices(), normals);
  mesh.setVerticesData(VertexBuffer.NormalKind, normals);
  mesh.hasVertexAlpha = false;
  const material = surfaces.get(ground.surface);
  material.metallicF0Factor = 0.3; // earth and grass do not shine, even against a low sun
  mesh.material = material;
  return mesh;
}
