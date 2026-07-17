// ————————————————————————————————————————————————————————————————
// Oikonomia economic engine.
//
// A compact quarterly macro model. It is deliberately a *teaching*
// model: every mechanism is a textbook relationship, wired into
// feedback loops so one lever cascades through the whole system.
//
// The relationships implemented (and cited in the UI):
//  • Circular flow of income (households ⇄ firms ⇄ government ⇄ banks ⇄ world)
//  • Aggregate demand  Y = C + I + G + NX          (Keynes 1936)
//  • Consumption: higher MPC for poorer households  (Keynes 1936)
//  • Investment falls with the real interest rate   (IS curve)
//  • Okun's law: growth gap ↔ unemployment          (Okun 1962)
//  • Phillips curve: tight labor market → inflation (Phillips 1958)
//  • Adaptive expectations / stagflation            (Friedman 1968)
//  • Quantity theory: sustained money growth → inflation (Friedman 1963)
//  • Laffer curve: revenue efficiency falls at extreme tax rates
//  • Solow growth: capital, labor, productivity set potential output (Solow 1956)
//  • Human capital: education/health raise productivity (Mankiw-Romer-Weil 1992)
//  • Minimum wage: income floor vs employment trade-off (Card & Krueger 1994)
//  • Mundell–Fleming: interest rates ↔ exchange rate ↔ net exports
//  • Tariffs: higher prices + retaliation           (Smoot–Hawley 1930)
//  • Debt dynamics: deficits accumulate, risk premium at high debt/GDP
//    (r − g dynamics; Reinhart & Rogoff 2010 as a cautionary flag)
//  • Dutch disease: resource booms crowd out industry via the currency
//  • Misery index: inflation + unemployment → wellbeing (A. Okun)
// ————————————————————————————————————————————————————————————————

import { defaultParams } from './params.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
// relax `cur` toward `target`, `speed` per year, dt in years
const relax = (cur, target, speed, dt) => lerp(cur, target, 1 - Math.exp(-speed * dt));

// Class metadata: population shares and income shares at baseline.
export const CLASSES = ['low', 'mid', 'upper', 'mega'];
const POP_SHARE = [0.42, 0.4, 0.15, 0.03];
const INCOME_SHARE = [0.16, 0.36, 0.3, 0.18];
const MPC = [0.95, 0.82, 0.6, 0.3]; // marginal propensity to consume (Keynes)

export function initialState() {
  return {
    t: 0, // years elapsed
    year: 1, quarter: 1,

    // Core aggregates
    gdp: 100,               // real output index
    potential: 100,         // potential output (supply side)
    growth: 2.6,            // annualized real growth %
    potGrowth: 2.6,
    outputGap: 0,           // % of potential

    inflation: 2.8,         // % per year
    expInflation: 2.6,      // adaptive expectations (Friedman 1968)
    unemployment: 5.4,      // %
    naturalU: 4.6,

    wages: 100,             // nominal wage index
    realWageGrowth: 0.8,

    // Demand components (indices around 1.0 at baseline)
    consumption: 1, investment: 1, government: 1, netExports: 0,
    exportsIdx: 1, importsIdx: 1,

    // Government
    revenueGdp: 31, spendingGdp: 32.5,
    budget: -1.5,           // % of GDP (negative = deficit)
    debtGdp: 48,

    // Money & finance
    credit: 1,              // credit availability index
    fx: 100,                // currency strength (higher = stronger)
    assetPrices: 100,

    // Society & structure
    population: 1.0,        // millions
    laborForce: 0.62,
    edu: 58, health: 60,    // 0–100 quality indices
    infraQuality: 62,       // 0–100 (roads decay without spending!)
    pollution: 42,          // 0–100
    energyPrice: 100,
    resourceReserves: 100,  // depletes with extraction

    // Distribution: prosperity score per class (0–100)
    classWealth: [36, 52, 68, 84],
    classU: [8.2, 5.2, 3.0, 1.2], // unemployment by class
    gini: 39,

    confidence: 62,         // business & consumer confidence 0–100
    happiness: 64,          // wellbeing 0–100
    approval: [60, 62, 64, 66],

    regime: 'stable',
    flags: { debtSpiral: false, hyperinflation: false, depression: false },
  };
}

