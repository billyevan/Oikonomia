// Left drawer: difficulty level switch, policy tabs, sliders, info buttons.
import { GROUPS, LEVELS, visibleParams, formatParam } from '../engine/params.js';
import { ICONS } from './icons.js';
import { t, getLang } from '../i18n/index.js';

export class Panel {
  constructor(root, economy, { onParamChange, onInfo, onToggle, level, onLevelChange }) {
    this.root = root;
    this.economy = economy;
    this.onParamChange = onParamChange;
    this.onInfo = onInfo;
    this.onToggle = onToggle;
    this.level = level ?? 'basic';
    this.onLevelChange = onLevelChange;
    this.activeGroup = 'fiscal';
    this.render();
  }

  visibleGroups() {
    return GROUPS.filter((grp) => visibleParams(this.level, grp.id).length > 0);
  }

  render() {
    const eco = this.economy;
    this.root.innerHTML = '';

    const groups = this.visibleGroups();
    if (!groups.some((grp) => grp.id === this.activeGroup)) this.activeGroup = groups[0].id;

    // — difficulty level switch —
    const lvl = document.createElement('div');
    lvl.className = 'level-seg';
    lvl.innerHTML = `<span class="level-label">${t('ui.levelLabel')}</span>`;
    const lvlRow = document.createElement('div');
    lvlRow.className = 'level-row';
    for (const name of LEVELS) {
      const b = document.createElement('button');
      b.className = 'level-btn' + (name === this.level ? ' active' : '');
      b.textContent = t(`ui.levels.${name}.name`);
      b.title = t(`ui.levels.${name}.desc`);
      b.addEventListener('click', () => {
        if (name === this.level) return;
        this.level = name;
        this.onLevelChange?.(name);
        this.render();
      });
      lvlRow.appendChild(b);
    }
    lvl.appendChild(lvlRow);
    this.root.appendChild(lvl);

    // — group tabs —
    const tabs = document.createElement('div');
    tabs.className = 'panel-tabs';
    for (const grp of groups) {
      const b = document.createElement('button');
      b.className = 'panel-tab' + (grp.id === this.activeGroup ? ' active' : '');
      b.innerHTML = ICONS[grp.icon];
      b.title = t(`groups.${grp.id}.name`);
      b.addEventListener('click', () => { this.activeGroup = grp.id; this.render(); });
      tabs.appendChild(b);
    }
    const hide = document.createElement('button');
    hide.className = 'panel-tab panel-hide';
    hide.innerHTML = ICONS.chevronL;
    hide.title = t('ui.hidePanel');
    hide.addEventListener('click', () => this.onToggle?.());
    tabs.appendChild(hide);
    this.root.appendChild(tabs);

    // — sliders for the active group —
    const body = document.createElement('div');
    body.className = 'panel-body';
    const gid = this.activeGroup;
    body.innerHTML = `
      <div class="group-title">${t(`groups.${gid}.name`)}</div>
      <div class="group-sub"><b>${t(`groups.${gid}.who`)}</b> — ${t(`groups.${gid}.sub`)}</div>
    `;
    for (const def of visibleParams(this.level, gid)) {
      const value = def.virtual ? def.value(eco) : eco.params[def.id];
      body.appendChild(this.paramRow(def, value));
    }
    this.root.appendChild(body);
  }

  paramRow(def, value) {
    const row = document.createElement('div');
    row.className = 'param-row';
    const name = t(`params.${def.id}.name`);
    row.innerHTML = `
      <div class="param-head">
        <span class="param-name">${name}
          <button class="param-info" aria-label="info">i</button>
        </span>
        <span class="param-value">${formatParam(def, value, getLang())}</span>
      </div>
      <div class="slider">
        <div class="slider-track"><div class="slider-fill"></div></div>
        <input type="range" min="${def.min}" max="${def.max}" step="${def.step}" value="${value}">
      </div>
      <div class="param-scale"><span>${formatParam(def, def.min, getLang())}</span><span>${formatParam(def, def.max, getLang())}</span></div>
    `;
    const input = row.querySelector('input');
    const fill = row.querySelector('.slider-fill');
    const valEl = row.querySelector('.param-value');
    const setFill = (v) => {
      fill.style.width = `${((v - def.min) / (def.max - def.min)) * 100}%`;
    };
    setFill(value);
    input.addEventListener('input', () => {
      const v = parseFloat(input.value);
      setFill(v);
      valEl.textContent = formatParam(def, v, getLang());
      valEl.classList.add('flash');
      clearTimeout(this._flashT);
      this._flashT = setTimeout(() => valEl.classList.remove('flash'), 600);
      this.onParamChange(def.id, v);
    });
    row.querySelector('.param-info').addEventListener('click', () => this.onInfo(def.id));
    return row;
  }
}
