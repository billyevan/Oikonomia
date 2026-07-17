import './styles.css';
import '@fontsource-variable/hanken-grotesk';
import * as THREE from 'three';
import gsap from 'gsap';

import { createScene } from './three/scene.js';
import { City, ZONE_VIEWS } from './three/city.js';
import { Economy, initialState } from './engine/model.js';
import { defaultParams, PARAM_BY_ID, VIRTUAL_BY_ID, LEVELS } from './engine/params.js';
import { t, getLang, setLang, onLangChange } from './i18n/index.js';

import { Panel } from './ui/panel.js';
import { Hud, statusInfo } from './ui/hud.js';
import { ZoneLabels } from './ui/labels.js';
import { showZoneCard, showIndicatorCard, showParamModal, showAboutModal } from './ui/cards.js';
import { showCascade } from './ui/cascade.js';
import { pushToast } from './ui/toasts.js';
import { renderIntro } from './ui/intro.js';
import { ICONS } from './ui/icons.js';

// ————— core objects —————
const container = document.getElementById('scene-container');
const { scene, camera, renderer, controls, flyIn, flyTo } = createScene(container);
scene.background = scene.fog.color; // fog & sky share a color (smog tints both)

const economy = new Economy();
const city = new City(scene);

// ————— UI refs —————
const els = {
  panel: document.getElementById('policy-panel'),
  hud: document.getElementById('hud'),
  labels: document.getElementById('labels-layer'),
  zoneCard: document.getElementById('zone-card'),
  indicatorCard: document.getElementById('indicator-card'),
  infoModal: document.getElementById('info-modal'),
  cascade: document.getElementById('cascade-card'),
  toasts: document.getElementById('toasts'),
  intro: document.getElementById('intro-overlay'),
  viewTools: document.getElementById('view-tools'),
  statusText: document.querySelector('.status-text'),
  statusTime: document.querySelector('.status-time'),
  statusDot: document.querySelector('.status-dot'),
  btnLang: document.getElementById('btn-lang'),
  btnAbout: document.getElementById('btn-about'),
};

// ————— difficulty level (how many levers are exposed) —————
let level = localStorage.getItem('oik-level');
if (!LEVELS.includes(level)) level = 'basic';
function setLevel(l) {
  level = l;
  localStorage.setItem('oik-level', l);
}

// ————— cascade detection (direction from drag start, debounced) —————
const dragStart = {};
let cascadeTimer = null;
function onParamChange(id, v) {
  const virt = VIRTUAL_BY_ID[id];
  if (dragStart[id] === undefined) dragStart[id] = virt ? virt.value(economy) : economy.params[id];
  if (virt) virt.apply(economy, v);
  else economy.setParam(id, v);
  clearTimeout(cascadeTimer);
  cascadeTimer = setTimeout(() => {
    const from = dragStart[id];
    delete dragStart[id];
    if (Math.abs(v - from) < 1e-9) return;
    showCascade(els.cascade, id, v > from ? 'up' : 'down');
  }, 450);
}

// ————— panel + hud —————
const panelToggle = document.createElement('button');
panelToggle.id = 'panel-toggle';
panelToggle.className = 'pill';
document.getElementById('app').appendChild(panelToggle);
function setPanelHidden(hidden) {
  els.panel.classList.toggle('hidden', hidden);
  panelToggle.classList.toggle('visible', hidden);
}
panelToggle.addEventListener('click', () => setPanelHidden(false));
function renderPanelToggle() {
  panelToggle.innerHTML = `${ICONS.sliders}<span>${t('ui.showPanel')}</span>`;
}
renderPanelToggle();

let panel = new Panel(els.panel, economy, {
  onParamChange,
  onInfo: (pid) => showParamModal(els.infoModal, pid, economy),
  onToggle: () => setPanelHidden(true),
  level,
  onLevelChange: setLevel,
});

let speed = 1;
let hud = new Hud(els.hud, economy, {
  onIndicator: (iid) => showIndicatorCard(els.indicatorCard, iid, economy, {}),
  onSpeed: (sp) => { speed = sp; },
});

// ————— zone labels + fly-to —————
const zoneLabels = new ZoneLabels(els.labels, camera, (zoneId) => {
  const [pos, target] = ZONE_VIEWS[zoneId];
  flyTo(pos, target);
  showZoneCard(els.zoneCard, zoneId, economy, {
    onParamJump: (pid) => {
      const grp = PARAM_BY_ID[pid].group;
      panel.activeGroup = grp;
      panel.render();
      showParamModal(els.infoModal, pid, economy);
    },
  });
});

// ————— heatmap legend —————
const legend = document.createElement('div');
legend.id = 'heat-legend';
document.getElementById('app').appendChild(legend);
function updateLegend() {
  const mode = city.overlayMode;
  legend.classList.toggle('visible', mode !== 'none');
  if (mode === 'none') return;
  const title = { u: t('ui.heatLegend.u'), wealth: t('ui.heatLegend.wealth'), pollution: t('ui.heatLegend.pollution') }[mode];
  legend.innerHTML = `
    <span class="hl-title">${title}</span>
    <span class="hl-bar"></span>
    <span class="hl-row"><span>${t('ui.legendGood')}</span><span>${t('ui.legendBad')}</span></span>`;
}

