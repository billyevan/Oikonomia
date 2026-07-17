// The living city. Every district is ONE merged mesh (one draw call),
// rebuilt only when the economy crosses a visual threshold. Agents
// (cars, people, ships, trucks, smoke) are instanced.

import * as THREE from 'three';
import { box, cyl, cone, roof, mergeParts, MAT, seeded } from './builder.js';
import { hillHeight } from './scene.js';

// ————— district rectangles (cx, cz, w, d) —————
export const RECTS = {
  government: { cx: 0, cz: 4, w: 48, d: 40 },
  centralBank: { cx: 40, cz: -6, w: 22, d: 22 },
  cbd: { cx: 14, cz: -54, w: 84, d: 44 },
  retail: { cx: 6, cz: 78, w: 66, d: 40 },
  suburbLow: { cx: -80, cz: 14, w: 50, d: 50 },
  suburbMid: { cx: -80, cz: -52, w: 50, d: 48 },
  suburbUpper: { cx: -140, cz: -22, w: 44, d: 46 },
  suburbMega: { cx: -140, cz: -86, w: 44, d: 46 },
  industry: { cx: 104, cz: -44, w: 84, d: 92 },
  power: { cx: 106, cz: -132, w: 68, d: 46 },
  mine: { cx: -130, cz: -140, w: 58, d: 44 },
  farms: { cx: -122, cz: 86, w: 92, d: 66 },
  education: { cx: -42, cz: -104, w: 36, d: 30 },
  health: { cx: -58, cz: 64, w: 32, d: 28 },
  port: { cx: 22, cz: 128, w: 108, d: 26 },
};

export const ZONE_ANCHORS = {
  government: [0, 22, 4],
  centralBank: [40, 30, -6],
  cbd: [14, 30, -54],
  retail: [6, 12, 78],
  suburbs: [-108, 14, -36],
  industry: [104, 22, -44],
  port: [22, 14, 128],
  power: [106, 24, -132],
  resources: [-130, 16, -118],
  education: [-42, 14, -104],
  health: [-58, 14, 64],
};

// camera fly-to spots per zone: [camPos, target]
// All views look roughly southward so the sea stays in the background.
export const ZONE_VIEWS = {
  government: [[42, 48, -62], [0, 4, 4]],
  centralBank: [[68, 40, -66], [40, 8, -6]],
  cbd: [[44, 48, -118], [14, 8, -54]],
  retail: [[36, 44, 8], [6, 4, 78]],
  suburbs: [[-52, 64, -110], [-108, 2, -36]],
  industry: [[150, 56, -116], [104, 6, -44]],
  port: [[20, 96, -48], [22, 2, 146]],
  power: [[150, 52, -198], [106, 8, -132]],
  resources: [[-88, 56, -206], [-130, 2, -138]],
  education: [[-14, 42, -166], [-42, 4, -104]],
  health: [[-26, 40, 0], [-58, 4, 64]],
};

const PAL = {
  road: new THREE.Color(0x4d4f4a),
  dirt: new THREE.Color(0x8a6f4d),
  concrete: 0xcfccc0, cream: 0xe8e3d4, white: 0xf3efe4,
  glass: 0x9fb8c9, glassDark: 0x6f8fa5,
  roofDark: 0x5c5850, roofRed: 0xa65b47, roofSlate: 0x7b8894,
  shack: 0x9c7f5e, shackRoof: 0x74604a,
  factory: 0xb9b4a6, factoryTrim: 0x8e897c,
  brick: 0xb08968, wood: 0xc9a97c,
  green: 0x7c9c55, greenDark: 0x5d7f42,
  yellow: 0xf2b32a, redAcc: 0xc65a3f, blue: 0x7db3c9, water: 0x8fc3cf,
};

const rectRand = (rect, rnd, m = 4) => [
  rect.cx - rect.w / 2 + m + rnd() * (rect.w - 2 * m),
  rect.cz - rect.d / 2 + m + rnd() * (rect.d - 2 * m),
];

export class City {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.time = 0;
    this.rebuildKeys = {};
    this.smokeEmitters = [];

