import en from './en.js';
import id from './id.js';

const DICTS = { en, id };

let current = localStorage.getItem('oik-lang') || 'en';
const listeners = new Set();

export function getLang() { return current; }

export function setLang(lang) {
  if (!DICTS[lang] || lang === current) return;
  current = lang;
  localStorage.setItem('oik-lang', lang);
  document.documentElement.lang = lang;
  for (const fn of listeners) fn(lang);
}

export function onLangChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }

// t('groups.fiscal.name') — dot-path lookup with EN fallback
export function t(path) {
  const get = (dict) => path.split('.').reduce((o, k) => (o == null ? o : o[k]), dict);
  const v = get(DICTS[current]) ?? get(DICTS.en);
  return v ?? path;
}

export function dict() { return DICTS[current]; }

// Sources shown in the About modal (identical across languages).
export const SOURCES = [
  'J. M. Keynes (1936). The General Theory of Employment, Interest and Money.',
  'A. W. Phillips (1958). “The Relation Between Unemployment and the Rate of Change of Money Wage Rates in the UK.” Economica.',
  'A. Okun (1962). “Potential GNP: Its Measurement and Significance.”',
  'M. Friedman (1968). “The Role of Monetary Policy.” American Economic Review.',
  'M. Friedman & A. Schwartz (1963). A Monetary History of the United States.',
  'R. Solow (1956). “A Contribution to the Theory of Economic Growth.” QJE.',
  'N. G. Mankiw, D. Romer & D. Weil (1992). “A Contribution to the Empirics of Economic Growth.” QJE.',
  'D. Card & A. Krueger (1994). “Minimum Wages and Employment.” American Economic Review.',
  'D. Card (1990). “The Impact of the Mariel Boatlift on the Miami Labor Market.” ILR Review.',
  'R. Mundell (1963) & J. M. Fleming (1962). Capital mobility and exchange-rate dynamics.',
  'D. Aschauer (1989). “Is Public Expenditure Productive?” Journal of Monetary Economics.',
  'M. Grossman (1972). “On the Concept of Health Capital.” Journal of Political Economy.',
  'C. Reinhart & K. Rogoff (2010). “Growth in a Time of Debt.” AER — including the Herndon–Ash–Pollin critique.',
  'O. Blanchard (2019). “Public Debt and Low Interest Rates.” AER.',
  'J. Sachs & A. Warner (1995). “Natural Resource Abundance and Economic Growth.” NBER.',
  'A. C. Pigou (1920). The Economics of Welfare.',
  'D. Ricardo (1817). On the Principles of Political Economy and Taxation.',
  'T. Piketty (2014). Capital in the Twenty-First Century.',
  'M. Amiti, S. Redding & D. Weinstein (2019). “The Impact of the 2018 Tariffs on Prices and Welfare.” JEP.',
  'E. Borensztein, J. De Gregorio & J-W. Lee (1998). “How Does FDI Affect Economic Growth?” JIE.',
  'World Bank (1993). The East Asian Miracle.',
  'N. G. Mankiw. Macroeconomics (textbook — the model\'s overall skeleton).',
];