// ————— view tools (right side) —————
function renderViewTools() {
  els.viewTools.innerHTML = '';
  const overlays = [
    ['none', 'camera', t('ui.overlayNone')],
    ['u', 'people', t('ui.overlayU')],
    ['wealth', 'home', t('ui.overlayWealth')],
    ['pollution', 'wind', t('ui.overlayPollution')],
  ];
  let mode = city.overlayMode;
  for (const [id, icon, label] of overlays) {
    const b = document.createElement('button');
    b.className = 'tool-btn' + (mode === id ? ' active' : '');
    b.innerHTML = `${ICONS[icon]}<span class="tip">${label}</span>`;
    b.addEventListener('click', () => {
      city.setOverlay(id);
      renderViewTools();
      updateLegend();
    });
    els.viewTools.appendChild(b);
  }
  const div = document.createElement('div');
  div.className = 'tool-divider';
  els.viewTools.appendChild(div);

  const resetBtn = document.createElement('button');
  resetBtn.className = 'tool-btn';
  resetBtn.innerHTML = `${ICONS.scroll}<span class="tip">${t('ui.resetView')}</span>`;
  resetBtn.addEventListener('click', () => flyTo([165, 152, -225], [0, 0, 8]));
  els.viewTools.appendChild(resetBtn);

  const restartBtn = document.createElement('button');
  restartBtn.className = 'tool-btn';
  restartBtn.innerHTML = `${ICONS.restart}<span class="tip">${t('ui.restart')}</span>`;
  restartBtn.addEventListener('click', () => {
    if (!confirm(t('ui.restartConfirm'))) return;
    economy.params = defaultParams();
    economy.state = initialState();
    economy.history = [];
    economy.events = [];
    economy._lastEvent = {};
    panel.render();
    hud.prev = {};
    hud.update(true);
  });
  els.viewTools.appendChild(restartBtn);
}
renderViewTools();

// ————— topbar —————
function renderTopbar() {
  els.btnAbout.textContent = t('ui.about');
  els.btnLang.textContent = t('ui.langButton');
}
els.btnAbout.addEventListener('click', () => showAboutModal(els.infoModal));
els.btnLang.addEventListener('click', () => setLang(getLang() === 'en' ? 'id' : 'en'));
renderTopbar();

function updateStatus() {
  const { regime, cls, year, quarter } = statusInfo(economy);
  els.statusText.textContent = t(`regimes.${regime}`);
  els.statusTime.textContent = `${t('ui.yearShort')} ${year} · ${t('ui.quarterShort')}${quarter}`;
  els.statusDot.className = `status-dot ${cls}`;
  els.statusDot.textContent = String(year);
}
updateStatus();

// ————— hint chip —————
const hint = document.createElement('div');
hint.id = 'hint-chip';
hint.innerHTML = `<span class="mouse">${ICONS.scroll}</span><span>${t('ui.dragHint')}</span>`;
document.getElementById('app').appendChild(hint);
let hintDismissed = false;
controls.addEventListener('start', () => {
  if (hintDismissed) return;
  hintDismissed = true;
  hint.classList.add('gone');
});

// ————— language switching re-renders everything textual —————
onLangChange(() => {
  updateLegend();
  renderPanelToggle();
  panel.render();
  hud.render();
  zoneLabels.refreshText();
  renderViewTools();
  renderTopbar();
  updateStatus();
  hint.querySelector('span:last-child').textContent = t('ui.dragHint');
  els.zoneCard.innerHTML = '';
  els.indicatorCard.innerHTML = '';
  els.cascade.innerHTML = '';
  els.infoModal.classList.remove('open');
});

// ————— intro —————
renderIntro(els.intro, () => {
  els.intro.classList.add('leaving');
  setTimeout(() => els.intro.classList.add('gone'), 900);
  flyIn();
}, {
  get: () => level,
  set: (l) => {
    setLevel(l);
    panel.level = l;
    panel.render();
  },
});

// ————— simulation clock: one quarter every 1.9s (÷ speed) —————
const QUARTER_MS = 1900;
let acc = 0;
let last = performance.now();

function tickEconomy() {
  economy.tick();
  hud.update();
  updateStatus();
  for (const ev of economy.drainEvents()) pushToast(els.toasts, ev.id, ev.type);
}

// ————— render loop —————
renderer.setAnimationLoop(() => {
  const now = performance.now();
  const dtMs = Math.min(now - last, 100);
  last = now;

  if (speed > 0 && !document.hidden) {
    acc += dtMs * speed;
    while (acc >= QUARTER_MS) {
      acc -= QUARTER_MS;
      tickEconomy();
    }
  }

  const dt = dtMs / 1000;
  controls.update();
  city.update(economy.visuals(), economy.params, dt, scene.fog.color);
  zoneLabels.update();
  renderer.render(scene, camera);
});