export class Economy {
  constructor() {
    this.params = defaultParams();
    this.state = initialState();
    this.history = [];
    this.events = []; // state-triggered news, drained by the UI
    this._lastEvent = {};
  }

  setParam(id, v) { this.params[id] = v; }

  // ——— one quarter ———
  tick() {
    const p = this.params;
    const s = this.state;
    const dt = 0.25;

    // ============ 1. FISCAL ============
    // Laffer curve: effective revenue share of a statutory rate r∈[0,1]
    const laffer = (r) => r * (1 - 0.42 * r * r);
    const taxes = [p.taxLow, p.taxMid, p.taxUpper, p.taxMega].map((t) => t / 100);
    // Weighted household tax take (income-share weighted)
    const incomeTaxTake = taxes.reduce((acc, t, i) => acc + INCOME_SHARE[i] * laffer(t), 0);
    const corpTake = laffer(p.corpTax / 100);
    // Revenue as % of GDP: households + firms + indirect taxes + tariffs + resource royalties
    const tariffRev = (p.tariffs / 100) * 6 * (s.importsIdx || 1);
    const resourceRev = (p.extraction / 100) * 2.2 * (s.resourceReserves / 100);
    const revenueGdp = 58 * incomeTaxTake + 30 * corpTake + 6.5 + tariffRev + resourceRev;

    // Interest bill grows with debt and with the rates the state itself set,
    // plus a risk premium once markets doubt sustainability (Reinhart–Rogoff flag).
    const riskPremium = Math.max(0, (s.debtGdp - 90) * 0.045);
    const effRate = p.interestRate + riskPremium;
    const interestBill = (s.debtGdp / 100) * effRate * 0.55;
    const programSpend = p.infraSpend + p.eduSpend + p.healthSpend + 12.5; // 12.5 = security, admin, transfers
    const spendingGdp = programSpend + interestBill + p.borrowing;

    const budget = revenueGdp - spendingGdp;

    // ============ 2. MONEY & CREDIT ============
    const realRate = p.interestRate - s.inflation;
    // Credit availability: cheap money + generous money supply → easy credit
    const credit = clamp(
      1 + (4.5 - p.interestRate) * 0.075 + (p.moneyGrowth - 6) * 0.03 - riskPremium * 0.06,
      0.25, 1.9,
    );
    // Excess money growth beyond real growth + target inflation (quantity theory)
    const excessMoney = p.moneyGrowth - (s.potGrowth + 2);

    // ============ 3. SUPPLY SIDE (Solow + human capital) ============
    // Education & health quality converge slowly toward what spending can sustain.
    const eduTarget = clamp(28 + p.eduSpend * 9.5, 5, 98);
    const healthTargetBase = clamp(26 + p.healthSpend * 8.5, 5, 98);
    const healthTarget = clamp(healthTargetBase - Math.max(0, s.pollution - 45) * 0.35, 5, 98);
    s.edu = relax(s.edu, eduTarget, 0.16, dt);       // a school system takes ~a decade
    s.health = relax(s.health, healthTarget, 0.22, dt);

    // Infrastructure: capital decays ~4%/yr and must be rebuilt.
    const infraTarget = clamp(14 + p.infraSpend * 15, 4, 98);
    s.infraQuality = relax(s.infraQuality, infraTarget, 0.18, dt);

    // Energy: renewables cost more to build now, stabilize prices later;
    // extraction lowers domestic energy cost but depletes reserves.
    const transitionCost = Math.max(0, p.renewableShare - 25) * 0.1 * Math.max(0, 1 - s.t / 18);
    const energyTarget = clamp(
      112 - (p.extraction / 100) * 26 - (p.renewableShare / 100) * 14 + transitionCost
      + Math.max(0, 40 - s.resourceReserves) * 0.5,
      55, 190,
    );
    s.energyPrice = relax(s.energyPrice, energyTarget, 0.5, dt);

    s.resourceReserves = clamp(s.resourceReserves - (p.extraction / 100) * 1.1 * dt + 0.12 * dt, 0, 100);
    const pollutionTarget = clamp(
      16 + (1 - p.renewableShare / 100) * 34 + (p.extraction / 100) * 22
      + Math.max(0, s.growth) * 1.6,
      4, 100,
    );
    s.pollution = relax(s.pollution, pollutionTarget, 0.35, dt);

    // Labor force: natural growth + immigration (working-age skewed)
    const popGrowthRate = (p.popGrowth + p.immigration * 0.9) / 100;
    s.population = s.population * (1 + popGrowthRate * dt);
    const laborGrowth = p.popGrowth * 0.55 + p.immigration * 0.85; // % per year

    // Potential growth: labor + productivity (education, health, infrastructure)
    // + resource rents − energy cost drag − pollution health drag (Solow / MRW).
    const productivityGrowth =
      0.5
      + (s.edu - 55) * 0.028
      + (s.health - 55) * 0.02
      + (s.infraQuality - 55) * 0.022
      - Math.max(0, s.energyPrice - 105) * 0.012
      - Math.max(0, s.pollution - 55) * 0.012;
    const resourceBoost = (p.extraction / 100) * 0.5 * (s.resourceReserves / 100);
    const potGrowth = clamp(laborGrowth * 0.45 + productivityGrowth + resourceBoost, -3, 7);
    s.potGrowth = relax(s.potGrowth, potGrowth, 1.2, dt);
    s.potential *= 1 + (s.potGrowth / 100) * dt;

    // ============ 4. DEMAND SIDE  Y = C + I + G + NX ============
    // — Consumption: distribution matters. Disposable income per class,
    //   weighted by MPC. Interest rates reward saving; confidence gates it all.
    const wealthEffect = (s.assetPrices - 100) * 0.0011;
    let C = 0;
    const minWageBoost = clamp((p.minWage - 42) * 0.004, -0.12, 0.2); // raises low-class income if employed
    const dispFactor = [];
    for (let i = 0; i < 4; i++) {
      let inc = INCOME_SHARE[i] * (1 - taxes[i] * 0.92);
      if (i === 0) inc *= 1 + minWageBoost * (1 - s.classU[0] / 25);
      if (i === 1) inc *= 1 + minWageBoost * 0.3;
      // public services are income-in-kind for lower classes
      const services = (p.eduSpend + p.healthSpend - 9.5) * (i === 0 ? 0.012 : i === 1 ? 0.007 : 0);
      dispFactor[i] = inc * (1 + services);
      C += dispFactor[i] * MPC[i];
    }
    const baseC = INCOME_SHARE.reduce((a, sh, i) => a + sh * (1 - [0.10, 0.22, 0.32, 0.38][i] * 0.92) * MPC[i], 0);
    const consumption = clamp(
      (C / baseC)
      * (1 - clamp(realRate, -6, 12) * 0.011)         // saving incentive
      * (0.55 + 0.45 * (s.confidence / 62))            // animal spirits
      * (1 + wealthEffect)
      * (1 - Math.max(0, s.classU[0] + s.classU[1] - 13) * 0.008), // job fear
      0.4, 1.8,
    );

    // — Investment: the IS curve. Real rate, corporate tax, credit, confidence, FDI.
    const fdiInflow = (p.fdiOpen / 100) * clamp(1 - riskPremium * 0.25, 0, 1)
      * (0.6 + 0.4 * (s.confidence / 62)) * clamp(1 - (p.tariffs - 8) * 0.012, 0.5, 1.15);
    const investment = clamp(
      (1 - clamp(realRate - 1.7, -8, 12) * 0.055)
      * (1 - (p.corpTax - 24) * 0.011)
      * (0.5 + 0.5 * credit)
      * (0.5 + 0.5 * (s.confidence / 62))
      * (1 + fdiInflow * 0.35)
      * (1 + (p.infraSpend - 3) * 0.02), // public capital crowds in
      0.2, 2.2,
    );

    // — Government demand
    const government = clamp((programSpend + p.borrowing) / 25.5, 0.3, 1.9);

    // — Trade (Mundell–Fleming flavored)
    // Strong currency & high domestic costs hurt exports. Tariffs invite retaliation.
    const retaliation = Math.max(0, p.tariffs - 10) * 0.018;
    const competitiveness = clamp(
      1 - (s.fx - 100) * 0.006 - Math.max(0, s.energyPrice - 105) * 0.003
      + (s.infraQuality - 60) * 0.0035,
      0.3, 1.7,
    );
    const exportsIdx = clamp(
      (0.35 + (p.exportDrive / 100) * 1.3) * competitiveness * (1 - retaliation)
      * (1 + (p.extraction / 100) * 0.22 * (s.resourceReserves / 100)),
      0.1, 2.4,
    );
    const importsIdx = clamp(
      (0.3 + (p.importOpen / 100) * 1.26) * consumption * (1 - (p.tariffs / 100) * 0.9)
      * (1 + (s.fx - 100) * 0.004),
      0.08, 2.4,
    );
    const netExports = (exportsIdx - importsIdx) * 0.09; // NX contribution

    // Aggregate demand index (weights ≈ advanced economy national accounts)
    const demand = 0.56 * consumption + 0.18 * investment + 0.2 * government + netExports;

    // ============ 5. OUTPUT, UNEMPLOYMENT, INFLATION ============
    // Output moves with demand but is anchored by potential (output gap).
    const demandPull = (demand - 1) * 9;
    const gapDrag = s.outputGap * 0.55; // overheated economies mean-revert
    const growthTarget = clamp(s.potGrowth + demandPull - gapDrag, -12, 14);
    s.growth = relax(s.growth, growthTarget, 2.2, dt);
    s.gdp *= 1 + (s.growth / 100) * dt;
    s.outputGap = clamp(((s.gdp / s.potential) - 1) * 100, -15, 15);

    // Okun's law (coefficient ≈ 0.45), plus structural effects:
    // a minimum wage far above productivity prices out low-skill work
    // (the trade-off Card & Krueger showed is small at modest levels);
    // immigration briefly expands labor supply faster than jobs.
    const minWageExcess = Math.max(0, (p.minWage - 55) / 45); // 0 beyond 55% of median
    const naturalU = clamp(
      4.6 + minWageExcess * 5.5
      + Math.max(0, p.immigration - 1.6) * 0.5
      - (s.edu - 58) * 0.02,
      2.5, 15,
    );
    s.naturalU = relax(s.naturalU, naturalU, 0.8, dt);
    const uTarget = clamp(s.naturalU - s.outputGap * 0.45 - (s.growth - s.potGrowth) * 0.25, 1.5, 30);
    s.unemployment = relax(s.unemployment, uTarget, 1.6, dt);

    // Unemployment lands hardest at the bottom (composition effect)
    const uSpread = [1.62, 1.02, 0.55, 0.22];
    for (let i = 0; i < 4; i++) {
      const extra = i === 0 ? minWageExcess * 4 : 0;
      s.classU[i] = relax(s.classU[i], clamp(s.unemployment * uSpread[i] + extra, 0.4, 40), 1.6, dt);
    }

    // Phillips curve + adaptive expectations + supply shocks.
    const laborTightness = (s.naturalU - s.unemployment) * 0.5;
    const energyShock = (s.energyPrice - 100) * 0.02;
    const tariffShock = Math.max(0, p.tariffs - 8) * 0.05;
    const minWagePass = Math.max(0, p.minWage - 48) * 0.02;
    const fxPass = (100 - s.fx) * 0.016; // weak currency → dear imports
    const moneyPush = Math.max(0, excessMoney) * 0.22 + Math.min(0, excessMoney) * 0.06;
    const ratePull = clamp(realRate - 1.5, -6, 12) * 0.16; // tight policy cools prices (with lag via relax)
    const inflTarget = clamp(
      s.expInflation + laborTightness + energyShock + tariffShock + minWagePass + fxPass + moneyPush - ratePull
      + s.outputGap * 0.14,
      -3, 30,
    );
    s.inflation = relax(s.inflation, inflTarget, 1.4, dt);
    s.expInflation = relax(s.expInflation, s.inflation, 0.55, dt); // expectations follow (Friedman 1968)

    // ============ 6. FINANCE, FX, DEBT ============
    // Interest parity-ish FX: rate differential vs world (3%), inflation differential,
    // trade balance and FDI flows. Resource export booms strengthen it (Dutch disease).
    const fxTarget = clamp(
      100 + (p.interestRate - 3.5) * 2.6 - (s.inflation - 2.2) * 1.9
      + (exportsIdx - importsIdx) * 6 + fdiInflow * 8 - riskPremium * 7
      + (p.extraction / 100) * (s.resourceReserves / 100) * 6,
      55, 150,
    );
    s.fx = relax(s.fx, fxTarget, 0.9, dt);

    // Asset prices: cheap money inflates them (distributional!).
    const assetTarget = clamp(100 + (4.5 - realRate) * 6 + (s.growth - 2.5) * 4 + (credit - 1) * 30, 40, 260);
    s.assetPrices = relax(s.assetPrices, assetTarget, 0.7, dt);

    // Debt dynamics: debt/GDP grows with deficits, shrinks with nominal growth (r − g).
    const nominalGrowth = s.growth + s.inflation;
    s.debtGdp = clamp(s.debtGdp + (-budget) * dt - s.debtGdp * (nominalGrowth / 100) * dt, 0, 300);
    s.revenueGdp = relax(s.revenueGdp, revenueGdp, 2, dt);
    s.spendingGdp = relax(s.spendingGdp, spendingGdp, 2, dt);
    s.budget = relax(s.budget, budget, 2, dt);

    // ============ 7. PEOPLE: wages, wealth, distribution ============
    const wageGrowth = clamp(productivityGrowth * 0.8 + laborTightness * 1.6 + s.inflation * 0.55, -6, 18);
    s.wages *= 1 + (wageGrowth / 100) * dt;
    s.realWageGrowth = relax(s.realWageGrowth, wageGrowth - s.inflation, 1.5, dt);

    // Class prosperity: real disposable income growth + asset returns − joblessness.
    const assetReturn = (s.assetPrices - 100) * 0.02;
    const classFlow = [];
    for (let i = 0; i < 4; i++) {
      const realDisp = (dispFactor[i] / (INCOME_SHARE[i] * (1 - [0.10, 0.22, 0.32, 0.38][i] * 0.92)) - 1) * 10
        + s.realWageGrowth * (i === 0 ? 1.15 : i === 1 ? 1 : 0.75);
      const assets = assetReturn * [0.05, 0.3, 1.1, 2.6][i]; // wealth concentrates asset gains
      const jobs = -(s.classU[i] - [8.2, 5.2, 3.0, 1.2][i]) * 0.5;
      const services = (p.eduSpend + p.healthSpend - 9.5) * (i <= 1 ? 0.22 : 0.06);
      classFlow[i] = realDisp + assets + jobs + services;
      const target = clamp(s.classWealth[i] + classFlow[i], 2, 100);
      s.classWealth[i] = relax(s.classWealth[i], target, 1.1, dt);
    }
    // Gini from relative class prosperity (normalized to plausible 24–62 band)
    const wSum = s.classWealth[0] + s.classWealth[1] + s.classWealth[2] + s.classWealth[3];
    const topShare = (s.classWealth[2] * 0.6 + s.classWealth[3] * 1.6) / wSum;
    s.gini = relax(s.gini, clamp(16 + topShare * 62, 24, 62), 0.8, dt);

    // ============ 8. MOOD ============
    // Misery index (inflation + unemployment) + services + environment + fairness.
    const misery = s.inflation + s.unemployment;
    const happyTarget = clamp(
      86 - misery * 1.9
      + s.realWageGrowth * 2.2
      + (s.edu - 58) * 0.12 + (s.health - 60) * 0.14 + (s.infraQuality - 62) * 0.08
      - Math.max(0, s.pollution - 45) * 0.22
      - (s.gini - 39) * 0.5
      - (s.flags.debtSpiral ? 8 : 0),
      3, 97,
    );
    s.happiness = relax(s.happiness, happyTarget, 1.1, dt);
    for (let i = 0; i < 4; i++) {
      const taxPain = taxes[i] * (i >= 2 ? 24 : 12);
      const t2 = clamp(happyTarget + classFlow[i] * 2.4 - taxPain + (i <= 1 ? (p.eduSpend + p.healthSpend - 9.5) * 1.4 : 0), 3, 97);
      s.approval[i] = relax(s.approval[i], t2, 1.1, dt);
    }

    const confTarget = clamp(
      62 + (s.growth - 2.2) * 3.2 - Math.max(0, s.inflation - 4) * 3.4
      - Math.max(0, s.debtGdp - 95) * 0.35 - Math.max(0, s.unemployment - 7) * 1.6
      + (s.happiness - 60) * 0.24,
      4, 96,
    );
    s.confidence = relax(s.confidence, confTarget, 1.3, dt);

    // ============ 9. bookkeeping ============
    s.consumption = consumption; s.investment = investment; s.government = government;
    s.netExports = netExports; s.exportsIdx = exportsIdx; s.importsIdx = importsIdx;
    s.credit = credit;

    s.flags.debtSpiral = s.debtGdp > 120;
    s.flags.hyperinflation = s.inflation > 15;
    s.flags.depression = s.growth < -4;

    s.regime = this.classifyRegime();

    s.t += dt;
    s.quarter++;
    if (s.quarter > 4) { s.quarter = 1; s.year++; }

    this.detectEvents();
    this.history.push({
      t: s.t, growth: s.growth, inflation: s.inflation, unemployment: s.unemployment,
      debtGdp: s.debtGdp, happiness: s.happiness, gdp: s.gdp,
    });
    if (this.history.length > 400) this.history.shift();
  }

