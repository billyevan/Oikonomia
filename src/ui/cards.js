// Info surfaces: zone card, indicator card, parameter modal, about modal.
import gsap from 'gsap';
import { t, dict, getLang, SOURCES } from '../i18n/index.js';
import { PARAM_BY_ID, VIRTUAL_BY_ID, formatParam } from '../engine/params.js';
import { CLASSES } from '../engine/model.js';

const fmt = (v, d = 1) => v.toLocaleString(getLang() === 'id' ? 'id-ID' : 'en-US', { minimumFractionDigits: d, maximumFractionDigits: d });

function popIn(el) {
  gsap.fromTo(el, { opacity: 0, y: 14, scale: 0.97 }, { opacity: 1, y: 0, scale: 1, duration: 0.45, ease: 'power3.out' });
}

// ————— zone card (bottom-left floating) —————
export function showZoneCard(root, zoneId, economy, { onParamJump, onClose }) {
  const s = economy.state;
  const zone = dict().zones[zoneId] ?? {};
  const stats = zoneStats(zoneId, economy);
  root.innerHTML = `
    <div class="card zone-card-pos">
      <button class="card-close">✕</button>
      <div class="card-kicker"><span class="sq"></span>${t('ui.zoneKicker')}</div>
      <div class="card-title">${zone.name ?? zoneId}</div>
      <p class="card-body-text">${zone.desc ?? ''}</p>
      <div style="margin-top:12px">${stats.map((st) => `
        <div class="stat-line"><span class="sk">${st.k}</span><span class="sv">${st.v}</span></div>`).join('')}
      </div>
      <div class="card-kicker" style="margin-top:14px"><span class="sq"></span>${t('ui.affectedBy')}</div>
      <div class="chips">${(zone.params ?? []).map((pid) => `
        <button class="chip-mini" data-pid="${pid}">${t(`params.${pid}.name`)}</button>`).join('')}
      </div>
    </div>`;
  root.querySelector('.card-close').addEventListener('click', () => { root.innerHTML = ''; onClose?.(); });
  root.querySelectorAll('.chip-mini').forEach((b) => b.addEventListener('click', () => onParamJump(b.dataset.pid)));
  popIn(root.querySelector('.card'));
}

function zoneStats(zoneId, economy) {
  const s = economy.state;
  const st = dict().ui.stats;
  const classNames = dict().ui.classes;
  const pct = (v, d = 1) => `${fmt(v, d)}%`;
  switch (zoneId) {
    case 'government': return [
      [st.budget, `${s.budget > 0 ? '+' : ''}${pct(s.budget)} ${getLang() === 'id' ? 'PDB' : 'GDP'}`],
      [st.debt, pct(s.debtGdp, 0)],
      [st.infra, fmt(s.infraQuality, 0) + '/100'],
    ].map(([k, v]) => ({ k, v }));
    case 'centralBank': return [
      [t('params.interestRate.name'), pct(economy.params.interestRate, 2)],
      [st.inflation, pct(s.inflation)],
      [st.assets, fmt(s.assetPrices, 0)],
      [st.fx, fmt(s.fx, 0)],
    ].map(([k, v]) => ({ k, v }));
    case 'cbd': return [
      [st.confidence, fmt(s.confidence, 0) + '/100'],
      [st.growth, pct(s.growth)],
    ].map(([k, v]) => ({ k, v }));
    case 'retail': return [
      [st.inflation, pct(s.inflation)],
      [st.wagesReal, pct(s.realWageGrowth)],
    ].map(([k, v]) => ({ k, v }));
    case 'suburbs': return CLASSES.map((c, i) => ({
      k: classNames[i],
      v: `${st.classU}: ${pct(s.classU[i])} · ${st.classWealth}: ${fmt(s.classWealth[i], 0)}`,
    })).concat([{ k: st.gini, v: fmt(s.gini, 0) }]);
    case 'industry': return [
      [st.unemployment, pct(s.unemployment)],
      [st.exports, fmt(s.exportsIdx * 100, 0)],
      [st.energy, fmt(s.energyPrice, 0)],
    ].map(([k, v]) => ({ k, v }));
    case 'port': return [
      [st.exports, fmt(s.exportsIdx * 100, 0)],
      [st.imports, fmt(s.importsIdx * 100, 0)],
      [st.fx, fmt(s.fx, 0)],
    ].map(([k, v]) => ({ k, v }));
    case 'power': return [
      [st.energy, fmt(s.energyPrice, 0)],
      [st.pollution, fmt(s.pollution, 0) + '/100'],
    ].map(([k, v]) => ({ k, v }));
    case 'resources': return [
      [st.reserves, fmt(s.resourceReserves, 0) + '/100'],
      [st.fx, fmt(s.fx, 0)],
    ].map(([k, v]) => ({ k, v }));
    case 'education': return [
      [st.edu, fmt(s.edu, 0) + '/100'],
    ].map(([k, v]) => ({ k, v }));
    case 'health': return [
      [st.health, fmt(s.health, 0) + '/100'],
      [st.pollution, fmt(s.pollution, 0) + '/100'],
    ].map(([k, v]) => ({ k, v }));
    default: return [];
  }
}

