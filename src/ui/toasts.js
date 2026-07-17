// Event toasts: state-triggered economy news.
import gsap from 'gsap';
import { dict } from '../i18n/index.js';

const ICON = { good: '✓', warn: '!', bad: '✕', info: 'i' };

export function pushToast(root, eventId, type = 'info') {
  const text = dict().news[eventId] ?? eventId;
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.innerHTML = `<span class="t-ico">${ICON[type] ?? 'i'}</span><span>${text}</span>`;
  root.appendChild(el);
  while (root.children.length > 3) root.firstElementChild.remove();
  gsap.fromTo(el, { opacity: 0, y: -14, scale: 0.96 }, { opacity: 1, y: 0, scale: 1, duration: 0.45, ease: 'power3.out' });
  setTimeout(() => {
    gsap.to(el, { opacity: 0, y: -10, duration: 0.5, onComplete: () => el.remove() });
  }, 7000);
}
