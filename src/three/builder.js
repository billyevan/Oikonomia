// Tiny procedural-geometry kit: push colored boxes/cylinders into a list,
// merge them into ONE BufferGeometry with vertex colors → one draw call
// per district instead of hundreds of meshes.

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const _color = new THREE.Color();

function paint(geo, color) {
  _color.set(color);
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    arr[i * 3] = _color.r; arr[i * 3 + 1] = _color.g; arr[i * 3 + 2] = _color.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

export function box(list, w, h, d, x, y, z, color, ry = 0) {
  const g = new THREE.BoxGeometry(w, h, d);
  if (ry) g.rotateY(ry);
  g.translate(x, y, z);
  list.push(paint(g, color));
}

export function cyl(list, rTop, rBot, h, x, y, z, color, seg = 8) {
  const g = new THREE.CylinderGeometry(rTop, rBot, h, seg);
  g.translate(x, y, z);
  list.push(paint(g, color));
}

export function cone(list, r, h, x, y, z, color, seg = 7) {
  const g = new THREE.ConeGeometry(r, h, seg);
  g.translate(x, y, z);
  list.push(paint(g, color));
}

// Prism roof (gable): a box scaled to a wedge via custom geometry
export function roof(list, w, h, d, x, y, z, color, ry = 0) {
  const g = new THREE.CylinderGeometry(0, 1, 1, 4, 1);
  g.rotateY(Math.PI / 4);
  g.scale(w * 0.72, h, d * 0.72);
  if (ry) g.rotateY(ry);
  g.translate(x, y + h / 2 - h / 2, z);
  g.translate(0, h / 2, 0);
  list.push(paint(g, color));
}

export function mergeParts(list) {
  if (!list.length) return new THREE.BufferGeometry();
  const merged = mergeGeometries(list, false);
  for (const g of list) g.dispose();
  return merged;
}

export function makeMesh(list, material, { shadow = true } = {}) {
  const mesh = new THREE.Mesh(mergeParts(list), material);
  mesh.castShadow = shadow;
  mesh.receiveShadow = shadow;
  return mesh;
}

export const MAT = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });

export const rand = (a, b) => a + Math.random() * (b - a);
// deterministic pseudo-random for stable layouts
export function seeded(seed) {
  let s = seed;
  return () => {
    s = (s * 16807 + 19) % 2147483647;
    return (s & 0xfffff) / 0xfffff;
  };
}