// ————— indicator card —————
export function showIndicatorCard(root, indId, economy, { onClose }) {
  const ind = dict().indicators[indId];
  const s = economy.state;
  const extras = {
    growth: [[dict().ui.stats.growth, `${fmt(s.growth)}%`], ['Potential', `${fmt(s.potGrowth)}%`]],
    inflation: [[dict().ui.stats.inflation, `${fmt(s.inflation)}%`], ['Target', '2%']],
    unemployment: dict().ui.classes.map((c, i) => [c, `${fmt(s.classU[i])}%`]),
    budget: [[dict().ui.stats.budget, `${s.budget > 0 ? '+' : ''}${fmt(s.budget)}%`]],
    debt: [[dict().ui.stats.debt, `${fmt(s.debtGdp, 0)}%`]],
    happiness: dict().ui.classes.map((c, i) => [c, `${fmt(s.approval[i], 0)}/100`]),
    population: [[dict().ui.stats.population, `${fmt(s.population, 2)}M`]],
  }[indId] ?? [];
  root.innerHTML = `
    <div class="card" style="left:50%; bottom:118px; transform:translateX(-50%); width:360px;">
      <button class="card-close">✕</button>
      <div class="card-kicker"><span class="sq"></span>${t('ui.indicatorKicker')}</div>
      <div class="card-title">${ind.name}</div>
      <p class="card-body-text">${ind.desc}</p>
      <div style="margin-top:10px">${extras.map(([k, v]) => `
        <div class="stat-line"><span class="sk">${k}</span><span class="sv">${v}</span></div>`).join('')}</div>
      <div class="cite">📖 ${ind.cite}</div>
    </div>`;
  root.querySelector('.card-close').addEventListener('click', () => { root.innerHTML = ''; onClose?.(); });
  popIn(root.querySelector('.card'));
}

// ————— parameter info modal —————
export function showParamModal(root, paramId, economy) {
  const def = PARAM_BY_ID[paramId] ?? VIRTUAL_BY_ID[paramId];
  const p = dict().params[paramId];
  const curValue = def.virtual ? def.value(economy) : economy.params[paramId];
  const arrows = { pos: '▲', neg: '▼', mix: '◆' };
  root.innerHTML = `
    <div class="modal-card">
      <button class="card-close">✕</button>
      <div class="card-kicker"><span class="sq"></span>${t('ui.paramKicker')} · ${t(`groups.${def.group}.name`)}</div>
      <h3>${p.name}</h3>
      <div class="sub">${t(`groups.${def.group}.who`)} · ${formatParam(def, curValue, getLang())}</div>
      <p>${p.desc}</p>
      <div class="effect-list">
        ${p.effects.map((e) => `<div class="effect-item ${e.k}"><span class="arr">${arrows[e.k]}</span><span>${e.t}</span></div>`).join('')}
      </div>
      <div class="cite">📖 ${p.cite}</div>
    </div>`;
  root.classList.add('open');
  const close = () => root.classList.remove('open');
  root.querySelector('.card-close').addEventListener('click', close);
  root.addEventListener('click', (e) => { if (e.target === root) close(); }, { once: true });
  popIn(root.querySelector('.modal-card'));
}

// ————— about modal —————
export function showAboutModal(root) {
  const a = dict().about;
  root.innerHTML = `
    <div class="modal-card">
      <button class="card-close">✕</button>
      <h3>${a.title}</h3>
      <div class="sub">${a.sub}</div>
      <p>${a.body1}</p>
      <p>${a.body2}</p>
      <div class="cite">⚠️ ${a.disclaimer}</div>
      <h3 style="font-size:17px; margin-top:22px">${a.engineTitle}</h3>
      <div class="sources-list">${a.engine.map((e) => `<div class="source-item">${e}</div>`).join('')}</div>
      <h3 style="font-size:17px; margin-top:22px">${a.sourcesTitle}</h3>
      <div class="sources-list">${SOURCES.map((sx) => `<div class="source-item">${sx}</div>`).join('')}</div>
    </div>`;
  root.classList.add('open');
  const close = () => root.classList.remove('open');
  root.querySelector('.card-close').addEventListener('click', close);
  root.addEventListener('click', (e) => { if (e.target === root) close(); }, { once: true });
  popIn(root.querySelector('.modal-card'));
}