  classifyRegime() {
    const s = this.state;
    if (s.debtGdp > 130) return 'debtCrisis';
    if (s.inflation > 12) return 'hyperinflation';
    if (s.growth < -3) return 'depression';
    if (s.growth < 0.2) return 'recession';
    if (s.inflation > 6.5 && s.growth < 1.2) return 'stagflation';
    if (s.inflation > 6) return 'overheating';
    if (s.growth > 4 && s.inflation < 4.5) return 'boom';
    if (s.growth > 3) return 'expansion';
    return 'stable';
  }

  // State-triggered news events (throttled so they don't spam)
  detectEvents() {
    const s = this.state;
    const fire = (id, type) => {
      const last = this._lastEvent[id] ?? -99;
      if (s.t - last > 5) { this.events.push({ id, type }); this._lastEvent[id] = s.t; }
    };
    if (s.inflation > 8) fire('inflationAnger', 'bad');
    if (s.inflation < 1 && s.growth < 1) fire('deflationRisk', 'warn');
    if (s.unemployment > 10) fire('massUnemployment', 'bad');
    if (s.unemployment < 3.8 && s.inflation > 5) fire('overheatWarn', 'warn');
    if (s.debtGdp > 100) fire('debtWarning', 'warn');
    if (s.debtGdp > 130) fire('debtCrisis', 'bad');
    if (s.infraQuality < 30) fire('roadsCrumble', 'bad');
    if (s.pollution > 70) fire('smogCrisis', 'bad');
    if (s.resourceReserves < 25) fire('resourceDepleted', 'warn');
    if (s.growth > 4.5 && s.inflation < 4) fire('boomTimes', 'good');
    if (s.happiness < 30) fire('unrest', 'bad');
    if (s.exportsIdx > 1.6) fire('exportBoom', 'good');
    if (s.classWealth[0] > 55) fire('povertyFalls', 'good');
    if (s.fx < 72) fire('currencySlide', 'warn');
  }

