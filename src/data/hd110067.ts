export type BodyId = 'system' | 'star' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g';

export type PlanetId = 'b' | 'c' | 'd' | 'e' | 'f' | 'g';

export type OrreryMode = 'sleeveless' | 'epicyclic' | 'traditional' | 'ring-gears';

export interface EpicyclicStageConfig {
  id: string;
  fromPlanetId: PlanetId;
  toPlanetId: PlanetId; // acts as rotating epicyclic carrier
  resonanceLabel: string;
  inputSunTeeth: number; // S1 bolted to fromPlanet arm hub (lowerMeshY)
  planetLowerTeeth: number; // P1 on carrier spindle meshing with S1
  planetUpperTeeth: number; // P2 rigidly coupled to P1 (upperMeshY)
  fixedSunTeeth: number; // S2 bolted stationary to fixed central shaft
  module: number;
  centerDistance: number; // 0.700 across all stages (S1+P1 = S2+P2 = 140)
  bracketY: number;
  lowerMeshY: number;
  upperMeshY: number;
  stepUpRatio: number; // exact 1 / (1 - (P1*S2)/(S1*P2)) = 4/3 or 3/2
}

export interface TraditionalStageConfig {
  id: string;
  fromPlanetId: PlanetId;
  toPlanetId: PlanetId;
  resonanceLabel: string;
  fromTeeth: number;
  arborInTeeth: number;
  arborOutTeeth: number;
  toTeeth: number;
  module: number;
  centerDistance: number;
  fromMeshY: number;
  toMeshY: number;
  arborAngleRad: number;
  stepUpRatio: number;
}

export interface RingGearStageConfig {
  id: string;
  fromPlanetId: PlanetId;
  toPlanetId: PlanetId;
  resonanceLabel: string;
  fromTeeth: number;
  idlerTeeth: number;
  toTeeth: number;
  module: number;
  meshY: number;
  fromAxleAngleRad: number;
  toAxleAngleRad: number;
  stepUpRatio: number;
}

export interface InterArmStageConfig {
  id: string;
  fromPlanetId: PlanetId;
  toPlanetId: PlanetId;
  resonanceLabel: string;
  lowerHubTeeth: number; // 80 (4:3) or 84 (3:2) bolted to fromPlanet hub
  layshaftLowerTeeth: number; // 60 (4:3) or 56 (3:2) on fixed layshaft
  layshaftUpperTeeth: number; // 70 on fixed layshaft
  upperHubTeeth: number; // 70 bolted to toPlanet hub
  module: number;
  centerDistance: number; // 0.700 across all 5 stages
  bracketY: number;
  lowerMeshY: number;
  upperMeshY: number;
  bracketAngleRad: number;
  stepUpRatio: number; // omega_to / omega_from (exact 4/3 or 3/2)
}

export interface PlanetConfig {
  id: PlanetId;
  letter: string;
  name: string;
  classification: string;
  semiMajorAxisAU: number;
  orbitalPeriodDays: number;
  radiusEarth: number;
  massEarth: number;
  equilibriumTempK: number;
  resonanceWithInner: string;
  orbitalRadius: number;
  visualRadius: number;
  armY: number;
  initialPhaseRad: number;
  rotationPeriodHours: number;
  axialTiltDeg: number;
  accentHex: string;
  summary: string;
  mechanicalPeriodDays: number;
  cumulativeRatioFromG: number;
  accuracyPct: number;
}

export const CENTRAL_SHAFT_RADIUS = 0.16;
export const ECLIPTIC_Y = 3.95;
export const BASE_DECK_Y = 0.36;
export const GEAR_MODULE = 0.01;
export const ZERO_LINE_ANGLE_RAD = Math.PI / 2; // -Z axis: vertical up in Top/Angled views, away in Front view

