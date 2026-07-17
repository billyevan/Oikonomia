// Parameter definitions: the levers the player can pull.
// All descriptive text lives in src/i18n/{en,id}.js keyed by these ids.

export const GROUPS = [
  { id: 'fiscal',    icon: 'bank' },
  { id: 'monetary',  icon: 'coin' },
  { id: 'labor',     icon: 'people' },
  { id: 'resources', icon: 'bolt' },
  { id: 'trade',     icon: 'globe' },
];

// Difficulty levels gate how many levers are exposed.
// tier = the lowest level at which a lever appears (1 basic, 2 intermediate, 3 advanced).
export const LEVELS = ['basic', 'intermediate', 'advanced'];
export const LEVEL_RANK = { basic: 1, intermediate: 2, advanced: 3 };

const clampV = (v, a, b) => Math.min(b, Math.max(a, v));

// fmt: pct = "x%", pp = percent of GDP, idx = plain index, rate = "x%/yr"
export const PARAMS = [
  // ————— Fiscal policy (the government) —————
  { id: 'taxLow',    group: 'fiscal', ord: 1, tier: 3, min: 0,  max: 60, step: 1,   def: 10, fmt: 'pct', classTax: 0 },
  { id: 'taxMid',    group: 'fiscal', ord: 2, tier: 3, min: 0,  max: 60, step: 1,   def: 22, fmt: 'pct', classTax: 1 },
  { id: 'taxUpper',  group: 'fiscal', ord: 3, tier: 3, min: 0,  max: 60, step: 1,   def: 32, fmt: 'pct', classTax: 2 },
  { id: 'taxMega',   group: 'fiscal', ord: 4, tier: 3, min: 0,  max: 70, step: 1,   def: 38, fmt: 'pct', classTax: 3 },
  { id: 'corpTax',   group: 'fiscal', ord: 5, tier: 1, min: 0,  max: 50, step: 1,   def: 24, fmt: 'pct' },
  { id: 'infraSpend',  group: 'fiscal', ord: 7, tier: 2, min: 0, max: 10, step: 0.5, def: 3,   fmt: 'pp' },
  { id: 'eduSpend',    group: 'fiscal', ord: 8, tier: 2, min: 0, max: 10, step: 0.5, def: 4.5, fmt: 'pp' },
  { id: 'healthSpend', group: 'fiscal', ord: 9, tier: 2, min: 0, max: 12, step: 0.5, def: 5,   fmt: 'pp' },

  // ————— Monetary policy (the central bank) —————
  { id: 'interestRate', group: 'monetary', ord: 1, tier: 1, min: 0, max: 15, step: 0.25, def: 4.5, fmt: 'pct' },
  { id: 'moneyGrowth',  group: 'monetary', ord: 2, tier: 2, min: 0, max: 20, step: 0.5,  def: 6,   fmt: 'rate' },

  // ————— Labor & demographics (the people) —————
  { id: 'minWage',     group: 'labor', ord: 1, tier: 1, min: 0,  max: 100, step: 1,    def: 42, fmt: 'pctMedian' },
  { id: 'popGrowth',   group: 'labor', ord: 2, tier: 3, min: -1, max: 3,   step: 0.1,  def: 1.0, fmt: 'rate' },
  { id: 'immigration', group: 'labor', ord: 3, tier: 2, min: 0,  max: 5,   step: 0.1,  def: 1.0, fmt: 'rate' },

  // ————— Resources & production (the physical world) —————
  { id: 'renewableShare', group: 'resources', ord: 1, tier: 2, min: 0, max: 100, step: 1, def: 30, fmt: 'pct' },
  { id: 'extraction',     group: 'resources', ord: 2, tier: 3, min: 0, max: 100, step: 1, def: 40, fmt: 'idx' },

  // ————— Trade & global dynamics (the borders) —————
  { id: 'importOpen',  group: 'trade', ord: 1, tier: 2, min: 0, max: 100, step: 1,   def: 55, fmt: 'idx' },
  { id: 'exportDrive', group: 'trade', ord: 2, tier: 2, min: 0, max: 100, step: 1,   def: 50, fmt: 'idx' },
  { id: 'tariffs',     group: 'trade', ord: 3, tier: 1, min: 0, max: 40,  step: 1,   def: 8,  fmt: 'pct' },
  { id: 'fdiOpen',     group: 'trade', ord: 4, tier: 3, min: 0, max: 100, step: 1,   def: 55, fmt: 'idx' },
  { id: 'borrowing',   group: 'trade', ord: 5, tier: 3, min: 0, max: 10,  step: 0.5, def: 2.5, fmt: 'pp' },
];

// Aggregate levers shown at lower levels in place of their fine-grained parts.
// They read from and write through to the real engine parameters, so the
// model itself never changes — only how many handles the player holds.
export const VIRTUALS = [
  {
    id: 'taxAll', group: 'fiscal', ord: 0, tierMin: 1, tierMax: 2, virtual: true,
    min: 0, max: 60, step: 1, def: 22, fmt: 'pct',
    value: (eco) => eco.params.taxMid,
    // one progressive schedule: the poor pay less, the top pays more
    apply: (eco, v) => {
      eco.params.taxLow = clampV(v - 10, 0, 60);
      eco.params.taxMid = v;
      eco.params.taxUpper = clampV(v + 10, 0, 60);
      eco.params.taxMega = clampV(v + 16, 0, 70);
    },
  },
  {
    id: 'govSpend', group: 'fiscal', ord: 6, tierMin: 1, tierMax: 1, virtual: true,
    min: 2, max: 26, step: 0.5, def: 12.5, fmt: 'pp',
    value: (eco) => eco.params.infraSpend + eco.params.eduSpend + eco.params.healthSpend,
    // scale the three programs proportionally from their default mix
    apply: (eco, v) => {
      const s = v / 12.5;
      eco.params.infraSpend = clampV(3 * s, 0, 10);
      eco.params.eduSpend = clampV(4.5 * s, 0, 10);
      eco.params.healthSpend = clampV(5 * s, 0, 12);
    },
  },
];

export const PARAM_BY_ID = Object.fromEntries(PARAMS.map((p) => [p.id, p]));
export const VIRTUAL_BY_ID = Object.fromEntries(VIRTUALS.map((p) => [p.id, p]));

// Levers visible for a group at a given level, in display order.
export function visibleParams(levelName, group) {
  const rank = LEVEL_RANK[levelName] ?? 3;
  return [
    ...VIRTUALS.filter((v) => v.group === group && rank >= v.tierMin && rank <= v.tierMax),
    ...PARAMS.filter((p) => p.group === group && p.tier <= rank),
  ].sort((a, b) => (a.ord ?? 99) - (b.ord ?? 99));
}

export function defaultParams() {
  const o = {};
  for (const p of PARAMS) o[p.id] = p.def;
  return o;
}

export function formatParam(def, v, lang = 'en') {
  const n = (x, d = 0) => x.toLocaleString(lang === 'id' ? 'id-ID' : 'en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
  switch (def.fmt) {
    case 'pct': return `${n(v, def.step < 1 ? 2 : 0)}%`;
    case 'pp': return `${n(v, 1)}% ${lang === 'id' ? 'PDB' : 'GDP'}`;
    case 'rate': return `${n(v, 1)}%/${lang === 'id' ? 'thn' : 'yr'}`;
    case 'pctMedian': return `${n(v, 0)}%`;
    default: return n(v, 0);
  }
}