    this.buildStatic();
    this.buildRoads();
    this.buildForest();
    this.buildDynamicDistricts();
    this.buildAgents();
    this.buildOverlays();
  }

  add(mesh) { this.group.add(mesh); return mesh; }

  // =========================================================
  // STATIC LANDMARKS
  // =========================================================
  buildStatic() {
    const g = [];

    // — district ground plates —
    const plates = [
      ['government', 0xd6d2c2], ['centralBank', 0xd6d2c2], ['cbd', 0xc9c6ba],
      ['retail', 0xd9cfb4], ['suburbLow', 0xa9b585], ['suburbMid', 0xa2b381],
      ['suburbUpper', 0x9db37f], ['suburbMega', 0x97b17e],
      ['industry', 0xb5ac97], ['power', 0xaFA893], ['mine', 0x9d8f72],
      ['education', 0xbdc4a2], ['health', 0xc2c6ab], ['farms', 0x93a868],
    ];
    for (const [id, color] of plates) {
      const r = RECTS[id];
      box(g, r.w, 0.5, r.d, r.cx, 0.25, r.cz, color);
    }

    // — the sea: a plane running to the horizon (fog swallows the far edge) —
    const water = new THREE.Mesh(
      new THREE.PlaneGeometry(2400, 1100),
      new THREE.MeshStandardMaterial({ color: PAL.water, roughness: 0.32, metalness: 0 }),
    );
    water.rotation.x = -Math.PI / 2;
    water.position.set(0, 0.12, 142 + 550);
    this.add(water);
    this.water = water;
    // shallows band along the shoreline
    const shallows = new THREE.Mesh(
      new THREE.PlaneGeometry(2400, 26),
      new THREE.MeshStandardMaterial({ color: 0xa5d3da, roughness: 0.4, metalness: 0 }),
    );
    shallows.rotation.x = -Math.PI / 2;
    shallows.position.set(0, 0.16, 152);
    this.add(shallows);
    // sandy shore strip outside the dock
    box(g, 2400, 0.5, 10, 0, 0.22, 140, 0xd9cba0);
    box(g, 130, 2.5, 30, RECTS.port.cx, 1.2, RECTS.port.cz, PAL.concrete); // dock apron
    box(g, 130, 1.5, 3, RECTS.port.cx, 2, 143, 0x8e897c); // quay edge

    // — government: capitol —
    box(g, 30, 3, 24, 0, 1.8, 4, PAL.concrete); // podium
    box(g, 24, 8, 18, 0, 7, 4, PAL.cream);
    for (let i = -3; i <= 3; i++) cyl(g, 0.7, 0.7, 8, i * 3, 7, -4.2, PAL.white, 6);
    box(g, 26, 1.6, 20, 0, 11.6, 4, PAL.cream);
    cyl(g, 6, 7.5, 3, 0, 13.8, 4, PAL.cream, 10);
    const domeG = new THREE.SphereGeometry(5.2, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2);
    domeG.translate(0, 15, 4);
    g.push(paintExt(domeG, 0xdfd9c6));
    cyl(g, 0.3, 0.3, 4, 0, 21, 4, PAL.yellow, 5);
    // ministries flanking
    box(g, 10, 9, 12, -17, 4.5, -6, PAL.concrete);
    box(g, 10, 7, 12, 17, 3.5, -6, PAL.concrete);
    box(g, 12, 5, 8, -15, 2.5, 16, PAL.cream);
    box(g, 12, 6, 8, 15, 3, 16, PAL.cream);

    // — central bank: tower with columns + vault drum —
    box(g, 14, 2.5, 14, 40, 1.25, -6, PAL.concrete);
    box(g, 10, 22, 10, 40, 13.5, -6, 0xdcd6c4);
    for (let i = 0; i < 4; i++) cyl(g, 0.55, 0.55, 9, 36.5 + i * 2.33, 5.5, -0.4, PAL.white, 6);
    box(g, 11.5, 1.4, 11.5, 40, 25.2, -6, 0xc9c2ae);
    cyl(g, 3.4, 3.4, 4, 40, 27.9, -6, 0xbdb5a0, 10);

    // — education campus (static base; wings grow dynamically) —
    // — health hospital (static base) — dynamic extensions handled elsewhere

    // — border gates (east & west) —
    for (const bx of [168, -178]) {
      const dir = bx > 0 ? 1 : -1;
      box(g, 2, 7, 2, bx, 3.5, -6, PAL.concrete);
      box(g, 2, 7, 2, bx, 3.5, 6, PAL.concrete);
      box(g, 2.4, 1.2, 13, bx, 6.6, 0, PAL.redAcc);
      box(g, 6, 4, 5, bx - dir * 5, 2, 9, PAL.cream);
      roof(g, 6, 2, 5, bx - dir * 5, 4, 9, PAL.roofRed);
      cyl(g, 0.18, 0.18, 9, bx + dir * 2, 4.5, -10, 0x888472, 5);
      box(g, 3, 1.8, 0.15, bx + dir * 0.7, 8.2, -10, PAL.yellow);
    }

    // — farms: fields + barn —
    const fr = RECTS.farms;
    const rnd = seeded(7);
    for (let fx = 0; fx < 4; fx++) {
      for (let fz = 0; fz < 3; fz++) {
        const px = fr.cx - fr.w / 2 + 12 + fx * 22, pz = fr.cz - fr.d / 2 + 11 + fz * 21;
        const tone = [0xa8bC6a, 0xc2b464, 0x9cb060, 0xb3a75e][(fx + fz) % 4];
        box(g, 18, 0.8, 16, px, 0.7, pz, tone);
        for (let row = -3; row <= 3; row++) box(g, 16, 0.5, 0.8, px, 1.2, pz + row * 2.2, 0x87994f);
      }
    }
    box(g, 9, 5, 7, fr.cx + 30, 2.5, fr.cz - 22, PAL.roofRed);
    roof(g, 9, 3, 7, fr.cx + 30, 5, fr.cz - 22, 0x8a4a38);
    cyl(g, 2.2, 2.2, 8, fr.cx + 38, 4, fr.cz - 22, 0xb9b4a6, 9);
    cone(g, 2.4, 2, fr.cx + 38, 9, fr.cz - 22, 0x8e897c, 9);

    // — mine: terraced pit + gear —
    const mr = RECTS.mine;
    cyl(g, 24, 26, 3, mr.cx, 1.5, mr.cz, 0x8a7a58, 14);
    cyl(g, 18, 21, 3, mr.cx, 3, mr.cz, 0x7d6c4d, 14);
    cyl(g, 12, 15, 3, mr.cx, 4.2, mr.cz, 0x6f5d42, 14);
    cyl(g, 6, 9, 2.6, mr.cx, 5.2, mr.cz, 0x5c4c36, 12);
    cyl(g, 0.01, 5, 1.2, mr.cx, 6.4, mr.cz, 0x4a3d2c, 10);
    // headframe + conveyor
    box(g, 1.2, 12, 1.2, mr.cx + 18, 8, mr.cz + 10, 0x6b675c);
    box(g, 1.2, 12, 1.2, mr.cx + 14, 8, mr.cz + 10, 0x6b675c);
    box(g, 6, 1.2, 3, mr.cx + 16, 14, mr.cz + 10, PAL.redAcc);
    box(g, 16, 0.8, 2.4, mr.cx + 8, 7, mr.cz + 16, 0x8e897c, 0.3);

    // — port gantry cranes (static bodies; hooks bob in update) —
    for (const cx of [-8, 34]) {
      box(g, 2, 16, 2, cx - 5, 8, 138, PAL.redAcc);
      box(g, 2, 16, 2, cx + 5, 8, 138, PAL.redAcc);
      box(g, 14, 2, 2.6, cx, 17, 134, PAL.redAcc);
      box(g, 2.6, 2, 12, cx, 17, 132, PAL.redAcc);
    }

    // — stone plaza fountains / park —
    cyl(g, 4, 4.4, 1, 0, 0.9, 24, PAL.concrete, 12);
    cyl(g, 2.6, 2.8, 1.2, 0, 1.4, 24, PAL.blue, 12);

    const mesh = new THREE.Mesh(mergeParts(g), MAT);
    mesh.castShadow = true; mesh.receiveShadow = true;
    this.add(mesh);
  }

  // =========================================================
  // FOREST — a continuous canopy climbing the hills beyond the city
  // (three species, one InstancedMesh each = 3 draw calls total)
  // =========================================================
  buildForest() {
    const coniferParts = [];
    cyl(coniferParts, 0.28, 0.42, 1.6, 0, 0.8, 0, 0x6b4f36, 5);
    cone(coniferParts, 2.5, 4.6, 0, 3.5, 0, 0x37552e, 6);
    cone(coniferParts, 1.9, 3.6, 0, 5.6, 0, 0x3f6134, 6);
    cone(coniferParts, 1.2, 2.6, 0, 7.4, 0, 0x4a6d3b, 6);
    const coniferGeo = mergeParts(coniferParts);

    const leafParts = [];
    cyl(leafParts, 0.32, 0.46, 2.2, 0, 1.1, 0, 0x6e5238, 5);
    const crown1 = new THREE.SphereGeometry(2.6, 7, 6); crown1.scale(1, 0.85, 1); crown1.translate(0, 4.2, 0);
    leafParts.push(paintExt(crown1, 0x4c7038));
    const crown2 = new THREE.SphereGeometry(1.9, 6, 5); crown2.translate(1.2, 5.3, 0.7);
    leafParts.push(paintExt(crown2, 0x5a8042));
    const crown3 = new THREE.SphereGeometry(1.4, 6, 5); crown3.translate(-1.2, 5.5, -0.5);
    leafParts.push(paintExt(crown3, 0x55793d));
    const leafGeo = mergeParts(leafParts);

    // undergrowth: squat blobs that close the gaps between trunks
    const bushGeo = new THREE.SphereGeometry(1.5, 6, 4);
    bushGeo.scale(1.3, 0.62, 1.1);
    bushGeo.translate(0, 0.75, 0);
    paintExt(bushGeo, 0x3d5c33);

    const N_CON = 1500, N_LEAF = 700, N_BUSH = 750;
    const treeMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.96 });
    const conifers = new THREE.InstancedMesh(coniferGeo, treeMat, N_CON);
    const leafies = new THREE.InstancedMesh(leafGeo, treeMat, N_LEAF);
    const bushes = new THREE.InstancedMesh(bushGeo, treeMat, N_BUSH);

    const rnd = seeded(42);
    const m4 = new THREE.Matrix4();
    const quat = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const col = new THREE.Color();
    const rects = Object.values(RECTS);
    const segs = this.roadSegs;

    const blocked = (x, z) => {
      if (z > 128) return true; // sea & shore
      if (rects.some((r) => Math.abs(x - r.cx) < r.w / 2 + 7 && Math.abs(z - r.cz) < r.d / 2 + 7)) return true;
      for (const [[x1, z1], [x2, z2]] of segs) {
        // point-to-segment distance
        const dx = x2 - x1, dz = z2 - z1;
        const len2 = dx * dx + dz * dz;
        const tSeg = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / len2));
        const px = x1 + tSeg * dx, pz = z1 + tSeg * dz;
        if ((x - px) * (x - px) + (z - pz) * (z - pz) < 60) return true;
      }
      return false;
    };

    let ci = 0, li = 0, bi = 0;
    // clustered sampling: grove centers, trees packed tight around each so
    // crowns overlap into a canopy — sparse pockets near the city, unbroken
    // forest on the hills beyond
    for (let tries = 0; tries < 3600 && (ci < N_CON || li < N_LEAF); tries++) {
      const a = rnd() * Math.PI * 2;
      const rad = 30 + Math.pow(rnd(), 0.72) * 760;
      const gx = Math.cos(a) * rad, gz = Math.sin(a) * rad * 0.9;
      const size = rad > 210 ? 7 + (rnd() * 10 | 0) : 2 + (rnd() * 4 | 0);
      const spread = rad > 210 ? 30 : 40;
      for (let k = 0; k < size; k++) {
        const x = gx + (rnd() - 0.5) * spread;
        const z = gz + (rnd() - 0.5) * spread;
        if (blocked(x, z)) continue;
        const dist = Math.hypot(x, z);
        const s = (0.8 + rnd() * 0.9) * (dist > 300 ? 1.3 : 1);
        const y = hillHeight(x, z);
        quat.setFromAxisAngle(up, rnd() * Math.PI * 2);
        m4.compose(
          new THREE.Vector3(x, y, z),
          quat,
          new THREE.Vector3(s * (0.9 + rnd() * 0.2), s * (0.85 + rnd() * 0.4), s),
        );
        const v = 0.78 + rnd() * 0.4;
        col.setRGB(v * 0.94, v, v * 0.9);
        if (rnd() > 0.32) {
          if (ci >= N_CON) continue;
          conifers.setMatrixAt(ci, m4);
          conifers.setColorAt(ci, col);
          ci++;
        } else {
          if (li >= N_LEAF) continue;
          leafies.setMatrixAt(li, m4);
          leafies.setColorAt(li, col);
          li++;
        }
        // undergrowth beside some trees closes the canopy floor
        if (bi < N_BUSH && rnd() > 0.55) {
          const bx = x + (rnd() - 0.5) * 7, bz = z + (rnd() - 0.5) * 7;
          if (!blocked(bx, bz)) {
            const bs = 0.8 + rnd() * 1.5;
            m4.compose(new THREE.Vector3(bx, hillHeight(bx, bz), bz), quat, new THREE.Vector3(bs, bs, bs));
            bushes.setMatrixAt(bi, m4);
            const bv = 0.75 + rnd() * 0.4;
            col.setRGB(bv * 0.94, bv, bv * 0.9);
            bushes.setColorAt(bi, col);
            bi++;
          }
        }
      }
    }
    conifers.count = ci;
    leafies.count = li;
    bushes.count = bi;
    conifers.castShadow = true;
    leafies.castShadow = true; // bushes skip the shadow pass (invisible cost saving)
    this.add(conifers);
    this.add(leafies);
    this.add(bushes);
  }

  // =========================================================
  // ROADS (color lerps asphalt → dirt with infrastructure)
  // =========================================================
  buildRoads() {
    const segs = [
      // inner ring
      [[-34, -28], [64, -28]], [[64, -28], [64, 44]], [[64, 44], [-34, 44]], [[-34, 44], [-34, -28]],
      // outer ring
      [[-112, -122], [136, -122]], [[136, -122], [136, 108]], [[136, 108], [-112, 108]], [[-112, 108], [-112, -122]],
      // radials
      [[0, -28], [0, -122]], [[0, 44], [0, 118]], [[64, 0], [174, 0]], [[-34, 0], [-112, 0]],
      [[-112, 0], [-184, 0]], [[-112, -122], [-166, -122]],
      // dock road
      [[-32, 118], [76, 118]],
    ];
    this.roadSegs = segs;
    const parts = [];
    for (const [[x1, z1], [x2, z2]] of segs) {
      const len = Math.hypot(x2 - x1, z2 - z1) + 6;
      const gBox = new THREE.BoxGeometry(len, 0.6, 6.4);
      const ang = Math.atan2(z2 - z1, x2 - x1);
      gBox.rotateY(-ang);
      gBox.translate((x1 + x2) / 2, 0.35, (z1 + z2) / 2);
      parts.push(gBox);
    }
    const merged = mergeParts(parts.map((p) => paintExt(p, 0x4d4f4a)));
    this.roadMat = new THREE.MeshStandardMaterial({ color: 0x45473f, roughness: 0.98 });
    const mesh = new THREE.Mesh(merged, this.roadMat);
    mesh.receiveShadow = true;
    this.add(mesh);

    this.carPaths = {
      inner: { pts: [[-34, -28], [64, -28], [64, 44], [-34, 44]], closed: true },
      outer: { pts: [[-112, -122], [136, -122], [136, 108], [-112, 108]], closed: true },
      north: { pts: [[0, -28], [0, -122]], closed: false },
      south: { pts: [[0, 44], [0, 118]], closed: false },
      east: { pts: [[64, 0], [174, 0]], closed: false },
      west: { pts: [[-34, 0], [-184, 0]], closed: false },
    };
  }

  // =========================================================
  // DYNAMIC DISTRICTS (rebuilt on threshold change)
  // =========================================================
  buildDynamicDistricts() {
    this.dyn = {};
    for (const id of ['suburbLow', 'suburbMid', 'suburbUpper', 'suburbMega', 'cbd', 'industry', 'retail', 'containers', 'education', 'health', 'power']) {
      const mesh = new THREE.Mesh(new THREE.BufferGeometry(), MAT);
      mesh.castShadow = true; mesh.receiveShadow = true;
      this.dyn[id] = mesh;
      this.add(mesh);
    }

    // wind turbines: separate group so blades can spin
    this.turbines = [];
    const pr = RECTS.power;
    for (let i = 0; i < 6; i++) {
      const grp = new THREE.Group();
      const parts = [];
      cyl(parts, 0.5, 0.9, 18, 0, 9, 0, 0xe8e3d4, 7);
      box(parts, 2.6, 1.6, 1.6, 0, 18.3, 0, 0xd8d2c0);
      const pole = new THREE.Mesh(mergeParts(parts), MAT);
      pole.castShadow = true;
      grp.add(pole);
      const bladeParts = [];
      for (let b = 0; b < 3; b++) {
        const bg = new THREE.BoxGeometry(0.5, 7.5, 0.9);
        bg.translate(0, 3.75, 0);
        bg.rotateZ((b * Math.PI * 2) / 3);
        bladeParts.push(paintExt(bg, 0xf3efe4));
      }
      const rotor = new THREE.Mesh(mergeParts(bladeParts), MAT);
      rotor.position.set(0, 18.3, 1);
      grp.add(rotor);
      grp.userData.rotor = rotor;
      grp.position.set(pr.cx - 26 + (i % 3) * 22, 0, pr.cz - 16 + Math.floor(i / 3) * 26 + (i % 2) * 4);
      grp.visible = false;
      this.turbines.push(grp);
      this.add(grp);
    }

    // central bank beacon (pulses with the interest rate)
    this.beacon = new THREE.Mesh(
      new THREE.SphereGeometry(1.6, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0x47cfe8 }),
    );
    this.beacon.position.set(40, 31.5, -6);
    this.add(this.beacon);

    // construction cranes (visible when investment is hot)
    this.cranes = [];
    const craneSpots = [[46, -66, 0.7], [126, -14, 2.1], [-16, -66, 3.6]];
    for (const [x, z, phase] of craneSpots) {
      const grp = new THREE.Group();
      const parts = [];
      box(parts, 1.4, 26, 1.4, 0, 13, 0, PAL.yellow);
      const tower = new THREE.Mesh(mergeParts(parts), MAT);
      tower.castShadow = true;
      grp.add(tower);
      const jibParts = [];
      box(jibParts, 18, 1.1, 1.1, 6, 0, 0, PAL.yellow);
      box(jibParts, 5, 1.1, 1.1, -4.5, 0, 0, PAL.yellow);
      box(jibParts, 0.3, 6, 0.3, 13, -3, 0, 0x6b675c);
      box(jibParts, 1.4, 1.4, 1.4, 13, -6.4, 0, 0x8e897c);
      const jib = new THREE.Mesh(mergeParts(jibParts), MAT);
      jib.position.y = 25.4;
      grp.add(jib);
      grp.userData.jib = jib;
      grp.userData.phase = phase;
      grp.position.set(x, 0, z);
      grp.visible = false;
      this.cranes.push(grp);
      this.add(grp);
    }
  }

  // Residential district: class 0..3, tier 0..4, density 0..1
  buildSuburb(id, cls, tier, density) {
    const r = RECTS[id];
    const rnd = seeded(100 + cls * 7);
    const g = [];
    const cols = 5, rows = 5;
    const sx = r.w / cols, sz = r.d / rows;
    const wallByClass = [
      [0x9c7f5e, 0xb08968, 0xC7A984, 0xd8c9a4, 0xe8e3d4],
      [0xb3a284, 0xc2ad86, 0xd3c39e, 0xe0d6b8, 0xefe9d8],
      [0xc9bb9a, 0xd8cCA8, 0xe4dabc, 0xefe8d2, 0xf3efe4],
      [0xd8cCA8, 0xe4dabc, 0xefe8d2, 0xf3efe4, 0xfaf7ee],
    ];
    const roofByTier = [0x74604a, 0xa65b47, 0x8a5a44, 0x7b8894, 0x6f7d8a];
    const total = Math.round(cols * rows * (0.45 + density * 0.55));
    let n = 0;
    for (let i = 0; i < cols; i++) {
      for (let j = 0; j < rows; j++) {
        if (n >= total) break;
        n++;
        const x = r.cx - r.w / 2 + sx * (i + 0.5) + (rnd() - 0.5) * 2;
        const z = r.cz - r.d / 2 + sz * (j + 0.5) + (rnd() - 0.5) * 2;
        const ry = ((rnd() * 4) | 0) * (Math.PI / 2);
        const wall = wallByClass[cls][tier];
        const roofC = roofByTier[tier];
        if (tier === 0) {
          box(g, 3.4, 2.6, 3, x, 1.5, z, wall, ry);
          box(g, 3.9, 0.4, 3.5, x, 3, z, roofC, ry);
          if (rnd() > 0.5) box(g, 1.4, 1.6, 1.4, x + 2.2, 0.9, z + 1, 0x8a7a62, ry);
        } else if (tier === 1) {
          box(g, 4.2, 3.2, 4, x, 1.8, z, wall, ry);
          roof(g, 4.6, 2, 4.4, x, 3.4, z, roofC, ry);
        } else if (tier === 2) {
          box(g, 5, 3.8, 4.6, x, 2.1, z, wall, ry);
          roof(g, 5.5, 2.3, 5, x, 4, z, roofC, ry);
          box(g, 2.4, 0.3, 3, x + 3.4, 0.4, z, 0x87994f, ry); // garden
        } else if (tier === 3) {
          box(g, 6.4, 4.6, 5.2, x, 2.5, z, wall, ry);
          roof(g, 7, 2.4, 5.6, x, 4.8, z, roofC, ry);
          box(g, 2.6, 2.4, 2.6, x + 4.2, 1.3, z - 1, wall, ry);
          box(g, 2.6, 0.35, 3.4, x + 3.8, 0.35, z + 2.2, 0x7db3c9, ry); // pool
        } else {
          box(g, 8, 5.4, 6, x, 2.9, z, wall, ry);
          box(g, 3.4, 4, 5, x - 5, 2.2, z, wall, ry);
          box(g, 3.4, 3.4, 5, x + 5, 1.9, z, wall, ry);
          box(g, 8.6, 0.6, 6.6, x, 5.9, z, roofC, ry);
          box(g, 3.4, 0.4, 4.4, x + 4.6, 0.4, z + 3.6, 0x7db3c9, ry);
          cone(g, 1.4, 3.4, x - 5, 5.8, z, PAL.greenDark, 6);
        }
      }
    }
    // class sign color strip at district edge
    this.swapGeo(id, g);
  }

  buildCBD(count, glow) {
    const r = RECTS.cbd;
    const rnd = seeded(31);
    const g = [];
    const slots = 15;
    const heights = [];
    for (let i = 0; i < slots; i++) heights.push(9 + rnd() * 20 + (i % 5) * 2);
    for (let i = 0; i < Math.min(count, slots); i++) {
      const x = r.cx - r.w / 2 + 9 + (i % 5) * 16.4 + (rnd() - 0.5) * 2;
      const z = r.cz - r.d / 2 + 8 + Math.floor(i / 5) * 14.6;
      const h = heights[i] * (0.85 + glow * 0.3);
      const w = 7 + rnd() * 3.5, d = 7 + rnd() * 3;
      const tone = [0xd8d2c0, 0xc9c6ba, 0xdcd6c4][i % 3];
      box(g, w, h, d, x, h / 2 + 0.5, z, tone);
      // window bands
      const bands = Math.floor(h / 4);
      for (let b = 1; b <= bands; b++) {
        box(g, w + 0.15, 0.9, d + 0.15, x, b * 4, z, glow > 0.55 ? 0x9fb8c9 : 0x77848c);
      }
      box(g, w * 0.7, 1, d * 0.7, x, h + 1, z, 0x8e897c);
    }
    this.swapGeo('cbd', g);
  }

  buildIndustry(count, active, renewables) {
    const r = RECTS.industry;
    const rnd = seeded(55);
    const g = [];
    this.smokeEmitters = this.smokeEmitters.filter((e) => e.kind !== 'factory');
    const slots = 12;
    for (let i = 0; i < Math.min(count, slots); i++) {
      const x = r.cx - r.w / 2 + 12 + (i % 3) * 28 + (rnd() - 0.5) * 3;
      const z = r.cz - r.d / 2 + 12 + Math.floor(i / 3) * 22;
      const isActive = i < active;
      const wall = isActive ? PAL.factory : 0x9a968b;
      box(g, 16, 7, 11, x, 4, z, wall);
      // sawtooth roof
      for (let sTooth = 0; sTooth < 4; sTooth++) {
        roof(g, 4, 2.2, 11, x - 6 + sTooth * 4, 7.5, z, isActive ? PAL.factoryTrim : 0x8a867b);
      }
      box(g, 4, 4.5, 6, x + 10.5, 2.5, z + 1, isActive ? 0xc9c2ae : 0x9a968b);
      cyl(g, 1, 1.3, 12, x + 6, 9.5, z - 3.5, isActive ? 0xa8a294 : 0x8e897c, 7);
      if (isActive) {
        box(g, 2.6, 1.6, 0.2, x - 6.5, 5.5, z + 5.6, PAL.yellow); // lit sign
        this.smokeEmitters.push({ kind: 'factory', pos: [x + 6, 15.8, z - 3.5], rate: (1 - renewables * 0.75) });
      }
      // pallets & crates
      box(g, 2, 1.2, 2, x - 9, 0.9, z + 7, PAL.wood);
      box(g, 1.6, 1, 1.6, x - 6.4, 0.8, z + 7.4, PAL.wood);
    }
    this.swapGeo('industry', g);
  }

  buildRetail(activity) {
    const r = RECTS.retail;
    const rnd = seeded(77);
    const g = [];
    const shops = 8;
    const lit = Math.round(activity * shops);
    const awn = [PAL.redAcc, PAL.yellow, 0x7db3c9, 0x87994f];
    for (let i = 0; i < shops; i++) {
      const x = r.cx - r.w / 2 + 6 + i * 8;
      const z = r.cz - 12;
      box(g, 7, 4.5, 8, x, 2.6, z, [0xe0d6b8, 0xd8cCA8, 0xefe8d2][i % 3]);
      box(g, 7.4, 0.5, 8.4, x, 5, z, 0x8e897c);
      box(g, 7.2, 1, 1.4, x, 3.6, z + 4.4, awn[i % 4]); // awning
      if (i < lit) box(g, 3.4, 1.1, 0.25, x, 4.6, z + 4.2, PAL.yellow); // lit sign
    }
    // market stalls south row — count follows consumption
    const stalls = Math.round(3 + activity * 7);
    for (let i = 0; i < stalls; i++) {
      const x = r.cx - r.w / 2 + 8 + (i % 6) * 9.5 + (rnd() - 0.5) * 2;
      const z = r.cz + 8 + Math.floor(i / 6) * 9;
      box(g, 3.4, 1.6, 2.6, x, 1, z, PAL.wood);
      roof(g, 4.4, 1.4, 3.4, x, 2.6, z, awn[(i + 1) % 4]);
    }
    this.swapGeo('retail', g);
  }

  buildContainers(level) {
    const r = RECTS.port;
    const rnd = seeded(88);
    const g = [];
    const stacks = Math.round(level * 26);
    const cols = [PAL.redAcc, 0x7db3c9, PAL.yellow, 0x87994f, 0xc9c6ba];
    for (let i = 0; i < stacks; i++) {
      const x = r.cx - r.w / 2 + 8 + (i % 13) * 7.6;
      const z = 122 + Math.floor(i / 13) * 6;
      const hCount = 1 + ((rnd() * 2.4) | 0);
      for (let h = 0; h < hCount; h++) {
        box(g, 6, 2.4, 3.2, x, 3.8 + h * 2.5, z, cols[(i + h) % 5]);
      }
    }
    this.swapGeo('containers', g);
  }

  buildEducation(tier) {
    const r = RECTS.education;
    const g = [];
    box(g, 16, 5, 10, r.cx, 2.8, r.cz, 0xd8cCA8);
    roof(g, 16.5, 2.6, 10.5, r.cx, 5.3, r.cz, PAL.roofRed);
    box(g, 3, 7.5, 3, r.cx - 9.5, 4, r.cz, 0xe0d6b8); // clock tower
    roof(g, 3.6, 2, 3.6, r.cx - 9.5, 7.8, r.cz, PAL.roofRed);
    box(g, 2, 1.4, 0.2, r.cx - 9.5, 6, r.cz + 1.6, PAL.white);
    if (tier >= 1) { box(g, 9, 4.4, 8, r.cx + 12, 2.4, r.cz + 6, 0xe0d6b8); roof(g, 9.4, 2.2, 8.4, r.cx + 12, 4.6, r.cz + 6, PAL.roofSlate); }
    if (tier >= 2) { box(g, 9, 6, 8, r.cx - 3, 3.2, r.cz + 11, 0xefe8d2); box(g, 9.4, 0.6, 8.4, r.cx - 3, 6.5, r.cz + 11, 0x8e897c); }
    if (tier >= 3) {
      box(g, 12, 8, 9, r.cx + 9, 4.2, r.cz - 9, 0xf3efe4); // university hall
      for (let i = -2; i <= 2; i++) cyl(g, 0.4, 0.4, 5, r.cx + 9 + i * 2.2, 2.7, r.cz - 4.2, PAL.white, 6);
      box(g, 12.5, 1, 9.5, r.cx + 9, 8.7, r.cz - 9, 0xc9c2ae);
    }
    // playground
    box(g, 6, 0.3, 5, r.cx + 2, 0.5, r.cz + 6, 0xc2b464);
    this.swapGeo('education', g);
  }

  buildHealth(tier) {
    const r = RECTS.health;
    const g = [];
    const h = 6 + tier * 2.4;
    box(g, 13, h, 10, r.cx, h / 2 + 0.5, r.cz, PAL.white);
    box(g, 4.5, 2, 0.5, r.cx, h + 1, r.cz + 4.8, PAL.white);
    box(g, 3, 1, 0.6, r.cx, h + 1, r.cz + 4.85, PAL.redAcc);
    box(g, 1, 3, 0.6, r.cx, h + 1, r.cz + 4.85, PAL.redAcc);
    if (tier >= 1) box(g, 8, 4, 8, r.cx + 10, 2.5, r.cz + 2, 0xefe9d8);
    if (tier >= 2) { box(g, 8, 5.4, 8, r.cx - 10.5, 3.2, r.cz - 2, 0xefe9d8); box(g, 5, 0.4, 5, r.cx - 10.5, 6.2, r.cz - 2, 0xc65a3f); cyl(g, 0.2, 0.2, 2, r.cx - 10.5, 7, r.cz - 2, 0x8e897c, 5); }
    if (tier >= 3) box(g, 13.5, 1.2, 10.5, r.cx, h + 0.6, r.cz, 0xdcd6c4);
    // ambulance bay
    box(g, 5, 0.3, 6, r.cx + 2, 0.5, r.cz + 9, 0xb5ac97);
    this.swapGeo('health', g);
  }

  buildPower(renew) {
    const r = RECTS.power;
    const g = [];
    this.smokeEmitters = this.smokeEmitters.filter((e) => e.kind !== 'coal');
    const coalScale = 1 - renew * 0.85;
    // coal / gas block (always present, shrinks with renewables)
    box(g, 20, 10, 14, r.cx + 18, 5.5, r.cz + 4, 0xb0aa9a);
    box(g, 10, 6, 10, r.cx + 4, 3.5, r.cz + 8, 0xa8a294);
    cyl(g, 1.6, 2, 20, r.cx + 22, 15, r.cz - 1, 0xc9c2ae, 8);
    cyl(g, 1.6, 2, 17, r.cx + 15, 13.5, r.cz - 1, 0xc9c2ae, 8);
    // cooling tower
    cyl(g, 4.2, 5.6, 12, r.cx + 2, 6.5, r.cz - 8, 0xd0cab8, 12);
    cyl(g, 4.8, 4.2, 3, r.cx + 2, 14, r.cz - 8, 0xd0cab8, 12);
    if (coalScale > 0.12) {
      this.smokeEmitters.push({ kind: 'coal', pos: [r.cx + 22, 25.5, r.cz - 1], rate: coalScale * 1.6 });
      this.smokeEmitters.push({ kind: 'coal', pos: [r.cx + 15, 22.5, r.cz - 1], rate: coalScale * 1.2 });
      // coal heap
      cone(g, 4, 3.4, r.cx + 12, 1.7, r.cz + 14, 0x4a4640, 8);
    }
    // solar field scales with renewables
    const panels = Math.round(renew * 14);
    for (let i = 0; i < panels; i++) {
      const x = r.cx - r.w / 2 + 6 + (i % 7) * 6.4;
      const z = r.cz + 12 + Math.floor(i / 7) * 7;
      const pg = new THREE.BoxGeometry(5.4, 0.3, 4);
      pg.rotateX(-0.42);
      pg.translate(x, 1.8, z);
      g.push(paintExt(pg, 0x3f5d75));
      box(g, 0.4, 1.4, 0.4, x, 0.8, z + 1.4, 0x8e897c);
    }
    // substation
    box(g, 5, 3, 4, r.cx - 20, 1.9, r.cz - 12, 0x8e897c);
    cyl(g, 0.15, 0.15, 6, r.cx - 20, 5, r.cz - 12, 0x6b675c, 4);
    this.swapGeo('power', g);
  }

  swapGeo(id, parts) {
    const mesh = this.dyn[id];
    mesh.geometry.dispose();
    mesh.geometry = mergeParts(parts);
  }

  // =========================================================
  // AGENTS
  // =========================================================
  buildAgents() {
    // — cars —
    const carParts = [];
    box(carParts, 3.2, 1.1, 1.7, 0, 0.85, 0, 0xffffff);
    box(carParts, 1.7, 0.85, 1.5, -0.2, 1.8, 0, 0xffffff);
    const carGeo = mergeParts(carParts);
    this.cars = new THREE.InstancedMesh(carGeo, new THREE.MeshStandardMaterial({ roughness: 0.6 }), 90);
    this.cars.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const carCols = [0xc65a3f, 0xe8e3d4, 0x7db3c9, 0x5c5850, 0xf2b32a, 0x87994f];
    this.carData = [];
    const pathKeys = ['inner', 'inner', 'outer', 'outer', 'outer', 'north', 'south', 'east', 'west'];
    for (let i = 0; i < 90; i++) {
      const key = pathKeys[i % pathKeys.length];
      this.carData.push({
        path: key, t: Math.random() * 500, dir: 1,
        speed: 9 + Math.random() * 8, lane: Math.random() > 0.5 ? 1.7 : -1.7,
      });
      this.cars.setColorAt(i, new THREE.Color(carCols[i % carCols.length]));
    }
    this.cars.castShadow = true;
    this.add(this.cars);

    // — people —
    const pParts = [];
    cyl(pParts, 0.32, 0.42, 1.2, 0, 0.6, 0, 0xffffff, 6);
    const headG = new THREE.SphereGeometry(0.32, 6, 5);
    headG.translate(0, 1.5, 0);
    pParts.push(paintExt(headG, 0xd9b38c));
    this.people = new THREE.InstancedMesh(mergeParts(pParts), new THREE.MeshStandardMaterial({ roughness: 0.9 }), 130);
    this.people.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const pCols = [0xc65a3f, 0x7db3c9, 0xf2b32a, 0x5d7f42, 0x8a6f9e, 0x5c5850];
    this.peopleData = [];
    const homes = ['suburbLow', 'suburbLow', 'suburbMid', 'suburbMid', 'retail', 'retail', 'government', 'cbd', 'suburbUpper', 'education', 'health', 'port'];
    const prnd = seeded(9);
    for (let i = 0; i < 130; i++) {
      const rect = RECTS[homes[i % homes.length]];
      const [x, z] = rectRand(rect, prnd);
      this.peopleData.push({ rect, x, z, tx: x, tz: z, wait: prnd() * 3 });
      this.people.setColorAt(i, new THREE.Color(pCols[i % pCols.length]));
    }
    this.add(this.people);

    // — ships —
    this.ships = [];
    for (let i = 0; i < 6; i++) {
      const grp = new THREE.Group();
      const parts = [];
      box(parts, 16, 2.4, 5.4, 0, 1.2, 0, [0x3f5d75, 0x8a4a38, 0x4a5d4a][i % 3]);
      box(parts, 15, 1.2, 4.8, 0, 2.8, 0, 0xd8d2c0);
      box(parts, 3.4, 3.4, 4, -5, 4.6, 0, 0xe8e3d4);
      box(parts, 1, 1.6, 0.8, -5, 7, 0, 0xc65a3f);
      // deck containers
      for (let cIdx = 0; cIdx < 4; cIdx++) box(parts, 2.6, 1.6, 3.4, 0.5 + cIdx * 2.9, 4, 0, [0xc65a3f, 0xf2b32a, 0x7db3c9, 0x87994f][(cIdx + i) % 4]);
      const m = new THREE.Mesh(mergeParts(parts), MAT);
      m.castShadow = true;
      grp.add(m);
      grp.position.set(230 + i * 40, 0.4, 158 + (i % 2) * 10);
      grp.userData = { state: 'in', idx: i, t: Math.random() * 10 };
      this.ships.push(grp);
      this.add(grp);
    }

    // — trucks (trade flow + border queue) —
    const tParts = [];
    box(tParts, 2.2, 2.2, 2.2, -2.6, 1.6, 0, 0xd8d2c0);
    box(tParts, 4.6, 2.6, 2.3, 1, 1.9, 0, 0xffffff);
    this.trucks = new THREE.InstancedMesh(mergeParts(tParts), new THREE.MeshStandardMaterial({ roughness: 0.7 }), 26);
    this.trucks.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    const tCols = [0xc65a3f, 0x7db3c9, 0xf2b32a, 0x87994f, 0x8e897c];
    this.truckData = [];
    for (let i = 0; i < 26; i++) {
      this.truckData.push({ t: Math.random() * 400, queueSlot: i });
      this.trucks.setColorAt(i, new THREE.Color(tCols[i % tCols.length]));
    }
    this.trucks.castShadow = true;
    this.add(this.trucks);

    // — smoke (one Points cloud for all emitters) —
    const N = 260;
    const pos = new Float32Array(N * 3);
    this.smokeData = [];
    for (let i = 0; i < N; i++) {
      this.smokeData.push({ age: Math.random() * 6, life: 4 + Math.random() * 4, emitter: 0, drift: Math.random() * 2 });
      pos[i * 3 + 1] = -100;
    }
    const smokeGeo = new THREE.BufferGeometry();
    smokeGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const smokeTex = makeSmokeSprite();
    this.smokeMat = new THREE.PointsMaterial({
      size: 7, map: smokeTex, transparent: true, opacity: 0.32,
      color: 0xb9b4ac, depthWrite: false, sizeAttenuation: true,
    });
    this.smoke = new THREE.Points(smokeGeo, this.smokeMat);
    this.smoke.frustumCulled = false;
    this.add(this.smoke);
  }

  // =========================================================
  // HEATMAP OVERLAYS
  // =========================================================
  buildOverlays() {
    this.overlayMode = 'none';
    this.overlayPlanes = {};
    const ids = ['suburbLow', 'suburbMid', 'suburbUpper', 'suburbMega', 'industry', 'cbd', 'retail', 'power', 'mine', 'port', 'government', 'education', 'health', 'farms'];
    for (const id of ids) {
      const r = RECTS[id];
      const m = new THREE.Mesh(
        new THREE.PlaneGeometry(r.w + 4, r.d + 4),
        new THREE.MeshBasicMaterial({ color: 0x00ff00, transparent: true, opacity: 0, depthWrite: false }),
      );
      m.rotation.x = -Math.PI / 2;
      m.position.set(r.cx, 0.9, r.cz);
      this.overlayPlanes[id] = m;
      this.add(m);
    }
  }

  setOverlay(mode) { this.overlayMode = mode; }

  updateOverlays(vis) {
    const mode = this.overlayMode;
    const heat = new THREE.Color();
    // green (good) → yellow → red (bad)
    const setHeat = (id, bad, alpha = 0.6) => {
      const p = this.overlayPlanes[id];
      const t = THREE.MathUtils.clamp(bad, 0, 1);
      heat.setHSL(0.36 * (1 - t), 0.95, 0.5 + 0.06 * Math.sin(this.time * 2.2));
      p.material.color.copy(heat);
      p.material.opacity += ((mode === 'none' ? 0 : alpha) - p.material.opacity) * 0.1;
    };
    if (mode === 'u') {
      setHeat('suburbLow', vis.districtU.suburbLow);
      setHeat('suburbMid', vis.districtU.suburbMid);
      setHeat('suburbUpper', vis.districtU.suburbUpper);
      setHeat('suburbMega', vis.districtU.suburbMega);
      setHeat('industry', vis.districtU.industry);
      setHeat('cbd', vis.districtU.cbd);
      setHeat('retail', vis.districtU.retail);
      for (const id of ['power', 'mine', 'port', 'government', 'education', 'health', 'farms']) setHeat(id, vis.districtU.industry, 0.3);
    } else if (mode === 'wealth') {
      setHeat('suburbLow', 1 - vis.classWealth[0]);
      setHeat('suburbMid', 1 - vis.classWealth[1]);
      setHeat('suburbUpper', 1 - vis.classWealth[2]);
      setHeat('suburbMega', 1 - vis.classWealth[3]);
      setHeat('retail', 1 - vis.consumption);
      setHeat('cbd', 1 - vis.investment);
      setHeat('industry', 1 - vis.investment);
      for (const id of ['power', 'mine', 'port', 'government', 'education', 'health', 'farms']) setHeat(id, 0.5 - vis.activity * 0.4, 0.18);
    } else if (mode === 'pollution') {
      const base = vis.pollution;
      const w = { power: 1.15, industry: 1.0, mine: 0.85, port: 0.6, cbd: 0.5, retail: 0.45, government: 0.4, suburbLow: 0.55, suburbMid: 0.45, suburbUpper: 0.35, suburbMega: 0.3, education: 0.4, health: 0.45, farms: 0.3 };
      for (const id of Object.keys(w)) setHeat(id, base * w[id]);
    } else {
      for (const id of Object.keys(this.overlayPlanes)) {
        const p = this.overlayPlanes[id];
        p.material.opacity += (0 - p.material.opacity) * 0.12;
      }
    }
  }

  // =========================================================
  // PER-FRAME UPDATE
  // =========================================================
  update(vis, params, dt, fogColorTarget) {
    this.time += dt;
    const T = this.time;

    // — rebuild districts on threshold crossings —
    const key = (id, v) => {
      if (this.rebuildKeys[id] !== v) { this.rebuildKeys[id] = v; return true; }
      return false;
    };
    const suburbIds = ['suburbLow', 'suburbMid', 'suburbUpper', 'suburbMega'];
    for (let cIdx = 0; cIdx < 4; cIdx++) {
      const tier = Math.min(4, Math.floor(vis.classWealth[cIdx] * 5));
      const density = Math.round(vis.population * 4) / 4;
      if (key(suburbIds[cIdx], `${tier}|${density}`)) this.buildSuburb(suburbIds[cIdx], cIdx, tier, density);
    }
    const cbdCount = Math.round(4 + vis.investment * 10);
    if (key('cbd', `${cbdCount}|${Math.round(vis.confidence * 3)}`)) this.buildCBD(cbdCount, vis.confidence);
    const facCount = Math.round(5 + vis.investment * 6);
    const facActive = Math.round(facCount * (0.35 + vis.activity * 0.65));
    if (key('industry', `${facCount}|${facActive}|${Math.round(vis.renewables * 4)}`)) {
      this.buildIndustry(facCount, facActive, vis.renewables);
    }
    if (key('retail', Math.round(vis.consumption * 8))) this.buildRetail(vis.consumption);
    if (key('containers', Math.round(vis.imports * 9))) this.buildContainers(vis.imports);
    if (key('education', Math.min(3, Math.floor(vis.edu * 4.2)))) this.buildEducation(Math.min(3, Math.floor(vis.edu * 4.2)));
    if (key('health', Math.min(3, Math.floor(vis.health * 4.2)))) this.buildHealth(Math.min(3, Math.floor(vis.health * 4.2)));
    if (key('power', Math.round(vis.renewables * 12))) this.buildPower(vis.renewables);

    // — roads: asphalt ⇄ dirt with infrastructure quality —
    this.roadMat.color.copy(PAL.dirt).lerp(PAL.road, THREE.MathUtils.smoothstep(vis.infra, 0.12, 0.75));

    // — turbines —
    const tActive = Math.round(vis.renewables * 6);
    this.turbines.forEach((tb, i) => {
      tb.visible = i < tActive;
      if (tb.visible) tb.userData.rotor.rotation.z += dt * (1.5 + (i % 3) * 0.4);
    });

    // — cranes appear when investment is hot —
    const craneOn = vis.investment > 0.62;
    this.cranes.forEach((cr, i) => {
      cr.visible = craneOn && i <= vis.investment * 3;
      if (cr.visible) cr.userData.jib.rotation.y = Math.sin(T * 0.25 + cr.userData.phase) * 1.2;
    });

    // — central bank beacon pulses with the policy rate —
    const rate = params.interestRate / 15;
    const pulse = 0.75 + Math.sin(T * (1 + rate * 7)) * 0.35;
    this.beacon.scale.setScalar(0.7 + pulse * 0.5 + rate * 0.5);
    this.beacon.material.color.setHSL(0.52 - rate * 0.45, 0.85, 0.55 + pulse * 0.1);

    // — cars —
    const carCount = Math.round(10 + vis.activity * 55 + vis.consumption * 20);
    const speedMul = 0.35 + vis.infra * 0.85;
    this.cars.count = Math.min(90, carCount);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), s1 = new THREE.Vector3(1, 1, 1);
    for (let i = 0; i < this.cars.count; i++) {
      const c = this.carData[i];
      c.t += c.speed * speedMul * dt;
      const { x, z, ang } = samplePath(this.carPaths[c.path], c.t, c.lane);
      q.setFromAxisAngle(up, -ang);
      m4.compose(new THREE.Vector3(x, 0.4, z), q, s1);
      this.cars.setMatrixAt(i, m4);
    }
    this.cars.instanceMatrix.needsUpdate = true;

    // — people —
    const pplCount = Math.round(20 + vis.employmentRate * vis.population * 100);
    this.people.count = Math.min(130, pplCount);
    for (let i = 0; i < this.people.count; i++) {
      const p = this.peopleData[i];
      if (p.wait > 0) { p.wait -= dt; } else {
        const dx = p.tx - p.x, dz = p.tz - p.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.5) {
          const [nx, nz] = rectRand(p.rect, Math.random);
          p.tx = nx; p.tz = nz; p.wait = Math.random() * 4;
        } else {
          p.x += (dx / dist) * 3.2 * dt;
          p.z += (dz / dist) * 3.2 * dt;
        }
      }
      const bob = Math.abs(Math.sin(T * 6 + i)) * 0.15;
      m4.compose(new THREE.Vector3(p.x, 0.5 + bob, p.z), q.identity(), s1);
      this.people.setMatrixAt(i, m4);
    }
    this.people.instanceMatrix.needsUpdate = true;

    // — ships: exports decide how many sail & queue —
    const shipTarget = Math.round(0.5 + vis.exports * 5.4);
    this.ships.forEach((ship, i) => {
      const u = ship.userData;
      const active = i < shipTarget;
      ship.visible = active || ship.position.x < 220;
      if (!ship.visible) return;
      const queueX = 66 - u.idx * 26;
      if (active) {
        // sail in toward queue slot, bob at dock
        if (ship.position.x > queueX + 1) {
          ship.position.x -= dt * 11;
          ship.position.z += (152 - ship.position.z) * dt * 0.4;
        } else {
          ship.position.z += (150 - ship.position.z) * dt * 0.5;
        }
      } else {
        // sail away west then respawn east
        ship.position.x -= dt * 14;
        ship.position.z += (166 - ship.position.z) * dt * 0.3;
        if (ship.position.x < -230) ship.position.set(240 + Math.random() * 60, 0.4, 158);
      }
      ship.position.y = 0.4 + Math.sin(T * 0.8 + i * 2) * 0.25;
      ship.rotation.z = Math.sin(T * 0.6 + i) * 0.02;
    });

    // — trucks: flow with trade volume; queue at border when tariffs bite —
    const tradeVol = (vis.exports + vis.imports) / 2;
    const truckCount = Math.round(4 + tradeVol * 16);
    const queueLen = Math.round(vis.tariffFriction * 9);
    this.trucks.count = Math.min(26, truckCount + queueLen);
    for (let i = 0; i < this.trucks.count; i++) {
      const tr = this.truckData[i];
      let x, z, ang = 0;
      if (i < queueLen) {
        // parked queue on the east road approaching the border gate
        x = 160 - i * 7.5; z = -2.1; ang = 0;
      } else {
        tr.t += dt * (8 + (i % 4)) * (0.4 + vis.infra * 0.7);
        const path = i % 2 === 0
          ? { pts: [[64, 0], [174, 0]], closed: false }        // border run
          : { pts: [[0, 44], [0, 118], [-30, 118], [70, 118]], closed: false }; // port run
        const smp = samplePath(path, tr.t, 2.1);
        x = smp.x; z = smp.z; ang = smp.ang;
      }
      q.setFromAxisAngle(up, -ang);
      m4.compose(new THREE.Vector3(x, 0.4, z), q, s1);
      this.trucks.setMatrixAt(i, m4);
    }
    this.trucks.instanceMatrix.needsUpdate = true;

    // — smoke —
    const posAttr = this.smoke.geometry.attributes.position;
    const emitters = this.smokeEmitters;
    const totalRate = emitters.reduce((a, e) => a + e.rate, 0.001);
    this.smokeMat.opacity = 0.12 + vis.pollution * 0.3;
    for (let i = 0; i < this.smokeData.length; i++) {
      const sd = this.smokeData[i];
      sd.age += dt;
      if (sd.age > sd.life) {
        sd.age = 0;
        // pick an emitter weighted by rate; park unused particles
        if (emitters.length && Math.random() < totalRate / 2.4) {
          let rPick = Math.random() * totalRate;
          sd.emitter = 0;
          for (let e = 0; e < emitters.length; e++) { rPick -= emitters[e].rate; if (rPick <= 0) { sd.emitter = e; break; } }
        } else sd.emitter = -1;
      }
      if (sd.emitter < 0 || !emitters[sd.emitter]) { posAttr.setXYZ(i, 0, -100, 0); continue; }
      const em = emitters[sd.emitter];
      const f = sd.age / sd.life;
      posAttr.setXYZ(
        i,
        em.pos[0] + Math.sin(sd.drift * 6 + f * 4) * (1 + f * 5) + f * 8,
        em.pos[1] + f * 16,
        em.pos[2] + Math.cos(sd.drift * 5 + f * 3) * (1 + f * 4),
      );
    }
    posAttr.needsUpdate = true;

    // — smog tint on the sky/fog —
    if (fogColorTarget) {
      const clean = new THREE.Color(0xd8dec9);
      const dirty = new THREE.Color(0xc4b89e);
      fogColorTarget.copy(clean).lerp(dirty, vis.pollution * 0.85);
    }

    this.updateOverlays(vis);
  }
}