export const STAR_DATA = {
  id: 'star' as const,
  name: 'HD 110067',
  spectralType: 'K0V Orange Dwarf',
  massSolar: 0.798,
  radiusSolar: 0.788,
  effectiveTempK: 5266,
  distanceLy: 105,
  constellation: 'Coma Berenices',
  visualRadius: 0.88,
  elevationY: ECLIPTIC_Y,
  accentHex: '#FFB65C',
  summary:
    'A bright K0V orange dwarf star 105 light-years away hosting six sub-Neptune worlds locked in an unbroken first-order resonance chain.',
};

export const BASE_DRIVE = (() => {
  const stage1PinionTeeth = 24;
  const stage1WheelTeeth = 70;
  const stage1Module = GEAR_MODULE;

  const stage2PinionTeeth = 26;
  const stage2WheelTeeth = 100;
  const stage2Module = GEAR_MODULE;

  const stage3PinionTeeth = 34;
  const stage3WheelTeeth = 166; // bolted to Planet g input hub
  const stage3Module = GEAR_MODULE;

  const stepDownFactor =
    (stage1WheelTeeth / stage1PinionTeeth) *
    (stage2WheelTeeth / stage2PinionTeeth) *
    (stage3WheelTeeth / stage3PinionTeeth);

  const truePeriodGDays = 54.76992;
  const mechanicalPeriodGDays = stepDownFactor; // flywheel runs at 1 rev/day
  const accuracyPct =
    (1 - Math.abs(mechanicalPeriodGDays - truePeriodGDays) / truePeriodGDays) * 100;

  return {
    flywheelPeriodDays: 1,
    stage1PinionTeeth,
    stage1WheelTeeth,
    stage1Module,
    stage2PinionTeeth,
    stage2WheelTeeth,
    stage2Module,
    stage3PinionTeeth,
    stage3WheelTeeth,
    stage3Module,
    inputGearY: 0.68,
    stepDownFactor,
    truePeriodGDays,
    mechanicalPeriodGDays,
    accuracyPct,
  };
})();

function makeStage(cfg: {
  id: string;
  fromPlanetId: PlanetId;
  toPlanetId: PlanetId;
  resonanceLabel: string;
  lowerHubTeeth: number;
  layshaftLowerTeeth: number;
  bracketY: number;
  bracketAngleRad: number;
}): InterArmStageConfig {
  const layshaftUpperTeeth = 70;
  const upperHubTeeth = 70;
  const toothSum = cfg.lowerHubTeeth + cfg.layshaftLowerTeeth; // 80+60 = 84+56 = 70+70 = 140
  return {
    id: cfg.id,
    fromPlanetId: cfg.fromPlanetId,
    toPlanetId: cfg.toPlanetId,
    resonanceLabel: cfg.resonanceLabel,
    lowerHubTeeth: cfg.lowerHubTeeth,
    layshaftLowerTeeth: cfg.layshaftLowerTeeth,
    layshaftUpperTeeth,
    upperHubTeeth,
    module: GEAR_MODULE,
    centerDistance: (GEAR_MODULE * toothSum) / 2, // exact 0.700 across all 5 stages
    bracketY: cfg.bracketY,
    lowerMeshY: cfg.bracketY - 0.112,
    upperMeshY: cfg.bracketY + 0.112,
    bracketAngleRad: cfg.bracketAngleRad,
    stepUpRatio:
      (cfg.lowerHubTeeth / cfg.layshaftLowerTeeth) * (layshaftUpperTeeth / upperHubTeeth),
  };
}

/**
 * Five simple (non-epicyclic, fixed-axis) single-layshaft compound gear stages
 * mounted on stationary clamp brackets bolted directly to the fixed central shaft.
 * Every gear in the entire orrery shares the exact same modulus (GEAR_MODULE = 0.010),
 * and every stage sums to 140 teeth (centerDistance = 0.700):
 * - 4:3 stages (g->f, f->e): 80/60 x 70/70
 * - 3:2 stages (e->d, d->c, c->b): 84/56 x 70/70
 */