  drainEvents() { const e = this.events; this.events = []; return e; }

  // ——— Normalized 0..1 drivers for the 3D city ———
  visuals() {
    const s = this.state;
    const n = (v, lo, hi) => clamp((v - lo) / (hi - lo), 0, 1);
    return {
      activity: n(s.gdp / s.potential, 0.86, 1.1) * 0.5 + n(s.growth, -4, 7) * 0.5,
      consumption: n(s.consumption, 0.5, 1.6),
      investment: n(s.investment, 0.3, 1.9),
      exports: n(s.exportsIdx, 0.2, 2.2),
      imports: n(s.importsIdx, 0.2, 2.2),
      tariffFriction: n(this.params.tariffs, 0, 40),
      infra: s.infraQuality / 100,
      pollution: s.pollution / 100,
      renewables: this.params.renewableShare / 100,
      extraction: this.params.extraction / 100,
      reserves: s.resourceReserves / 100,
      edu: s.edu / 100,
      health: s.health / 100,
      population: n(s.population, 0.7, 1.8),
      employmentRate: 1 - s.unemployment / 25,
      classWealth: s.classWealth.map((w) => w / 100),
      classU: s.classU.map((u) => n(u, 2, 18)),
      districtU: {
        suburbLow: n(s.classU[0], 2, 18),
        suburbMid: n(s.classU[1], 2, 18),
        suburbUpper: n(s.classU[2], 2, 18),
        suburbMega: n(s.classU[3], 2, 18),
        industry: n(s.unemployment, 2, 16),
        cbd: n(s.unemployment * 0.7, 2, 16),
        retail: n(s.unemployment * 0.9, 2, 16),
      },
      confidence: s.confidence / 100,
      govSpend: n(this.params.infraSpend + this.params.eduSpend + this.params.healthSpend, 3, 26),
      happiness: s.happiness / 100,
    };
  }
}
