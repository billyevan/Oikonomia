// Inline SVG icons (stroke-based, 24×24 viewBox)
const svg = (inner) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;

export const ICONS = {
  bank: svg('<path d="M3 9l9-6 9 6"/><path d="M4 9v10M20 9v10M8 12v5M12 12v5M16 12v5"/><path d="M2 21h20"/>'),
  coin: svg('<circle cx="12" cy="12" r="8"/><path d="M12 7v10M9.5 9.5c0-1 1-1.7 2.5-1.7s2.5.7 2.5 1.7-1 1.5-2.5 1.8-2.5.8-2.5 1.8 1 1.7 2.5 1.7 2.5-.7 2.5-1.7"/>'),
  people: svg('<circle cx="9" cy="8" r="3"/><path d="M3.5 20c0-3 2.4-5 5.5-5s5.5 2 5.5 5"/><circle cx="17" cy="9" r="2.4"/><path d="M16 15.2c2.8.2 4.7 2 4.7 4.6"/>'),
  bolt: svg('<path d="M13 2L5 13h5.5L10 22l8-11h-5.5L13 2z"/>'),
  globe: svg('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.7 2.6 4 5.7 4 9s-1.3 6.4-4 9c-2.7-2.6-4-5.7-4-9s1.3-6.4 4-9z"/>'),
  layers: svg('<path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 13l9 5 9-5"/>'),
  home: svg('<path d="M4 11l8-7 8 7"/><path d="M6 10v10h12V10"/>'),
  camera: svg('<circle cx="12" cy="12" r="3.2"/><path d="M2 12c2.7-4.7 6-7 10-7s7.3 2.3 10 7c-2.7 4.7-6 7-10 7s-7.3-2.3-10-7z"/>'),
  pause: svg('<path d="M9 5v14M15 5v14"/>'),
  play: svg('<path d="M7 5l12 7-12 7V5z"/>'),
  fast: svg('<path d="M4 5l8 7-8 7V5zM13 5l8 7-8 7V5z"/>'),
  restart: svg('<path d="M3 12a9 9 0 1 0 3-6.7"/><path d="M3 4v5h5"/>'),
  wind: svg('<path d="M4 9h9a2.5 2.5 0 1 0-2.4-3.2M3 14h13a2.8 2.8 0 1 1-2.6 3.6"/>'),
  drop: svg('<path d="M12 3s6 6.3 6 10.5a6 6 0 0 1-12 0C6 9.3 12 3 12 3z"/>'),
  diamond: '<svg viewBox="0 0 24 24" fill="#1b241c"><rect x="7" y="7" width="10" height="10" rx="2.5" transform="rotate(45 12 12)"/></svg>',
  scroll: svg('<rect x="8" y="3" width="8" height="14" rx="4"/><path d="M12 7v3"/>'),
  chevronL: svg('<path d="M14 6l-6 6 6 6"/>'),
  sliders: svg('<path d="M4 8h10M18 8h2M4 16h4M12 16h8"/><circle cx="16" cy="8" r="2.2"/><circle cx="9.5" cy="16" r="2.2"/>'),
};