export const INTER_ARM_STAGES: InterArmStageConfig[] = [
  makeStage({
    id: 'stage-g-f',
    fromPlanetId: 'g',
    toPlanetId: 'f',
    resonanceLabel: '4 : 3',
    lowerHubTeeth: 80,
    layshaftLowerTeeth: 60,
    bracketY: 1.0,
    bracketAngleRad: 0.44,
  }),
  makeStage({
    id: 'stage-f-e',
    fromPlanetId: 'f',
    toPlanetId: 'e',
    resonanceLabel: '4 : 3',
    lowerHubTeeth: 80,
    layshaftLowerTeeth: 60,
    bracketY: 1.4,
    bracketAngleRad: 1.61,
  }),
  makeStage({
    id: 'stage-e-d',
    fromPlanetId: 'e',
    toPlanetId: 'd',
    resonanceLabel: '3 : 2',
    lowerHubTeeth: 84,
    layshaftLowerTeeth: 56,
    bracketY: 1.8,
    bracketAngleRad: 2.78,
  }),
  makeStage({
    id: 'stage-d-c',
    fromPlanetId: 'd',
    toPlanetId: 'c',
    resonanceLabel: '3 : 2',
    lowerHubTeeth: 84,
    layshaftLowerTeeth: 56,
    bracketY: 2.2,
    bracketAngleRad: 3.95,
  }),
  makeStage({
    id: 'stage-c-b',
    fromPlanetId: 'c',
    toPlanetId: 'b',
    resonanceLabel: '3 : 2',
    lowerHubTeeth: 84,
    layshaftLowerTeeth: 56,
    bracketY: 2.6,
    bracketAngleRad: 5.12,
  }),
];

function makeEpicyclicStage(cfg: {
  id: string;
  fromPlanetId: PlanetId;
  toPlanetId: PlanetId;
  resonanceLabel: string;
  inputSunTeeth: number;
  planetLowerTeeth: number;
  planetUpperTeeth: number;
  fixedSunTeeth: number;
  bracketY: number;
}): EpicyclicStageConfig {
  const k =
    (cfg.planetLowerTeeth * cfg.fixedSunTeeth) /
    (cfg.inputSunTeeth * cfg.planetUpperTeeth);
  return {
    ...cfg,
    module: GEAR_MODULE,
    centerDistance: (GEAR_MODULE * (cfg.inputSunTeeth + cfg.planetLowerTeeth)) / 2,
    lowerMeshY: cfg.bracketY - 0.112,
    upperMeshY: cfg.bracketY + 0.112,
    stepUpRatio: 1 / (1 - k),
  };
}

/**
 * Five epicyclic planetary stages connecting adjacent planet arms.
 * In each stage, `fromPlanet` drives the input Sun (S1), `toPlanet`'s arm acts
 * as the rotating Carrier holding compound planet gears (P1, P2), and upper
 * gear P2 reacts against a stationary Sun (S2) bolted to the fixed central shaft.
 * By Willis's theorem, omega_to / omega_from = 1 / (1 - (P1*S2)/(S1*P2)):
 * - 4:3 (k = 1/4): S1=105, P1=35, P2=80, S2=60
 * - 3:2 (k = 1/3): S1=105, P1=35, P2=70, S2=70
 * Every mesh sums to 140 teeth at GEAR_MODULE = 0.010 (centerDistance = 0.700).
 */
