// Floating zone labels: HTML pills projected from 3D anchors each frame.
import * as THREE from 'three';
import { ZONE_ANCHORS } from '../three/city.js';
import { ICONS } from './icons.js';
import { t } from '../i18n/index.js';

export class ZoneLabels {
  constructor(layer, camera, onClick) {
    this.layer = layer;
    this.camera = camera;
    this.els = {};
    this.vec = new THREE.Vector3();
    for (const id of Object.keys(ZONE_ANCHORS)) {
      const el = document.createElement('button');
      el.className = 'zone-label';
      el.innerHTML = `<span class="diamond">${ICONS.diamond}</span><span class="zl-text"></span>`;
      el.addEventListener('click', () => onClick(id));
      layer.appendChild(el);
      this.els[id] = el;
    }
    this.refreshText();
  }

  refreshText() {
    for (const id of Object.keys(this.els)) {
      this.els[id].querySelector('.zl-text').textContent = t(`zones.${id}.name`);
    }
  }

  update() {
    const cam = this.camera;
    const w = this.layer.clientWidth, h = this.layer.clientHeight;
    const camDist = cam.position.length();
    for (const [id, el] of Object.entries(this.els)) {
      const [x, y, z] = ZONE_ANCHORS[id];
      this.vec.set(x, y, z).project(cam);
      const behind = this.vec.z > 1;
      const sx = (this.vec.x * 0.5 + 0.5) * w;
      const sy = (-this.vec.y * 0.5 + 0.5) * h;
      if (behind || sx < -80 || sx > w + 80 || sy < 0 || sy > h) {
        el.style.opacity = '0';
        el.style.pointerEvents = 'none';
        continue;
      }
      // fade labels when zoomed far out (declutter) except a few majors
      const major = id === 'government' || id === 'industry' || id === 'suburbs' || id === 'port';
      const far = camDist > 420 && !major;
      el.style.opacity = far ? '0' : '1';
      el.style.pointerEvents = far ? 'none' : 'auto';
      el.style.transform = `translate(-50%,-130%) translate(${sx}px, ${sy}px)`;
    }
  }
}
