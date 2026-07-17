// Bottom HUD: the economy's vital signs + time controls.
import { t, getLang } from '../i18n/index.js';
import { ICONS } from './icons.js';

const fmt = (v, d = 1) => v.toLocaleString(getLang() === 'id' ? 'id-ID' : 'en-US', { minimumFractionDigits: d, maximumFractionDigits: d });

const INDICATORS = [
  { id: 'growth', get: (s) => s.growth, unit: '%', trendGood: 1, bands: [0.2, 5.5] },
  { id: 'inflation', get: (s) => s.inflation, unit: '%', trendGood: -1, bands: null, gauge: (v) => (v < 1 ? 'warn' : v <= 4.5 ? 'good' : v <= 7 ? 'warn' : 'bad') },
  { id: 'unemployment', get: (s) => s.unemployment, unit: '%', trendGood: -1, gauge: (v) => (v <= 5.5 ? 'good' : v <= 8.5 ? 'warn' : 'bad') },
  { id: 'budget', get: (s) => s.budget, unit: '%', trendGood: 1, gauge: (v) => (v > -3 ? 'good' : v > -6.5 ? 'warn' : 'bad') },
  { id: 'debt', get: (s) => s.debtGdp, unit: '%', trendGood: -1, gauge: (v) => (v < 75 ? 'good' : v < 110 ? 'warn' : 'bad'), d: 0, eps: 0.12 },
  { id: 'happiness', get: (s) => s.happiness, unit: '', trendGood: 1, gauge: (v) => (v >= 58 ? 'good' : v >= 38 ? 'warn' : 'bad'), d: 0, eps: 0.1 },
  { id: 'population', get: (s) => s.population, unit: 'M', trendGood: 1, gauge: () => '', d: 2, eps: 0.001 },
];

export class Hud {
  constructor(root, economy, { onIndicator, onSpeed }) {
    this.root = root;
    this.economy = economy;
    this.onIndicator = onIndicator;
    this.onSpeed = onSpeed;
    this.prev = {};
    this.speed = 1;
    this.render();
  }

  render() {
    this.root.innerHTML = '';
    this.chips = {};
    for (const ind of INDICATORS) {
      const chip = document.createElement('button');
      chip.className = 'hud-chip';
      chip.innerHTML = `<span class="k">${t(`indicators.${ind.id}.name`)}</span><span class="v"><span class="num"></span><span class="trend flat">—</span></span>`;
      chip.addEventListener('click', () => this.onIndicator(ind.id));
      this.root.appendChild(chip);
      this.chips[ind.id] = chip;
    }
    const time = document.createElement('div');
    time.className = 'hud-time';
    time.innerHTML = `
      <button class="time-btn" data-speed="0" title="${t('ui.pause')}">${ICONS.pause}</button>
      <button class="time-btn active" data-speed="1" title="${t('ui.play')}">${ICONS.play}</button>
      <button class="time-btn" data-speed="3" title="${t('ui.fast')}">${ICONS.fast}</button>
    `;
    time.querySelectorAll('.time-btn').forEach((b) => {
      b.addEventListener('click', () => {
        this.speed = parseFloat(b.dataset.speed);
        time.querySelectorAll('.time-btn').forEach((x) => x.classList.toggle('active', x === b));
        this.onSpeed(this.speed);
      });
    });
    this.root.appendChild(time);
    this.update(true);
  }

  update(force = false) {
    const s = this.economy.state;
    for (const ind of INDICATORS) {
      const chip = this.chips[ind.id];
      if (!chip) continue;
      const v = ind.get(s);
      const d = ind.d ?? 1;
      const numEl = chip.querySelector('.num');
      const trendEl = chip.querySelector('.trend');
      const vEl = chip.querySelector('.v');
      numEl.textContent = `${ind.id === 'budget' && v > 0 ? '+' : ''}${fmt(v, d)}${ind.unit}`;
      const prev = this.prev[ind.id];
      if (prev !== undefined && !force) {
        const delta = v - prev;
        const eps = ind.eps ?? 0.03;
        if (Math.abs(delta) < eps) { trendEl.textContent = '—'; trendEl.className = 'trend flat'; }
        else {
          const goodDir = delta * ind.trendGood > 0;
          trendEl.textContent = delta > 0 ? '▲' : '▼';
          trendEl.className = `trend ${goodDir ? 'up' : 'down'}`;
        }
      }
      this.prev[ind.id] = v;
      const gauge = ind.gauge
        ? ind.gauge(v)
        : (ind.bands ? (v >= ind.bands[0] && v <= ind.bands[1] ? 'good' : v < ind.bands[0] - 2 ? 'bad' : 'warn') : '');
      vEl.className = `v ${gauge}`;
    }
  }
}

export function statusInfo(economy) {
  const s = economy.state;
  const regime = s.regime;
  const cls = ['boom', 'expansion', 'stable'].includes(regime) ? '' : ['overheating', 'recession'].includes(regime) ? 'warn' : 'bad';
  return { regime, cls, year: s.year, quarter: s.quarter };
}