export const EPICYCLIC_STAGES: EpicyclicStageConfig[] = [
  makeEpicyclicStage({
    id: 'epi-g-f',
    fromPlanetId: 'g',
    toPlanetId: 'f',
    resonanceLabel: '4 : 3',
    inputSunTeeth: 105,
    planetLowerTeeth: 35,
    planetUpperTeeth: 80,
    fixedSunTeeth: 60,
    bracketY: 1.0,
  }),
  makeEpicyclicStage({
    id: 'epi-f-e',
    fromPlanetId: 'f',
    toPlanetId: 'e',
    resonanceLabel: '4 : 3',
    inputSunTeeth: 105,
    planetLowerTeeth: 35,
    planetUpperTeeth: 80,
    fixedSunTeeth: 60,
    bracketY: 1.4,
  }),
  makeEpicyclicStage({
    id: 'epi-e-d',
    fromPlanetId: 'e',
    toPlanetId: 'd',
    resonanceLabel: '3 : 2',
    inputSunTeeth: 105,
    planetLowerTeeth: 35,
    planetUpperTeeth: 70,
    fixedSunTeeth: 70,
    bracketY: 1.8,
  }),
  makeEpicyclicStage({
    id: 'epi-d-c',
    fromPlanetId: 'd',
    toPlanetId: 'c',
    resonanceLabel: '3 : 2',
    inputSunTeeth: 105,
    planetLowerTeeth: 35,
    planetUpperTeeth: 70,
    fixedSunTeeth: 70,
    bracketY: 2.2,
  }),
  makeEpicyclicStage({
    id: 'epi-c-b',
    fromPlanetId: 'c',
    toPlanetId: 'b',
    resonanceLabel: '3 : 2',
    inputSunTeeth: 105,
    planetLowerTeeth: 35,
    planetUpperTeeth: 70,
    fixedSunTeeth: 70,
    bracketY: 2.6,
  }),
];

/**
 * Telescoping concentric sleeve outer radii in Traditional mode,
 * nested around a stationary central star core rod (r = 0.052).
 */
export const TRADITIONAL_CORE_RADIUS = 0.052;
export const TRADITIONAL_SLEEVE_RADII: Record<PlanetId, number> = {
  b: 0.085,
  c: 0.112,
  d: 0.139,
  e: 0.166,
  f: 0.193,
  g: 0.22,
};

export const TRADITIONAL_SLEEVE_GEAR_Y: Record<PlanetId, number> = {
  g: 0.642,
  f: 0.594,
  e: 0.546,
  d: 0.498,
  c: 0.45,
  b: 0.402,
};

function makeTraditionalStage(cfg: {
  id: string;
  fromPlanetId: PlanetId;
  toPlanetId: PlanetId;
  resonanceLabel: string;
  fromTeeth: number;
  arborInTeeth: number;
  arborOutTeeth: number;
  toTeeth: number;
  arborAngleRad: number;
}): TraditionalStageConfig {
  return {
    ...cfg,
    module: GEAR_MODULE,
    centerDistance: (GEAR_MODULE * (cfg.fromTeeth + cfg.arborInTeeth)) / 2,
    fromMeshY: TRADITIONAL_SLEEVE_GEAR_Y[cfg.fromPlanetId],
    toMeshY: TRADITIONAL_SLEEVE_GEAR_Y[cfg.toPlanetId],
    stepUpRatio: (cfg.fromTeeth / cfg.arborInTeeth) * (cfg.arborOutTeeth / cfg.toTeeth),
  };
}

/**
 * Five vertical transfer arbors arranged in the front-right lower gearbox,
 * driving the bottom ends of the six telescoping concentric sleeves (g -> f -> e -> d -> c -> b)
 * at unified GEAR_MODULE = 0.010 with exact 4:3 and 3:2 ratios:
 * - g->f (4:3): 80/60 x 70/70  (CD = 0.700)
 * - f->e (4:3): 70/35 x 42/63  (CD = 0.525)
 * - e->d (3:2): 63/105 x 120/48 (CD = 0.840)
 * - d->c (3:2): 48/32 x 40/40  (CD = 0.400)
 * - c->b (3:2): 40/40 x 48/32  (CD = 0.400)
 */
