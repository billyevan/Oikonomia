// The cascade story card: shows the causal chain when a lever moves.
import gsap from 'gsap';
import { t, dict } from '../i18n/index.js';

let hideTimer = null;
let lastKey = null;

export function showCascade(root, paramId, direction) {
  const key = `${paramId}.${direction}`;
  const steps = dict().cascades[key];
  if (!steps) return;
  const dirWord = direction === 'up' ? t('ui.raised') : t('ui.lowered');
  const title = t('ui.youChanged')
    .replace('{dir}', dirWord)
    .replace('{name}', `<b>${t(`params.${paramId}.name`).toLowerCase()}</b>`);

  const rerun = key === lastKey;
  lastKey = key;

  root.innerHTML = `
    <div class="cascade">
      <div class="cascade-head">
        <span class="cascade-title">${t('ui.cascadeTitle')}</span>
        <button class="cascade-close">✕</button>
      </div>
      <p style="font-size:13px; font-weight:650; margin-bottom:8px">${title}</p>
      ${steps.map((sStep, i) => `
        <div class="cascade-step ${sStep.catch ? 'catch' : ''}">
          <span class="n">${sStep.catch ? '!' : i + 1}</span>
          <p>${sStep.t}</p>
        </div>`).join('')}
    </div>`;

  root.querySelector('.cascade-close').addEventListener('click', () => {
    gsap.to(root.firstElementChild, { opacity: 0, y: 8, duration: 0.25, onComplete: () => { root.innerHTML = ''; } });
    clearTimeout(hideTimer);
    lastKey = null;
  });

  gsap.fromTo(root.firstElementChild, { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: 0.4, ease: 'power3.out' });
  gsap.to(root.querySelectorAll('.cascade-step'), {
    opacity: 1, duration: 0.45, stagger: rerun ? 0.05 : 0.55, delay: rerun ? 0 : 0.3, ease: 'power2.out',
  });

  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => {
    if (!root.firstElementChild) return;
    gsap.to(root.firstElementChild, { opacity: 0, y: 8, duration: 0.5, onComplete: () => { root.innerHTML = ''; lastKey = null; } });
  }, 14000);
}
