// Intro overlay: title, circular-flow diagram, level & language choice.
import { t, getLang, setLang } from '../i18n/index.js';
import { LEVELS } from '../engine/params.js';

export function renderIntro(root, onStart, levelCtl) {
  const f = (k) => t(`intro.flow.${k}`);
  const curLevel = levelCtl?.get() ?? 'basic';
  root.innerHTML = `
    <div class="intro-inner">
      <div class="intro-kicker"><span class="sq"></span>${t('intro.kicker')}</div>
      <h1 class="intro-title">${t('intro.title')}</h1>
      <p class="intro-sub">${t('intro.sub')}</p>
      <div class="flow-diagram">
        <div style="font-size:12px; font-weight:800; text-transform:uppercase; letter-spacing:.08em; color:var(--ink-faint); margin-bottom:10px">${t('intro.flowTitle')}</div>
        ${flowSVG(f)}
        <p style="font-size:12.5px; line-height:1.55; color:var(--ink-soft); text-align:left; margin-top:12px; font-weight:550">${t('intro.flowNote')}</p>
      </div>
      <div class="intro-levels">
        <div class="intro-levels-label">${t('ui.levelLabel')}</div>
        <div class="lang-switch intro-level-switch">
          ${LEVELS.map((name) => `<button data-level="${name}" class="${name === curLevel ? 'active' : ''}">${t(`ui.levels.${name}.name`)}</button>`).join('')}
        </div>
        <p class="intro-level-desc">${t(`ui.levels.${curLevel}.desc`)}</p>
      </div>
      <div class="intro-actions">
        <div class="lang-switch">
          <button data-lang="en" class="${getLang() === 'en' ? 'active' : ''}">English</button>
          <button data-lang="id" class="${getLang() === 'id' ? 'active' : ''}">Bahasa Indonesia</button>
        </div>
        <button class="btn-primary" id="btn-start">${t('intro.start')}<span class="go">→</span></button>
      </div>
    </div>`;

  root.querySelectorAll('.lang-switch button[data-lang]').forEach((b) => {
    b.addEventListener('click', () => { setLang(b.dataset.lang); renderIntro(root, onStart, levelCtl); });
  });
  root.querySelectorAll('button[data-level]').forEach((b) => {
    b.addEventListener('click', () => { levelCtl?.set(b.dataset.level); renderIntro(root, onStart, levelCtl); });
  });
  root.querySelector('#btn-start').addEventListener('click', onStart);
}

function flowSVG(f) {
  // five nodes: households (left), firms (right), government (center),
  // banks (bottom), world (top). Curved labeled arrows.
  const node = (x, y, w, label, color) => `
    <rect x="${x - w / 2}" y="${y - 17}" width="${w}" height="34" rx="17" fill="${color}"/>
    <text x="${x}" y="${y + 4.5}" text-anchor="middle" font-size="12.5" font-weight="750" fill="#fff">${label}</text>`;
  const arrow = (d, id2) => `<path d="${d}" fill="none" stroke="#9aa08e" stroke-width="1.6" marker-end="url(#arr)" stroke-dasharray="3 3"><animate attributeName="stroke-dashoffset" from="12" to="0" dur="1.2s" repeatCount="indefinite"/></path>`;
  const lbl = (x, y, txt) => `<text x="${x}" y="${y}" text-anchor="middle" font-size="10" font-weight="650" fill="#58604f">${txt}</text>`;
  return `
  <svg viewBox="0 0 560 300" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <marker id="arr" markerWidth="7" markerHeight="7" refX="5.5" refY="3.5" orient="auto">
        <path d="M0,0 L7,3.5 L0,7 z" fill="#9aa08e"/>
      </marker>
    </defs>
    ${arrow('M 150 128 C 220 96, 340 96, 410 128')}
    ${lbl(280, 100, f('wages') + ' ⟵ · ⟶ ' + f('spending'))}
    ${arrow('M 410 162 C 340 194, 220 194, 150 162')}
    ${lbl(280, 205, f('taxes') + ' ⟶ · ⟵ ' + f('services'))}
    ${arrow('M 118 162 C 120 226, 190 258, 252 262')}
    ${lbl(150, 246, f('savings'))}
    ${arrow('M 310 262 C 372 258, 440 226, 442 168')}
    ${lbl(416, 246, f('credit'))}
    ${arrow('M 442 122 C 440 70, 372 42, 312 38')}
    ${lbl(420, 56, f('exports'))}
    ${arrow('M 250 38 C 190 42, 122 70, 119 120')}
    ${lbl(146, 56, f('imports'))}
    ${node(280, 145, 132, f('government'), '#1b241c')}
    ${node(112, 145, 128, f('households'), '#35b34a')}
    ${node(448, 145, 100, f('firms'), '#c65a3f')}
    ${node(281, 262, 96, f('banks'), '#f2b32a')}
    ${node(281, 38, 128, f('world'), '#47cfe8')}
  </svg>`;
}