export const TRADITIONAL_STAGES: TraditionalStageConfig[] = [
  makeTraditionalStage({
    id: 'trad-g-f',
    fromPlanetId: 'g',
    toPlanetId: 'f',
    resonanceLabel: '4 : 3',
    fromTeeth: 80,
    arborInTeeth: 60,
    arborOutTeeth: 70,
    toTeeth: 70,
    arborAngleRad: 1.25,
  }),
  makeTraditionalStage({
    id: 'trad-f-e',
    fromPlanetId: 'f',
    toPlanetId: 'e',
    resonanceLabel: '4 : 3',
    fromTeeth: 70,
    arborInTeeth: 35,
    arborOutTeeth: 42,
    toTeeth: 63,
    arborAngleRad: 0.25,
  }),
  makeTraditionalStage({
    id: 'trad-e-d',
    fromPlanetId: 'e',
    toPlanetId: 'd',
    resonanceLabel: '3 : 2',
    fromTeeth: 63,
    arborInTeeth: 105,
    arborOutTeeth: 120,
    toTeeth: 48,
    arborAngleRad: -1.25,
  }),
  makeTraditionalStage({
    id: 'trad-d-c',
    fromPlanetId: 'd',
    toPlanetId: 'c',
    resonanceLabel: '3 : 2',
    fromTeeth: 48,
    arborInTeeth: 32,
    arborOutTeeth: 40,
    toTeeth: 40,
    arborAngleRad: 1.05,
  }),
  makeTraditionalStage({
    id: 'trad-c-b',
    fromPlanetId: 'c',
    toPlanetId: 'b',
    resonanceLabel: '3 : 2',
    fromTeeth: 40,
    arborInTeeth: 40,
    arborOutTeeth: 48,
    toTeeth: 32,
    arborAngleRad: -0.25,
  }),
];

/**
 * Ring Gears mode configuration:
 * Six internal-toothed ring gears (126T each, pitch radius 0.630) carrying the planet arms,
 * driven internally by 21T pinions on six vertical axles arranged in a regular hexagon
 * of radius R_hex = 0.525 inside the rings (6:1 ring reduction, exact 1:6 axle-to-ring speed).
 * Base gear pairs (48/36 for 4:3, 54/36 for 3:2) bridge adjacent axles across the 0.525
 * hexagon side via 24T reversing idlers so all six planets advance prograde.
 */
export const RING_GEAR_CONFIG = {
  ringTeeth: 126,
  pinionTeeth: 21,
  module: GEAR_MODULE,
  hexRadius: (GEAR_MODULE * (126 - 21)) / 2, // exact 0.525
  ringOuterRadius: 0.725,
  // Place Axle 2 (+115 deg) & Axle 3 (+175 deg) symmetrically around BASE_DRIVE alpha3 (145 deg)
  hexStartAngleRad: 2.53 - (5 * Math.PI) / 6,
};

export const RING_AXLE_ANGLES: Record<PlanetId, number> = {
  g: RING_GEAR_CONFIG.hexStartAngleRad + (0 * Math.PI) / 3,
  f: RING_GEAR_CONFIG.hexStartAngleRad + (1 * Math.PI) / 3,
  e: RING_GEAR_CONFIG.hexStartAngleRad + (2 * Math.PI) / 3,
  d: RING_GEAR_CONFIG.hexStartAngleRad + (3 * Math.PI) / 3,
  c: RING_GEAR_CONFIG.hexStartAngleRad + (4 * Math.PI) / 3,
  b: RING_GEAR_CONFIG.hexStartAngleRad + (5 * Math.PI) / 3,
};

function makeRingStage(cfg: {
  id: string;
  fromPlanetId: PlanetId;
  toPlanetId: PlanetId;
  resonanceLabel: string;
  fromTeeth: number;
  idlerTeeth: number;
  toTeeth: number;
  meshY: number;
}): RingGearStageConfig {
  return {
    ...cfg,
    module: GEAR_MODULE,
    fromAxleAngleRad: RING_AXLE_ANGLES[cfg.fromPlanetId],
    toAxleAngleRad: RING_AXLE_ANGLES[cfg.toPlanetId],
    stepUpRatio: cfg.fromTeeth / cfg.toTeeth,
  };
}

