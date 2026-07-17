# Oikonomia — Run the economy. Watch it live.

**Oikonomia** (οἰκονομία, *"management of the household"*) is an interactive 3D macroeconomics
simulator that runs in the browser. Instead of charts, a living miniature city tells the story:
pull twenty policy levers and watch factories rise, roads crumble to dirt, cargo ships queue at
the port, and suburbs prosper or decay — in English and Bahasa Indonesia.

![Oikonomia](https://img.shields.io/badge/stack-Three.js%20%2B%20GSAP%20%2B%20Vite-1b241c)

## Three detail levels

Choose how many levers you hold (switchable any time from the policy panel, remembered across visits):

- **Basic (6)** — the fundamentals: one progressive income tax, corporate tax, one government-spending dial, the interest rate, minimum wage, tariffs.
- **Intermediate (13)** — spending splits into infrastructure / education / health; adds money supply, immigration, the energy mix, and import/export policy.
- **Advanced (20)** — everything: income tax per class (lower / middle / upper / mega rich), demographics, resource extraction, FDI and debt-financed stimulus.

The engine underneath is identical at every level — Basic's aggregate levers simply write through to the fine-grained parameters (income tax as one progressive schedule; spending scaled proportionally across programs).

## The five policy groups (and their city zones)

| Group | Who | Levers | Where you see it |
|---|---|---|---|
| **Fiscal policy** | The Government (Civic Center, city core) | Income tax per class (lower / middle / upper / mega rich), corporate tax, infrastructure, education & healthcare spending | Budget, roads, schools, hospital, cranes |
| **Monetary policy** | The Central Bank (next door to government) | Interest rate, money supply growth | Business district towers, asset prices, the pulsing beacon |
| **Labor & demographics** | The People (four-class suburbs) | Minimum wage, population growth, immigration | Suburb building tiers, pedestrians, class heatmaps |
| **Resources & production** | The Physical World (energy district, mine, farms) | Renewable energy share, resource extraction | Coal smoke vs. wind turbines & solar, the pit, smog over the city |
| **Trade & global dynamics** | The Borders (port + border gates) | Import openness, export promotion, tariffs, FDI, government borrowing | Ships stacking at the port, container yards, trucks queuing at the border |

## The engine

A quarterly-tick teaching model. Every mechanism is a textbook relationship wired into
feedback loops, so one action cascades: primary effect → secondary effect → **the catch**
(the negative feedback loop). Moving any slider shows its causal chain as a story card.

- Circular flow of income: households ⇄ firms ⇄ government ⇄ banks ⇄ world
- Aggregate demand `Y = C + I + G + NX` (Keynes 1936), class-level consumption with falling MPC
- Investment vs. the real interest rate (IS curve), crowding-in from public capital
- Okun's law (Okun 1962) and a Phillips curve with adaptive expectations (Phillips 1958; Friedman 1968)
- Quantity theory `MV = PY` (Friedman & Schwartz 1963), Laffer-curve revenue efficiency
- Solow growth with human capital (Solow 1956; Mankiw–Romer–Weil 1992; Grossman 1972)
- Minimum-wage trade-off (Card & Krueger 1994), immigration absorption (Card 1990)
- Mundell–Fleming exchange-rate channel, tariff retaliation (Smoot–Hawley 1930)
- Debt dynamics `r − g` with risk premium past ~90–120% of GDP (Blanchard 2019; Reinhart & Rogoff 2010)
- Dutch disease / resource curse (Sachs & Warner 1995), pollution as a Pigouvian externality

Full citations are in the in-app **About & sources** panel.

**Deliberately out of scope:** politics, war, famine, climate change — forces that shape real
economies but cannot be honestly represented in this model.

## The city is the chart

- **Unemployment / wealth / pollution heatmaps** — green = healthy, red = struggling, per district
- **Roads physically degrade to dirt** when infrastructure spending stays too low
- **Ships queue outside the harbor** when exports boom; container mountains grow with imports
- **Trucks pile up at the border gate** when tariffs bite
- **Suburb buildings upgrade** from shacks to villas as each income class prospers
- **Cranes, factory smoke, shop lights, traffic and pedestrians** all track the underlying state
- Fully **zoomable and orbitable** (OrbitControls), with camera fly-tos per district

## Development

```bash
npm install
npm run dev      # local dev server
npm run build    # production build → dist/
npm run preview  # serve the production build
```

Stack: [Three.js](https://threejs.org) (one merged mesh per district + instanced agents — light
on the GPU), [GSAP](https://gsap.com) for camera and UI motion, [Vite](https://vitejs.dev),
vanilla ES modules, no framework. Languages: English & Bahasa Indonesia (full parity).

## Disclaimer

This is a **teaching model, not a forecast**. Numbers are indices for a stylized mid-sized
economy, not any specific country.