function paintExt(geo, color) {
  const c = new THREE.Color(color);
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = c.r; arr[i * 3 + 1] = c.g; arr[i * 3 + 2] = c.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

// walk a polyline path by distance t (loops if closed, ping-pongs if open)
function samplePath(path, t, lane = 0) {
  const pts = path.pts;
  const segLens = [];
  let total = 0;
  const nSegs = path.closed ? pts.length : pts.length - 1;
  for (let i = 0; i < nSegs; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    segLens.push(L); total += L;
  }
  let d;
  if (path.closed) d = ((t % total) + total) % total;
  else {
    const cycle = total * 2;
    const m = ((t % cycle) + cycle) % cycle;
    d = m < total ? m : cycle - m;
  }
  for (let i = 0; i < nSegs; i++) {
    if (d <= segLens[i] || i === nSegs - 1) {
      const a = pts[i], b = pts[(i + 1) % pts.length];
      const f = segLens[i] === 0 ? 0 : d / segLens[i];
      const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
      // lane offset perpendicular
      const nx = -Math.sin(ang) * lane, nz = Math.cos(ang) * lane;
      return { x: a[0] + (b[0] - a[0]) * f + nx, z: a[1] + (b[1] - a[1]) * f + nz, ang };
    }
    d -= segLens[i];
  }
  return { x: pts[0][0], z: pts[0][1], ang: 0 };
}

function makeSmokeSprite() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,255,255,0.9)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.4)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  return tex;
}