export const RING_GEAR_STAGES: RingGearStageConfig[] = [
  makeRingStage({
    id: 'ring-g-f',
    fromPlanetId: 'g',
    toPlanetId: 'f',
    resonanceLabel: '4 : 3',
    fromTeeth: 48,
    idlerTeeth: 24,
    toTeeth: 36,
    meshY: 0.594,
  }),
  makeRingStage({
    id: 'ring-f-e',
    fromPlanetId: 'f',
    toPlanetId: 'e',
    resonanceLabel: '4 : 3',
    fromTeeth: 48,
    idlerTeeth: 24,
    toTeeth: 36,
    meshY: 0.546,
  }),
  makeRingStage({
    id: 'ring-e-d',
    fromPlanetId: 'e',
    toPlanetId: 'd',
    resonanceLabel: '3 : 2',
    fromTeeth: 54,
    idlerTeeth: 24,
    toTeeth: 36,
    meshY: 0.498,
  }),
  makeRingStage({
    id: 'ring-d-c',
    fromPlanetId: 'd',
    toPlanetId: 'c',
    resonanceLabel: '3 : 2',
    fromTeeth: 54,
    idlerTeeth: 24,
    toTeeth: 36,
    meshY: 0.45,
  }),
  makeRingStage({
    id: 'ring-c-b',
    fromPlanetId: 'c',
    toPlanetId: 'b',
    resonanceLabel: '3 : 2',
    fromTeeth: 54,
    idlerTeeth: 24,
    toTeeth: 36,
    meshY: 0.402,
  }),
];

function computeCumulativeRatio(id: PlanetId): number {
  const order: PlanetId[] = ['g', 'f', 'e', 'd', 'c', 'b'];
  const targetIdx = order.indexOf(id);
  let ratio = 1;
  for (let i = 0; i < targetIdx; i++) {
    ratio *= INTER_ARM_STAGES[i].stepUpRatio;
  }
  return ratio;
}

const AU_TO_SCENE_RADIUS = 12.65 / 0.2621; // exact 1:1 semi-major axis proportionality
const EARTH_RADII_TO_SCENE = 0.2;

function makePlanet(
  raw: Omit<
    PlanetConfig,
    'mechanicalPeriodDays' | 'cumulativeRatioFromG' | 'accuracyPct' | 'orbitalRadius' | 'visualRadius'
  >,
): PlanetConfig {
  const cumulativeRatioFromG = computeCumulativeRatio(raw.id);
  const mechanicalPeriodDays = BASE_DRIVE.mechanicalPeriodGDays / cumulativeRatioFromG;
  const accuracyPct =
    (1 - Math.abs(mechanicalPeriodDays - raw.orbitalPeriodDays) / raw.orbitalPeriodDays) * 100;

  return {
    ...raw,
    orbitalRadius: Number((raw.semiMajorAxisAU * AU_TO_SCENE_RADIUS).toFixed(3)),
    visualRadius: Number((raw.radiusEarth * EARTH_RADII_TO_SCENE).toFixed(3)),
    cumulativeRatioFromG,
    mechanicalPeriodDays,
    accuracyPct,
  };
}

// Ordered innermost (b) to outermost (g) using Luque et al. (2023) Table 1 parameters
export const PLANETS: PlanetConfig[] = [
  makePlanet({
    id: 'b',
    letter: 'b',
    name: 'HD 110067 b',
    classification: 'Hot Sub-Neptune',
    semiMajorAxisAU: 0.0793,
    orbitalPeriodDays: 9.113678,
    radiusEarth: 2.2,
    massEarth: 5.69,
    equilibriumTempK: 800,
    resonanceWithInner: 'Base 6× (3:2 to c)',
    armY: 2.8,
    initialPhaseRad: ZERO_LINE_ANGLE_RAD,
    rotationPeriodHours: Number((9.113678 * 24).toFixed(2)),
    axialTiltDeg: 2.4,
    accentHex: '#E09F5A',
    summary:
      'Innermost sub-Neptune baked to ~800 K, completing six revolutions for every single orbit of outer planet g.',
  }),
  makePlanet({
    id: 'c',
    letter: 'c',
    name: 'HD 110067 c',
    classification: 'Warm Sub-Neptune',
    semiMajorAxisAU: 0.1039,
    orbitalPeriodDays: 13.673694,
    radiusEarth: 2.388,
    massEarth: 5.8,
    equilibriumTempK: 699,
    resonanceWithInner: '3 : 2 with b',
    armY: 2.4,
    initialPhaseRad: ZERO_LINE_ANGLE_RAD,
    rotationPeriodHours: Number((13.673694 * 24).toFixed(2)),
    axialTiltDeg: 3.1,
    accentHex: '#D9BC7A',
    summary:
      'Locked in a 3:2 resonance outside planet b, shrouded in warm silicate-haze and hydrogen-helium cloud bands.',
  }),
  makePlanet({
    id: 'd',
    letter: 'd',
    name: 'HD 110067 d',
    classification: 'Massive Sub-Neptune',
    semiMajorAxisAU: 0.1362,
    orbitalPeriodDays: 20.519617,
    radiusEarth: 2.852,
    massEarth: 8.52,
    equilibriumTempK: 602,
    resonanceWithInner: '3 : 2 with c',
    armY: 2.0,
    initialPhaseRad: ZERO_LINE_ANGLE_RAD,
    rotationPeriodHours: Number((20.519617 * 24).toFixed(2)),
    axialTiltDeg: 1.8,
    accentHex: '#6FB4B8',
    summary:
      'Largest and most massive planet in the system (2.85 R⊕), maintaining a thick volatile-rich atmosphere.',
  }),
  makePlanet({
    id: 'e',
    letter: 'e',
    name: 'HD 110067 e',
    classification: 'Compact Sub-Neptune',
    semiMajorAxisAU: 0.1785,
    orbitalPeriodDays: 30.793091,
    radiusEarth: 1.94,
    massEarth: 3.9,
    equilibriumTempK: 533,
    resonanceWithInner: '3 : 2 with d',
    armY: 1.6,
    initialPhaseRad: ZERO_LINE_ANGLE_RAD,
    rotationPeriodHours: Number((30.793091 * 24).toFixed(2)),
    axialTiltDeg: 4.2,
    accentHex: '#7A9AD6',
    summary:
      'Smallest member of the resonant chain at 1.94 R⊕, straddling the radius-valley transition with a dense core.',
  }),
  makePlanet({
    id: 'f',
    letter: 'f',
    name: 'HD 110067 f',
    classification: 'Temperate Sub-Neptune',
    semiMajorAxisAU: 0.2163,
    orbitalPeriodDays: 41.05854,
    radiusEarth: 2.601,
    massEarth: 5.04,
    equilibriumTempK: 483,
    resonanceWithInner: '4 : 3 with e',
    armY: 1.2,
    initialPhaseRad: ZERO_LINE_ANGLE_RAD,
    rotationPeriodHours: Number((41.05854 * 24).toFixed(2)),
    axialTiltDeg: 2.9,
    accentHex: '#93BCE0',
    summary:
      'Marks the shift from 3:2 to 4:3 resonant coupling, exhibiting bright reflective water-vapor and ammonia clouds.',
  }),
  makePlanet({
    id: 'g',
    letter: 'g',
    name: 'HD 110067 g',
    classification: 'Outer Sub-Neptune',
    semiMajorAxisAU: 0.2621,
    orbitalPeriodDays: 54.76992,
    radiusEarth: 2.607,
    massEarth: 6.1,
    equilibriumTempK: 440,
    resonanceWithInner: '4 : 3 with f',
    armY: 0.8,
    initialPhaseRad: ZERO_LINE_ANGLE_RAD,
    rotationPeriodHours: Number((54.76992 * 24).toFixed(2)),
    axialTiltDeg: 3.6,
    accentHex: '#5D80C4',
    summary:
      'Outermost anchor of the resonant chain, driven directly by the base reduction train and driving the cascade upward.',
  }),
];

export const PLANET_BY_ID: Record<PlanetId, PlanetConfig> = PLANETS.reduce(
  (acc, p) => {
    acc[p.id] = p;
    return acc;
  },
  {} as Record<PlanetId, PlanetConfig>,
);

/**
 * Arbitrary startup simulation time so planets begin dispersed around their orbits.
 */
export const INITIAL_SIM_DAYS = 47.2;
