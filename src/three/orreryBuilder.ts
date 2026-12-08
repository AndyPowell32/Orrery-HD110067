import * as THREE from 'three';
import {
  BASE_DECK_Y,
  BASE_DRIVE,
  CENTRAL_SHAFT_RADIUS,
  ECLIPTIC_Y,
  EPICYCLIC_STAGES,
  INTER_ARM_STAGES,
  PLANETS,
  RING_AXLE_ANGLES,
  RING_GEAR_CONFIG,
  RING_GEAR_STAGES,
  STAR_DATA,
  TRADITIONAL_CORE_RADIUS,
  TRADITIONAL_SLEEVE_GEAR_Y,
  TRADITIONAL_SLEEVE_RADII,
  TRADITIONAL_STAGES,
  ZERO_LINE_ANGLE_RAD,
  type OrreryMode,
  type PlanetConfig,
  type PlanetId,
} from '../data/hd110067';
import {
  createAnnularDrumGeometry,
  createClampBracketGeometry,
  createRingGearGeometry,
  createSlottedArmGeometry,
  createSpurGearGeometry,
} from './gears';
import {
  createContactShadowTexture,
  createCoronaTexture,
  createOrreryMaterials,
  createPlaqueTexture,
  createPlanetTextures,
  createStarTexture,
} from './materials';

export interface PlanetAssembly {
  config: PlanetConfig;
  armGroup: THREE.Group;
  planetPivot: THREE.Group;
  planetMesh: THREE.Mesh;
  orbitLine: THREE.LineLoop;
}

export interface StageAssembly {
  id: string;
  fromPlanetId: PlanetId;
  toPlanetId: PlanetId;
  lowerHubTeeth: number;
  layshaftLowerTeeth: number;
  layshaftUpperTeeth: number;
  upperHubTeeth: number;
  bracketAngleRad: number;
  layshaftGroup: THREE.Group;
}

export interface EpicyclicStageAssembly {
  id: string;
  fromPlanetId: PlanetId;
  toPlanetId: PlanetId;
  inputSunTeeth: number;
  planetLowerTeeth: number;
  planetGroup: THREE.Group;
}

export interface TraditionalStageAssembly {
  id: string;
  fromPlanetId: PlanetId;
  toPlanetId: PlanetId;
  fromTeeth: number;
  arborInTeeth: number;
  arborAngleRad: number;
  fromGearLocalAngle: number;
  arborGroup: THREE.Group;
}

export interface RingGearStageAssembly {
  id: string;
  fromPlanetId: PlanetId;
  toPlanetId: PlanetId;
  ringTeeth: number;
  pinionTeeth: number;
  fromTeeth: number;
  idlerTeeth: number;
  fromAxleAngleRad: number;
  line1: number;
  fromAxleGroup: THREE.Group;
  idlerGroup: THREE.Group;
}

export interface RingAxleEndAssembly {
  planetId: PlanetId;
  ringTeeth: number;
  pinionTeeth: number;
  axleAngleRad: number;
  axleGroup: THREE.Group;
}

export interface BaseStagePositions {
  alpha3: number;
  alpha2: number;
  alpha1: number;
  theta3Init: number;
  theta2Init: number;
  theta1Init: number;
}

export interface OrreryAssembly {
  mode: OrreryMode;
  root: THREE.Group;
  starGroup: THREE.Group;
  starSphere: THREE.Mesh;
  starCorona: THREE.Sprite;
  flywheelGroup: THREE.Group;
  layshaft1Group: THREE.Group;
  layshaft2Group: THREE.Group;
  basePositions: BaseStagePositions;
  stages: StageAssembly[];
  epicyclicStages: EpicyclicStageAssembly[];
  traditionalStages: TraditionalStageAssembly[];
  ringStages: RingGearStageAssembly[];
  ringLastAxle: RingAxleEndAssembly | null;
  planets: PlanetAssembly[];
  planetMap: Record<PlanetId, PlanetAssembly>;
  clickables: THREE.Object3D[];
  dispose: () => void;
}

function createOrbitLoop(radius: number, colorHex: string): THREE.LineLoop {
  const segments = 160;
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * radius, ECLIPTIC_Y, -Math.sin(a) * radius));
  }
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const mat = new THREE.LineBasicMaterial({
    color: new THREE.Color(colorHex),
    transparent: true,
    opacity: 0.34,
  });
  return new THREE.LineLoop(geo, mat);
}

function createZeroLine(startRadius: number, endRadius: number): THREE.Line {
  const cosA = Math.cos(ZERO_LINE_ANGLE_RAD);
  const sinA = Math.sin(ZERO_LINE_ANGLE_RAD);
  const pts = [
    new THREE.Vector3(cosA * startRadius, ECLIPTIC_Y, -sinA * startRadius),
    new THREE.Vector3(cosA * endRadius, ECLIPTIC_Y, -sinA * endRadius),
  ];
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const mat = new THREE.LineBasicMaterial({
    color: 0xe2be64,
    transparent: true,
    opacity: 0.45,
  });
  return new THREE.Line(geo, mat);
}

/**
 * Exact external gear mesh phase angle for Gear 2 driven by Gear 1.
 * Center-line vector from Gear 1 to Gear 2 is at polar angle `lineAngle` (+X toward -Z).
 */
export function computeMeshedRotation(
  theta1: number,
  z1: number,
  z2: number,
  lineAngle: number,
): number {
  return lineAngle + Math.PI + Math.PI / z2 - (z1 / z2) * (theta1 - lineAngle);
}

/**
 * Exact internal mesh phase angle for an inner pinion driven by (or driving) an internal ring gear.
 * Axle sits at polar angle `axleAngle` (+X toward -Z) inside the ring gear.
 */
export function computeInternalMeshedPinionRotation(
  thetaRing: number,
  zRing: number,
  zPinion: number,
  axleAngle: number,
): number {
  return axleAngle + Math.PI / zPinion - (zRing / zPinion) * (axleAngle - thetaRing);
}

export function buildOrrery(
  maxAnisotropy: number,
  mode: OrreryMode = 'sleeveless',
): OrreryAssembly {
  const root = new THREE.Group();
  const materials = createOrreryMaterials(maxAnisotropy);
  const geometries: THREE.BufferGeometry[] = [];
  const extraMaterials: THREE.Material[] = [];
  const extraTextures: THREE.Texture[] = [];
  const clickables: THREE.Object3D[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    extraMaterials.push(m);
    return m;
  };
  const trackTex = <T extends THREE.Texture>(t: T): T => {
    extraTextures.push(t);
    return t;
  };

  // =========================================================================
  // 1. OBSIDIAN & BRASS PEDESTAL BASE
  // =========================================================================
  const baseGroup = new THREE.Group();

  const shadowTex = trackTex(createContactShadowTexture());
  const contactShadowMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    }),
  );
  const shadowPlane = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(8.6, 8.6)), contactShadowMat);
  shadowPlane.rotation.x = -Math.PI / 2;
  shadowPlane.position.y = -0.265;
  baseGroup.add(shadowPlane);

  // 4 Turned brass leveling feet
  const footGeo = trackGeo(new THREE.CylinderGeometry(0.16, 0.24, 0.16, 20));
  for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    const foot = new THREE.Mesh(footGeo, materials.polishedBrass);
    foot.position.set(Math.cos(a) * 2.75, -0.18, Math.sin(a) * 2.75);
    foot.castShadow = true;
    foot.receiveShadow = true;
    baseGroup.add(foot);
  }

  // Lower obsidian tier
  const lowerTier = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(3.2, 3.35, 0.2, 64)),
    materials.obsidianPlinth,
  );
  lowerTier.position.y = -0.01;
  lowerTier.castShadow = true;
  lowerTier.receiveShadow = true;
  baseGroup.add(lowerTier);

  // Mid brass bevel collar
  const midTrim = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(2.74, 3.16, 0.045, 64)),
    materials.antiqueBrass,
  );
  midTrim.position.y = 0.11;
  midTrim.castShadow = true;
  midTrim.receiveShadow = true;
  baseGroup.add(midTrim);

  // Upper obsidian deck
  const upperTier = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(2.68, 2.74, 0.22, 64)),
    materials.obsidianPlinth,
  );
  upperTier.position.y = 0.24;
  upperTier.castShadow = true;
  upperTier.receiveShadow = true;
  baseGroup.add(upperTier);

  // Engraved brass degree dial plate
  const dialDisc = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(2.62, 2.62, 0.016, 64)),
    materials.silveredDial,
  );
  dialDisc.position.y = BASE_DECK_Y + 0.008;
  dialDisc.receiveShadow = true;
  baseGroup.add(dialDisc);

  // Outer brass bezel rim
  const bezelRim = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(2.63, 0.04, 16, 96)),
    materials.polishedBrass,
  );
  bezelRim.rotation.x = Math.PI / 2;
  bezelRim.position.y = BASE_DECK_Y + 0.014;
  baseGroup.add(bezelRim);

  // Front engraved brass nameplate
  const plaqueTex = trackTex(createPlaqueTexture(maxAnisotropy));
  const plaqueMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: plaqueTex,
      metalness: 0.72,
      roughness: 0.32,
    }),
  );
  const plaqueGroup = new THREE.Group();
  plaqueGroup.position.set(0, 0.14, 2.98);
  plaqueGroup.rotation.x = -0.35;

  const plaqueBack = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(1.18, 0.34, 0.04)),
    materials.antiqueBrass,
  );
  plaqueBack.castShadow = true;
  plaqueGroup.add(plaqueBack);

  const plaqueFace = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(1.12, 0.3)), plaqueMat);
  plaqueFace.position.z = 0.022;
  plaqueGroup.add(plaqueFace);
  baseGroup.add(plaqueGroup);

  root.add(baseGroup);

  // =========================================================================
  // 2. CENTRAL COLUMN (Fixed Shaft OR Stationary Core for Sleeves) & STAR
  // =========================================================================
  const centralColumnGroup = new THREE.Group();
  const shaftTopY = ECLIPTIC_Y - STAR_DATA.visualRadius - 0.1;
  const shaftHeight = shaftTopY - BASE_DECK_Y;

  if (mode === 'traditional' || mode === 'ring-gears') {
    // Compact central foot bearing beneath telescoping sleeve stack or inside ring hexagon
    const coreFlange = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.088, 0.12, 0.03, 24)),
      materials.antiqueBrass,
    );
    coreFlange.position.y = BASE_DECK_Y + 0.015;
    coreFlange.castShadow = true;
    coreFlange.receiveShadow = true;
    centralColumnGroup.add(coreFlange);

    // Thin stationary steel core rod passing up through center
    const coreRod = new THREE.Mesh(
      trackGeo(
        new THREE.CylinderGeometry(TRADITIONAL_CORE_RADIUS, TRADITIONAL_CORE_RADIUS, shaftHeight, 28),
      ),
      materials.fixedShaftSteel,
    );
    coreRod.position.y = BASE_DECK_Y + shaftHeight * 0.5;
    coreRod.castShadow = true;
    centralColumnGroup.add(coreRod);

    const capitalCollar = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.28, 0.1, 0.14, 32)),
      materials.polishedBrass,
    );
    capitalCollar.position.y = shaftTopY - 0.01;
    capitalCollar.castShadow = true;
    centralColumnGroup.add(capitalCollar);
  } else {
    // Base flange bolted to deck
    const baseFlange = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.32, 0.38, 0.1, 32)),
      materials.antiqueBrass,
    );
    baseFlange.position.y = BASE_DECK_Y + 0.05;
    baseFlange.castShadow = true;
    baseFlange.receiveShadow = true;
    centralColumnGroup.add(baseFlange);

    const boltGeo = trackGeo(new THREE.CylinderGeometry(0.022, 0.022, 0.036, 6));
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      const bolt = new THREE.Mesh(boltGeo, materials.polishedBrass);
      bolt.position.set(Math.cos(a) * 0.27, BASE_DECK_Y + 0.1, Math.sin(a) * 0.27);
      centralColumnGroup.add(bolt);
    }

    // Continuous single fixed central shaft (zero rotating sleeves!)
    const centralShaft = new THREE.Mesh(
      trackGeo(
        new THREE.CylinderGeometry(CENTRAL_SHAFT_RADIUS, CENTRAL_SHAFT_RADIUS, shaftHeight, 36),
      ),
      materials.fixedShaftSteel,
    );
    centralShaft.position.y = BASE_DECK_Y + shaftHeight * 0.5;
    centralShaft.castShadow = true;
    centralShaft.receiveShadow = true;
    centralColumnGroup.add(centralShaft);

    // Decorative brass capital collar beneath the star
    const capitalCollar = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.32, 0.2, 0.16, 32)),
      materials.polishedBrass,
    );
    capitalCollar.position.y = shaftTopY - 0.01;
    capitalCollar.castShadow = true;
    centralColumnGroup.add(capitalCollar);
  }

  const starCup = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.42, 0.26, 0.1, 32)),
    materials.copperTrim,
  );
  starCup.position.y = shaftTopY + 0.08;
  centralColumnGroup.add(starCup);

  root.add(centralColumnGroup);

  // Star HD 110067 Assembly
  const starGroup = new THREE.Group();
  starGroup.position.y = STAR_DATA.elevationY;

  const starTex = trackTex(createStarTexture(maxAnisotropy));
  const starMat = trackMat(
    new THREE.MeshPhysicalMaterial({
      map: starTex,
      emissive: new THREE.Color(0xff8c2b),
      emissiveMap: starTex,
      emissiveIntensity: 0.5,
      roughness: 0.14,
      metalness: 0.16,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.8,
      reflectivity: 1.0,
      ior: 1.55,
    }),
  );
  const starSphere = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(STAR_DATA.visualRadius, 48, 48)),
    starMat,
  );
  starGroup.add(starSphere);

  const coronaTex = trackTex(createCoronaTexture());
  const coronaMat = trackMat(
    new THREE.SpriteMaterial({
      map: coronaTex,
      color: 0xffb85c,
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const starCorona = new THREE.Sprite(coronaMat);
  starCorona.scale.set(STAR_DATA.visualRadius * 3.5, STAR_DATA.visualRadius * 3.5, 1);
  starGroup.add(starCorona);

  const starProxy = new THREE.Mesh(
    trackGeo(new THREE.SphereGeometry(STAR_DATA.visualRadius * 1.35, 16, 16)),
    trackMat(new THREE.MeshBasicMaterial({ visible: false })),
  );
  starProxy.layers.set(1);
  starProxy.userData = { bodyId: 'star' };
  clickables.push(starProxy);
  starGroup.add(starProxy);

  root.add(starGroup);

  // =========================================================================
  // 3. BASE STEP-DOWN CLOCKWORK (Master Flywheel -> Layshaft 1 -> Layshaft 2 -> Planet g)
  // =========================================================================
  const d3 = (BASE_DRIVE.stage3Module * (BASE_DRIVE.stage3WheelTeeth + BASE_DRIVE.stage3PinionTeeth)) / 2;
  const d2 = (BASE_DRIVE.stage2Module * (BASE_DRIVE.stage2WheelTeeth + BASE_DRIVE.stage2PinionTeeth)) / 2;
  const d1 = (BASE_DRIVE.stage1Module * (BASE_DRIVE.stage1WheelTeeth + BASE_DRIVE.stage1PinionTeeth)) / 2;

  const alpha3 = 2.53; // ~145 deg from +X
  const alpha2 = 2.88; // ~165 deg from +X
  const alpha1 = 3.66; // ~210 deg from +X

  const pos2 = new THREE.Vector2(Math.cos(alpha3) * d3, -Math.sin(alpha3) * d3);
  const pos1 = new THREE.Vector2(
    pos2.x + Math.cos(alpha2) * d2,
    pos2.y - Math.sin(alpha2) * d2,
  );
  const pos0 = new THREE.Vector2(
    pos1.x + Math.cos(alpha1) * d1,
    pos1.y - Math.sin(alpha1) * d1,
  );

  // Sculpted brass clockwork bridge supporting the 3 base arbors
  const baseBridgeGroup = new THREE.Group();
  const postGeo = trackGeo(new THREE.CylinderGeometry(0.055, 0.075, 0.34, 18));
  [pos2, pos1, pos0].forEach((pt) => {
    const collar = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.095, 0.12, 0.06, 20)),
      materials.antiqueBrass,
    );
    collar.position.set(pt.x, BASE_DECK_Y + 0.03, pt.y);
    collar.castShadow = true;
    baseBridgeGroup.add(collar);
  });

  // Curved brass bridge arms linking the 3 arbor bearings
  const bridgeConnectors: Array<[THREE.Vector2, THREE.Vector2, number]> = [
    [new THREE.Vector2(0, 0), pos2, BASE_DECK_Y + 0.08],
    [pos2, pos1, BASE_DECK_Y + 0.08],
    [pos1, pos0, BASE_DECK_Y + 0.08],
  ];
  bridgeConnectors.forEach(([a, b, yPos]) => {
    const dx = b.x - a.x;
    const dz = b.y - a.y;
    const len = Math.hypot(dx, dz);
    const bar = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(len, 0.036, 0.1)),
      materials.bracketBronze,
    );
    bar.position.set((a.x + b.x) * 0.5, yPos, (a.y + b.y) * 0.5);
    bar.rotation.y = Math.atan2(-dz, dx);
    bar.castShadow = true;
    baseBridgeGroup.add(bar);
  });

  // Two vertical support stanchions under the bridge
  [pos1, pos0].forEach((pt) => {
    const stanchion = new THREE.Mesh(postGeo, materials.antiqueBrass);
    stanchion.position.set(pt.x, BASE_DECK_Y + 0.17, pt.y);
    stanchion.castShadow = true;
    baseBridgeGroup.add(stanchion);
  });
  root.add(baseBridgeGroup);

  // Master Flywheel & Stage 1 Pinion (Shaft 0 at pos0)
  const flywheelGroup = new THREE.Group();
  flywheelGroup.position.set(pos0.x, 0, pos0.y);

  const arbor0 = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.032, 0.032, 0.4, 16)),
    materials.bluedSteel,
  );
  arbor0.position.y = BASE_DECK_Y + 0.2;
  flywheelGroup.add(arbor0);

  const stage1Pinion = new THREE.Mesh(
    trackGeo(
      createSpurGearGeometry(BASE_DRIVE.stage1PinionTeeth, BASE_DRIVE.stage1Module, 0.036, 0.032, 0),
    ),
    materials.polishedBrass,
  );
  stage1Pinion.position.y = 0.51;
  stage1Pinion.castShadow = true;
  flywheelGroup.add(stage1Pinion);

  // Spoked brass Master Flywheel rim + 6 spokes + knurled crank knob
  const fwY = 0.71;
  const fwRim = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.42, 0.034, 16, 48)),
    materials.polishedBrass,
  );
  fwRim.rotation.x = Math.PI / 2;
  fwRim.position.y = fwY;
  fwRim.castShadow = true;
  flywheelGroup.add(fwRim);

  const fwHub = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.085, 0.085, 0.06, 24)),
    materials.copperTrim,
  );
  fwHub.position.y = fwY;
  flywheelGroup.add(fwHub);

  const spokeGeo = trackGeo(new THREE.BoxGeometry(0.4, 0.022, 0.034));
  for (let i = 0; i < 6; i++) {
    const spoke = new THREE.Mesh(spokeGeo, materials.polishedBrass);
    spoke.rotation.y = (i * Math.PI) / 3;
    spoke.position.set(Math.cos((i * Math.PI) / 3) * 0.21, fwY, -Math.sin((i * Math.PI) / 3) * 0.21);
    flywheelGroup.add(spoke);
  }

  const crankHandle = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.026, 0.034, 0.1, 16)),
    materials.copperTrim,
  );
  crankHandle.position.set(0.34, fwY + 0.07, 0);
  flywheelGroup.add(crankHandle);
  root.add(flywheelGroup);

  // Base Layshaft 1 (Stage 1 Wheel + Stage 2 Pinion at pos1)
  const layshaft1Group = new THREE.Group();
  layshaft1Group.position.set(pos1.x, 0, pos1.y);

  const arbor1 = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.032, 0.032, 0.3, 16)),
    materials.bluedSteel,
  );
  arbor1.position.y = BASE_DECK_Y + 0.15;
  layshaft1Group.add(arbor1);

  const stage1Wheel = new THREE.Mesh(
    trackGeo(
      createSpurGearGeometry(BASE_DRIVE.stage1WheelTeeth, BASE_DRIVE.stage1Module, 0.036, 0.034, 4),
    ),
    materials.antiqueBrass,
  );
  stage1Wheel.position.y = 0.51;
  stage1Wheel.castShadow = true;
  layshaft1Group.add(stage1Wheel);

  const stage2Pinion = new THREE.Mesh(
    trackGeo(
      createSpurGearGeometry(BASE_DRIVE.stage2PinionTeeth, BASE_DRIVE.stage2Module, 0.036, 0.032, 0),
    ),
    materials.polishedBrass,
  );
  stage2Pinion.position.y = 0.595;
  stage2Pinion.castShadow = true;
  layshaft1Group.add(stage2Pinion);
  root.add(layshaft1Group);

  // Base Layshaft 2 (Stage 2 Wheel + Stage 3 Pinion at pos2)
  const layshaft2Group = new THREE.Group();
  layshaft2Group.position.set(pos2.x, 0, pos2.y);

  const arbor2 = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.032, 0.032, 0.38, 16)),
    materials.bluedSteel,
  );
  arbor2.position.y = BASE_DECK_Y + 0.19;
  layshaft2Group.add(arbor2);

  const stage2Wheel = new THREE.Mesh(
    trackGeo(
      createSpurGearGeometry(BASE_DRIVE.stage2WheelTeeth, BASE_DRIVE.stage2Module, 0.036, 0.034, 4),
    ),
    materials.antiqueBrass,
  );
  stage2Wheel.position.y = 0.595;
  stage2Wheel.castShadow = true;
  layshaft2Group.add(stage2Wheel);

  const stage3Pinion = new THREE.Mesh(
    trackGeo(
      createSpurGearGeometry(BASE_DRIVE.stage3PinionTeeth, BASE_DRIVE.stage3Module, 0.036, 0.032, 0),
    ),
    materials.polishedBrass,
  );
  stage3Pinion.position.y = BASE_DRIVE.inputGearY;
  stage3Pinion.castShadow = true;
  layshaft2Group.add(stage3Pinion);
  root.add(layshaft2Group);

  // Compute exact t=0 mesh angles from Flywheel -> Layshaft 1 -> Layshaft 2 -> Planet g input gear
  // Note: line angle from Shaft 0 to Shaft 1 is (alpha1 + PI) because pos0 = pos1 + d1 * dir(alpha1)
  const line0to1 = alpha1 + Math.PI;
  const line1to2 = alpha2 + Math.PI;
  const line2toCenter = alpha3 + Math.PI;

  const theta0Init = 0;
  const theta1Init = computeMeshedRotation(
    theta0Init,
    BASE_DRIVE.stage1PinionTeeth,
    BASE_DRIVE.stage1WheelTeeth,
    line0to1,
  );
  const theta2Init = computeMeshedRotation(
    theta1Init,
    BASE_DRIVE.stage2PinionTeeth,
    BASE_DRIVE.stage2WheelTeeth,
    line1to2,
  );
  const theta3Init = computeMeshedRotation(
    theta2Init,
    BASE_DRIVE.stage3PinionTeeth,
    BASE_DRIVE.stage3WheelTeeth,
    line2toCenter,
  );

  const basePositions: BaseStagePositions = {
    alpha3,
    alpha2,
    alpha1,
    theta3Init,
    theta2Init,
    theta1Init,
  };

  // =========================================================================
  // 4. SIX PLANET ARMS (Mounted Directly on the Single Fixed Central Shaft)
  // =========================================================================
  const planets: PlanetAssembly[] = [];
  const planetMap = {} as Record<PlanetId, PlanetAssembly>;

  PLANETS.forEach((pConfig, idx) => {
    const armGroup = new THREE.Group();
    const hubMat = materials.hubMaterials[pConfig.id];
    const sleeveRadius = TRADITIONAL_SLEEVE_RADII[pConfig.id];

    if (mode === 'traditional') {
      // Telescoping rotating sleeve extending from its lower gearbox plane up to its planet arm
      const sleeveBottomY = TRADITIONAL_SLEEVE_GEAR_Y[pConfig.id] - 0.012;
      const sleeveTopY = pConfig.armY + 0.032;
      const sleeveHeight = sleeveTopY - sleeveBottomY;
      const sleeveMat =
        idx % 3 === 0
          ? materials.polishedBrass
          : idx % 3 === 1
            ? materials.bluedSteel
            : materials.antiqueBrass;

      const sleeveTube = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(sleeveRadius, sleeveRadius, sleeveHeight, 32)),
        sleeveMat,
      );
      sleeveTube.position.y = (sleeveBottomY + sleeveTopY) * 0.5;
      sleeveTube.castShadow = true;
      sleeveTube.receiveShadow = true;
      armGroup.add(sleeveTube);

      // Stepped arm mounting boss at the top of the sleeve
      const topBoss = new THREE.Mesh(
        trackGeo(
          new THREE.CylinderGeometry(sleeveRadius + 0.032, sleeveRadius + 0.032, 0.075, 28),
        ),
        hubMat,
      );
      topBoss.position.y = pConfig.armY;
      topBoss.castShadow = true;
      armGroup.add(topBoss);

      const topLipRing = new THREE.Mesh(
        trackGeo(
          new THREE.CylinderGeometry(sleeveRadius + 0.042, sleeveRadius + 0.042, 0.018, 28),
        ),
        materials.copperTrim,
      );
      topLipRing.position.y = pConfig.armY + 0.032;
      armGroup.add(topLipRing);
    } else if (mode === 'ring-gears') {
      // Internal-toothed brass ring gear to which the planet arm is bolted
      const ringGearMesh = new THREE.Mesh(
        trackGeo(
          createRingGearGeometry(
            RING_GEAR_CONFIG.ringTeeth,
            RING_GEAR_CONFIG.module,
            0.044,
            RING_GEAR_CONFIG.ringOuterRadius,
          ),
        ),
        materials.polishedBrass,
      );
      ringGearMesh.position.y = pConfig.armY;
      ringGearMesh.castShadow = true;
      ringGearMesh.receiveShadow = true;
      armGroup.add(ringGearMesh);

      // Planet-color coded outer bezel trim ring on top of the ring gear
      const trimRing = new THREE.Mesh(
        trackGeo(
          createAnnularDrumGeometry(
            RING_GEAR_CONFIG.ringOuterRadius - 0.055,
            RING_GEAR_CONFIG.ringOuterRadius + 0.004,
            0.014,
          ),
        ),
        hubMat,
      );
      trimRing.position.y = pConfig.armY + 0.025;
      armGroup.add(trimRing);

      // Arm mounting lug bolted to outer rim of the ring gear along +X
      const armLug = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.11, 0.054, 0.19)),
        materials.antiqueBrass,
      );
      armLug.position.set(RING_GEAR_CONFIG.ringOuterRadius - 0.01, pConfig.armY, 0);
      armLug.castShadow = true;
      armGroup.add(armLug);
    } else {
      // Simple bearing collar directly on the single fixed central shaft (no sleeves!)
      const collarHeight =
        mode === 'epicyclic'
          ? pConfig.id === 'g'
            ? 0.24
            : pConfig.id === 'b'
              ? 0.1
              : 0.15
          : pConfig.id === 'g'
            ? 0.25
            : pConfig.id === 'b'
              ? 0.16
              : 0.22;
      const collarCenterY =
        mode === 'epicyclic'
          ? pConfig.id === 'g'
            ? pConfig.armY - 0.02
            : pConfig.id === 'b'
              ? pConfig.armY
              : pConfig.armY + 0.03
          : pConfig.id === 'g'
            ? pConfig.armY - 0.01
            : pConfig.id === 'b'
              ? pConfig.armY - 0.04
              : pConfig.armY;

      const hubCollar = new THREE.Mesh(
        trackGeo(
          new THREE.CylinderGeometry(
            CENTRAL_SHAFT_RADIUS + 0.06,
            CENTRAL_SHAFT_RADIUS + 0.06,
            collarHeight,
            32,
          ),
        ),
        hubMat,
      );
      hubCollar.position.y = collarCenterY;
      hubCollar.castShadow = true;
      hubCollar.receiveShadow = true;
      armGroup.add(hubCollar);

      // Subtle brass retaining rings on the hub collar
      const ringGeo = trackGeo(
        new THREE.CylinderGeometry(
          CENTRAL_SHAFT_RADIUS + 0.075,
          CENTRAL_SHAFT_RADIUS + 0.075,
          0.022,
          32,
        ),
      );
      const armRing = new THREE.Mesh(ringGeo, materials.polishedBrass);
      armRing.position.y = mode === 'epicyclic' ? pConfig.armY + 0.048 : pConfig.armY + 0.028;
      armGroup.add(armRing);
    }

    // Attach base drive gear to Planet g (lowest arm / outermost sleeve / g ring gear)
    if (pConfig.id === 'g') {
      if (mode === 'ring-gears') {
        // Open-centered ring gear bolted beneath g's ring rim so internal vertical axles pass cleanly inside
        const gInputGear = new THREE.Mesh(
          trackGeo(
            createSpurGearGeometry(
              BASE_DRIVE.stage3WheelTeeth,
              BASE_DRIVE.stage3Module,
              0.036,
              0.745,
              0,
            ),
          ),
          materials.antiqueBrass,
        );
        gInputGear.position.y = BASE_DRIVE.inputGearY;
        gInputGear.rotation.y = theta3Init - pConfig.initialPhaseRad;
        gInputGear.castShadow = true;
        gInputGear.receiveShadow = true;
        armGroup.add(gInputGear);

        // Annular mounting drum linking gInputGear (y=0.68) up to g's ring gear rim (y=0.80)
        const gDrum = new THREE.Mesh(
          trackGeo(createAnnularDrumGeometry(0.708, 0.795, 0.092)),
          materials.antiqueBrass,
        );
        gDrum.position.y = 0.738;
        gDrum.castShadow = true;
        armGroup.add(gDrum);
      } else {
        const gInputGear = new THREE.Mesh(
          trackGeo(
            createSpurGearGeometry(
              BASE_DRIVE.stage3WheelTeeth,
              BASE_DRIVE.stage3Module,
              0.036,
              mode === 'traditional' ? sleeveRadius : CENTRAL_SHAFT_RADIUS + 0.05,
              4,
            ),
          ),
          materials.antiqueBrass,
        );
        gInputGear.position.y = BASE_DRIVE.inputGearY;
        // Align gInputGear tooth valleys at t=0 with Stage 3 Pinion
        gInputGear.rotation.y = theta3Init - pConfig.initialPhaseRad;
        gInputGear.castShadow = true;
        gInputGear.receiveShadow = true;
        armGroup.add(gInputGear);
      }
    }

    const armRootX =
      mode === 'traditional'
        ? sleeveRadius + 0.015
        : mode === 'ring-gears'
          ? RING_GEAR_CONFIG.ringOuterRadius - 0.02
          : CENTRAL_SHAFT_RADIUS + 0.05;
    // Slotted tapered brass planet arm extending along +X
    const armBar = new THREE.Mesh(
      trackGeo(
        createSlottedArmGeometry(
          armRootX,
          pConfig.orbitalRadius,
          0.085,
          0.048,
          0.038,
        ),
      ),
      materials.armBarBrass,
    );
    armBar.position.y = pConfig.armY;
    armBar.castShadow = true;
    armBar.receiveShadow = true;
    armGroup.add(armBar);

    // Rear counterbalance rod & turned brass bob
    const counterLen = 0.62 + idx * 0.14;
    const counterAnchorX =
      mode === 'ring-gears' ? RING_GEAR_CONFIG.ringOuterRadius - 0.01 : CENTRAL_SHAFT_RADIUS;
    const counterRod = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.02, 0.02, counterLen, 12)),
      materials.bluedSteel,
    );
    counterRod.rotation.z = Math.PI / 2;
    counterRod.position.set(-counterLen * 0.5 - counterAnchorX, pConfig.armY, 0);
    armGroup.add(counterRod);

    const counterBob = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.11, 0.13, 0.09, 20)),
      materials.polishedBrass,
    );
    counterBob.position.set(-counterLen - counterAnchorX, pConfig.armY, 0);
    counterBob.castShadow = true;
    armGroup.add(counterBob);

    // Tip bushing & vertical turned-brass stalk reaching ECLIPTIC_Y
    const tipBushing = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.068, 0.078, 0.065, 20)),
      materials.polishedBrass,
    );
    tipBushing.position.set(pConfig.orbitalRadius, pConfig.armY, 0);
    tipBushing.castShadow = true;
    armGroup.add(tipBushing);

    const stalkTopY = ECLIPTIC_Y - pConfig.visualRadius * 1.12;
    const stalkBottomY = pConfig.armY + 0.025;
    const stalkHeight = Math.max(0.2, stalkTopY - stalkBottomY);
    const stalk = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.026, 0.038, stalkHeight, 16)),
      materials.polishedBrass,
    );
    stalk.position.set(pConfig.orbitalRadius, stalkBottomY + stalkHeight * 0.5, 0);
    stalk.castShadow = true;
    armGroup.add(stalk);

    // Decorative turned-brass collar near the planet cup
    const cradleCollar = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.085, 0.048, 0.08, 20)),
      materials.copperTrim,
    );
    cradleCollar.position.set(pConfig.orbitalRadius, stalkTopY, 0);
    armGroup.add(cradleCollar);

    // Planet Pivot at ecliptic plane
    const planetPivot = new THREE.Group();
    planetPivot.position.set(pConfig.orbitalRadius, ECLIPTIC_Y, 0);

    const tiltGroup = new THREE.Group();
    tiltGroup.rotation.z = THREE.MathUtils.degToRad(pConfig.axialTiltDeg);

    // Polar axis pin
    const axisPin = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.015, 0.015, pConfig.visualRadius * 2.55, 12)),
      materials.polishedBrass,
    );
    tiltGroup.add(axisPin);

    // Multi-part Sub-Neptune planet sphere + subtle atmospheric limb halo
    const { map, bumpMap } = createPlanetTextures(pConfig.id, maxAnisotropy);
    trackTex(map);
    trackTex(bumpMap);

    const planetMat = trackMat(
      new THREE.MeshPhysicalMaterial({
        map,
        bumpMap,
        bumpScale: 0.01,
        roughness: 0.14,
        metalness: 0.16,
        clearcoat: 1.0,
        clearcoatRoughness: 0.06,
        envMapIntensity: 1.8,
        reflectivity: 1.0,
        ior: 1.55,
      }),
    );
    const planetMesh = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(pConfig.visualRadius, 48, 36)),
      planetMat,
    );
    planetMesh.castShadow = true;
    planetMesh.receiveShadow = true;
    tiltGroup.add(planetMesh);

    // Subtle atmospheric haze shell for rich depth
    const atmoMat = trackMat(
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(pConfig.accentHex),
        transparent: true,
        opacity: 0.14,
        side: THREE.BackSide,
        depthWrite: false,
      }),
    );
    const atmoShell = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(pConfig.visualRadius * 1.07, 32, 24)),
      atmoMat,
    );
    tiltGroup.add(atmoShell);

    planetPivot.add(tiltGroup);

    // Clickable raycast proxy (Layer 1)
    const clickProxy = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(Math.max(0.7, pConfig.visualRadius * 1.55), 14, 14)),
      trackMat(new THREE.MeshBasicMaterial({ visible: false })),
    );
    clickProxy.layers.set(1);
    clickProxy.userData = { bodyId: pConfig.id };
    clickables.push(clickProxy);
    planetPivot.add(clickProxy);

    armGroup.add(planetPivot);
    armGroup.rotation.y = pConfig.initialPhaseRad;
    root.add(armGroup);

    // Orbital track ring at ECLIPTIC_Y
    const orbitLine = createOrbitLoop(pConfig.orbitalRadius, pConfig.accentHex);
    geometries.push(orbitLine.geometry);
    if (Array.isArray(orbitLine.material)) {
      extraMaterials.push(...orbitLine.material);
    } else {
      extraMaterials.push(orbitLine.material);
    }
    root.add(orbitLine);

    const assembly: PlanetAssembly = {
      config: pConfig,
      armGroup,
      planetPivot,
      planetMesh,
      orbitLine,
    };
    planets.push(assembly);
    planetMap[pConfig.id] = assembly;
  });

  // Radial zero line in the ecliptic plane (angle = 0 along +X)
  const outermostRadius = PLANETS[PLANETS.length - 1].orbitalRadius;
  const zeroLine = createZeroLine(STAR_DATA.visualRadius + 0.16, outermostRadius + 0.65);
  geometries.push(zeroLine.geometry);
  if (Array.isArray(zeroLine.material)) {
    extraMaterials.push(...zeroLine.material);
  } else {
    extraMaterials.push(zeroLine.material);
  }
  root.add(zeroLine);

  // =========================================================================
  // 5. INTER-ARM GEAR CHAINS (Sleeveless / Epicyclic / Traditional / Ring Gears)
  // =========================================================================
  const stages: StageAssembly[] = [];
  const epicyclicStages: EpicyclicStageAssembly[] = [];
  const traditionalStages: TraditionalStageAssembly[] = [];
  const ringStages: RingGearStageAssembly[] = [];
  let ringLastAxle: RingAxleEndAssembly | null = null;

  if (mode === 'sleeveless') {
    INTER_ARM_STAGES.forEach((stage) => {
      const fromPlanet = planetMap[stage.fromPlanetId];
      const toPlanet = planetMap[stage.toPlanetId];
      const hubBoreRadius = CENTRAL_SHAFT_RADIUS + 0.05;

      // 5A. Lower drive gear bolted directly to `fromPlanet` arm hub
      const lowerHubGear = new THREE.Mesh(
        trackGeo(
          createSpurGearGeometry(
            stage.lowerHubTeeth,
            stage.module,
            0.034,
            hubBoreRadius,
            4,
          ),
        ),
        materials.polishedBrass,
      );
      lowerHubGear.position.y = stage.lowerMeshY;
      lowerHubGear.castShadow = true;
      lowerHubGear.receiveShadow = true;
      fromPlanet.armGroup.add(lowerHubGear);

      // 5B. Stationary clamp bracket bolted to the fixed central shaft between arms
      const bracketGroup = new THREE.Group();
      bracketGroup.position.y = stage.bracketY;
      bracketGroup.rotation.y = stage.bracketAngleRad;

      const bracketMesh = new THREE.Mesh(
        trackGeo(createClampBracketGeometry(stage.centerDistance, CENTRAL_SHAFT_RADIUS, 0.036)),
        materials.bracketBronze,
      );
      bracketMesh.castShadow = true;
      bracketMesh.receiveShadow = true;
      bracketGroup.add(bracketMesh);

      // Clamping pinch-bolts on the central shaft collar
      const clampBoltGeo = trackGeo(new THREE.CylinderGeometry(0.016, 0.016, 0.056, 6));
      [-0.14, 0.14].forEach((zOff) => {
        const bolt = new THREE.Mesh(clampBoltGeo, materials.polishedBrass);
        bolt.position.set(-0.08, 0, zOff);
        bracketGroup.add(bolt);
      });

      // Brass bearing bushing at the bracket tip
      const layBushing = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.062, 0.062, 0.054, 20)),
        materials.polishedBrass,
      );
      layBushing.position.set(stage.centerDistance, 0, 0);
      bracketGroup.add(layBushing);

      root.add(bracketGroup);

      // 5C. Fixed-axis compound layshaft mounted inside the stationary bracket
      const layshaftGroup = new THREE.Group();
      layshaftGroup.position.set(
        Math.cos(stage.bracketAngleRad) * stage.centerDistance,
        0,
        -Math.sin(stage.bracketAngleRad) * stage.centerDistance,
      );

      const laySpindleHeight = stage.upperMeshY - stage.lowerMeshY + 0.06;
      const laySpindle = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.032, 0.032, laySpindleHeight, 16)),
        materials.bluedSteel,
      );
      laySpindle.position.y = (stage.lowerMeshY + stage.upperMeshY) * 0.5;
      laySpindle.castShadow = true;
      layshaftGroup.add(laySpindle);

      const layLowerGear = new THREE.Mesh(
        trackGeo(
          createSpurGearGeometry(stage.layshaftLowerTeeth, stage.module, 0.034, 0.032, 4),
        ),
        materials.layshaftGearA,
      );
      layLowerGear.position.y = stage.lowerMeshY;
      layLowerGear.castShadow = true;
      layLowerGear.receiveShadow = true;
      layshaftGroup.add(layLowerGear);

      const layUpperGear = new THREE.Mesh(
        trackGeo(
          createSpurGearGeometry(stage.layshaftUpperTeeth, stage.module, 0.034, 0.032, 4),
        ),
        materials.layshaftGearB,
      );
      layUpperGear.position.y = stage.upperMeshY;
      layUpperGear.castShadow = true;
      layUpperGear.receiveShadow = true;
      layshaftGroup.add(layUpperGear);

      root.add(layshaftGroup);

      // 5D. Upper driven gear bolted to `toPlanet` arm hub, keyed so teeth mesh cleanly at t=0
      const thetaLayAt0 = computeMeshedRotation(
        fromPlanet.config.initialPhaseRad,
        stage.lowerHubTeeth,
        stage.layshaftLowerTeeth,
        stage.bracketAngleRad,
      );
      layshaftGroup.rotation.y = thetaLayAt0;

      const thetaUpperHubAt0 = computeMeshedRotation(
        thetaLayAt0,
        stage.layshaftUpperTeeth,
        stage.upperHubTeeth,
        stage.bracketAngleRad + Math.PI,
      );

      const upperHubGear = new THREE.Mesh(
        trackGeo(
          createSpurGearGeometry(
            stage.upperHubTeeth,
            stage.module,
            0.034,
            hubBoreRadius,
            4,
          ),
        ),
        materials.antiqueBrass,
      );
      upperHubGear.position.y = stage.upperMeshY;
      upperHubGear.rotation.y = thetaUpperHubAt0 - toPlanet.config.initialPhaseRad;
      upperHubGear.castShadow = true;
      upperHubGear.receiveShadow = true;
      toPlanet.armGroup.add(upperHubGear);

      stages.push({
        id: stage.id,
        fromPlanetId: stage.fromPlanetId,
        toPlanetId: stage.toPlanetId,
        lowerHubTeeth: stage.lowerHubTeeth,
        layshaftLowerTeeth: stage.layshaftLowerTeeth,
        layshaftUpperTeeth: stage.layshaftUpperTeeth,
        upperHubTeeth: stage.upperHubTeeth,
        bracketAngleRad: stage.bracketAngleRad,
        layshaftGroup,
      });
    });
  } else if (mode === 'epicyclic') {
    EPICYCLIC_STAGES.forEach((stage) => {
      const fromPlanet = planetMap[stage.fromPlanetId];
      const toPlanet = planetMap[stage.toPlanetId];
      const hubBoreRadius = CENTRAL_SHAFT_RADIUS + 0.05;
      const fixedSunBoreRadius = CENTRAL_SHAFT_RADIUS + 0.026;

      // 5A. Input Sun gear (S1) bolted to `fromPlanet` rotating arm hub at lowerMeshY
      const inputSunGear = new THREE.Mesh(
        trackGeo(
          createSpurGearGeometry(
            stage.inputSunTeeth,
            stage.module,
            0.034,
            hubBoreRadius,
            4,
          ),
        ),
        materials.polishedBrass,
      );
      inputSunGear.position.y = stage.lowerMeshY;
      inputSunGear.castShadow = true;
      inputSunGear.receiveShadow = true;
      fromPlanet.armGroup.add(inputSunGear);

      // 5B. Carrier bearing drop-boss hung beneath `toPlanet` rotating arm bar
      const carrierBossHeight = toPlanet.config.armY - stage.upperMeshY - 0.032;
      const carrierBoss = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.068, 0.062, carrierBossHeight, 20)),
        materials.bracketBronze,
      );
      carrierBoss.position.set(
        stage.centerDistance,
        (toPlanet.config.armY + stage.upperMeshY) * 0.5 + 0.004,
        0,
      );
      carrierBoss.castShadow = true;
      toPlanet.armGroup.add(carrierBoss);

      const carrierCap = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.052, 0.058, 0.024, 16)),
        materials.polishedBrass,
      );
      carrierCap.position.set(stage.centerDistance, toPlanet.config.armY + 0.028, 0);
      toPlanet.armGroup.add(carrierCap);

      // 5C. Compound planetary spindle (P1 + P2) mounted in `toPlanet` carrier arm
      const planetGroup = new THREE.Group();
      planetGroup.position.set(stage.centerDistance, 0, 0);

      const spindleTopY = toPlanet.config.armY + 0.035;
      const spindleBottomY = stage.lowerMeshY - 0.03;
      const spindleHeight = spindleTopY - spindleBottomY;
      const planetSpindle = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.032, 0.032, spindleHeight, 16)),
        materials.bluedSteel,
      );
      planetSpindle.position.y = (spindleTopY + spindleBottomY) * 0.5;
      planetSpindle.castShadow = true;
      planetGroup.add(planetSpindle);

      const planetLowerGear = new THREE.Mesh(
        trackGeo(
          createSpurGearGeometry(stage.planetLowerTeeth, stage.module, 0.034, 0.032, 4),
        ),
        materials.layshaftGearA,
      );
      planetLowerGear.position.y = stage.lowerMeshY;
      planetLowerGear.castShadow = true;
      planetLowerGear.receiveShadow = true;
      planetGroup.add(planetLowerGear);

      const planetUpperGear = new THREE.Mesh(
        trackGeo(
          createSpurGearGeometry(stage.planetUpperTeeth, stage.module, 0.034, 0.032, 4),
        ),
        materials.layshaftGearB,
      );
      planetUpperGear.position.y = stage.upperMeshY;
      planetUpperGear.castShadow = true;
      planetUpperGear.receiveShadow = true;
      planetGroup.add(planetUpperGear);

      const thetaRelAt0 = fromPlanet.config.initialPhaseRad - toPlanet.config.initialPhaseRad;
      const thetaPlanetLocalAt0 = computeMeshedRotation(
        thetaRelAt0,
        stage.inputSunTeeth,
        stage.planetLowerTeeth,
        0,
      );
      planetGroup.rotation.y = thetaPlanetLocalAt0;
      toPlanet.armGroup.add(planetGroup);

      // 5D. Stationary Reaction Sun gear (S2) clamped directly to fixed central shaft
      const fixedClampCollar = new THREE.Mesh(
        trackGeo(
          new THREE.CylinderGeometry(fixedSunBoreRadius, fixedSunBoreRadius, 0.052, 24),
        ),
        materials.bracketBronze,
      );
      fixedClampCollar.position.y = stage.upperMeshY;
      fixedClampCollar.castShadow = true;
      root.add(fixedClampCollar);

      const thetaS2LocalAt0 = computeMeshedRotation(
        thetaPlanetLocalAt0,
        stage.planetUpperTeeth,
        stage.fixedSunTeeth,
        Math.PI,
      );
      const fixedSunGear = new THREE.Mesh(
        trackGeo(
          createSpurGearGeometry(
            stage.fixedSunTeeth,
            stage.module,
            0.034,
            fixedSunBoreRadius,
            4,
          ),
        ),
        materials.antiqueBrass,
      );
      fixedSunGear.position.y = stage.upperMeshY;
      fixedSunGear.rotation.y = toPlanet.config.initialPhaseRad + thetaS2LocalAt0;
      fixedSunGear.castShadow = true;
      fixedSunGear.receiveShadow = true;
      root.add(fixedSunGear);

      epicyclicStages.push({
        id: stage.id,
        fromPlanetId: stage.fromPlanetId,
        toPlanetId: stage.toPlanetId,
        inputSunTeeth: stage.inputSunTeeth,
        planetLowerTeeth: stage.planetLowerTeeth,
        planetGroup,
      });
    });
  } else if (mode === 'traditional') {
    // TRADITIONAL: Six telescoping sleeves driven at the bottom by 5 vertical transfer arbors
    const gearLocalAngles: Partial<Record<PlanetId, number>> = { g: 0 };
    const gearThickness = 0.018;

    // Drive gear bolted to outermost sleeve `g`
    const gSleeveGear = new THREE.Mesh(
      trackGeo(
        createSpurGearGeometry(
          TRADITIONAL_STAGES[0].fromTeeth,
          TRADITIONAL_STAGES[0].module,
          gearThickness,
          TRADITIONAL_SLEEVE_RADII.g,
          4,
        ),
      ),
      materials.polishedBrass,
    );
    gSleeveGear.position.y = TRADITIONAL_SLEEVE_GEAR_Y.g;
    gSleeveGear.castShadow = true;
    gSleeveGear.receiveShadow = true;
    planetMap.g.armGroup.add(gSleeveGear);

    TRADITIONAL_STAGES.forEach((stage) => {
      const fromPlanet = planetMap[stage.fromPlanetId];
      const toPlanet = planetMap[stage.toPlanetId];
      const fromGearLocalAngle = gearLocalAngles[stage.fromPlanetId] ?? 0;
      const fromGearWorldAt0 = fromPlanet.config.initialPhaseRad + fromGearLocalAngle;

      const arborX = Math.cos(stage.arborAngleRad) * stage.centerDistance;
      const arborZ = -Math.sin(stage.arborAngleRad) * stage.centerDistance;

      // Turned brass foot bearing pedestal anchored to dial deck
      const footCollar = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.048, 0.068, 0.022, 18)),
        materials.antiqueBrass,
      );
      footCollar.position.set(arborX, BASE_DECK_Y + 0.025, arborZ);
      footCollar.castShadow = true;
      root.add(footCollar);

      // Rotating transfer arbor with upper & lower gears meshing adjacent sleeves
      const arborGroup = new THREE.Group();
      arborGroup.position.set(arborX, 0, arborZ);

      const spindleBottomY = BASE_DECK_Y + 0.016;
      const spindleTopY = stage.fromMeshY + 0.022;
      const spindleHeight = spindleTopY - spindleBottomY;
      const arborSpindle = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.024, 0.024, spindleHeight, 16)),
        materials.bluedSteel,
      );
      arborSpindle.position.y = (spindleBottomY + spindleTopY) * 0.5;
      arborSpindle.castShadow = true;
      arborGroup.add(arborSpindle);

      const arborInGear = new THREE.Mesh(
        trackGeo(
          createSpurGearGeometry(stage.arborInTeeth, stage.module, gearThickness, 0.024, 4),
        ),
        materials.layshaftGearA,
      );
      arborInGear.position.y = stage.fromMeshY;
      arborInGear.castShadow = true;
      arborInGear.receiveShadow = true;
      arborGroup.add(arborInGear);

      const arborOutGear = new THREE.Mesh(
        trackGeo(
          createSpurGearGeometry(stage.arborOutTeeth, stage.module, gearThickness, 0.024, 4),
        ),
        materials.layshaftGearB,
      );
      arborOutGear.position.y = stage.toMeshY;
      arborOutGear.castShadow = true;
      arborOutGear.receiveShadow = true;
      arborGroup.add(arborOutGear);

      const thetaArborAt0 = computeMeshedRotation(
        fromGearWorldAt0,
        stage.fromTeeth,
        stage.arborInTeeth,
        stage.arborAngleRad,
      );
      arborGroup.rotation.y = thetaArborAt0;
      root.add(arborGroup);

      // Driven sleeve gear on `toPlanet` sleeve, keyed tooth-in-valley at t=0
      const thetaToGearWorldAt0 = computeMeshedRotation(
        thetaArborAt0,
        stage.arborOutTeeth,
        stage.toTeeth,
        stage.arborAngleRad + Math.PI,
      );
      const toGearLocalAngle = thetaToGearWorldAt0 - toPlanet.config.initialPhaseRad;
      gearLocalAngles[stage.toPlanetId] = toGearLocalAngle;

      const toSleeveGear = new THREE.Mesh(
        trackGeo(
          createSpurGearGeometry(
            stage.toTeeth,
            stage.module,
            gearThickness,
            TRADITIONAL_SLEEVE_RADII[stage.toPlanetId],
            4,
          ),
        ),
        materials.polishedBrass,
      );
      toSleeveGear.position.y = stage.toMeshY;
      toSleeveGear.rotation.y = toGearLocalAngle;
      toSleeveGear.castShadow = true;
      toSleeveGear.receiveShadow = true;
      toPlanet.armGroup.add(toSleeveGear);

      traditionalStages.push({
        id: stage.id,
        fromPlanetId: stage.fromPlanetId,
        toPlanetId: stage.toPlanetId,
        fromTeeth: stage.fromTeeth,
        arborInTeeth: stage.arborInTeeth,
        arborAngleRad: stage.arborAngleRad,
        fromGearLocalAngle,
        arborGroup,
      });
    });
  } else {
    // RING GEARS: 6 internal ring gears driven by 6 hexagonal vertical axles
    // connected near their base with 4:3 and 3:2 gear pairs + reversing idlers.
    const hexR = RING_GEAR_CONFIG.hexRadius;
    const planetOrder: PlanetId[] = ['g', 'f', 'e', 'd', 'c', 'b'];
    const axleGroups = {} as Record<PlanetId, THREE.Group>;
    const topBridgeY = 2.915;
    const baseGearThickness = 0.02;

    // Stationary top hexagonal spider frame bolted to central core rod
    const topHubCollar = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.088, 0.088, 0.036, 20)),
      materials.bracketBronze,
    );
    topHubCollar.position.y = topBridgeY;
    root.add(topHubCollar);

    planetOrder.forEach((pId, idx) => {
      const nextId = planetOrder[(idx + 1) % 6];
      const a1 = RING_AXLE_ANGLES[pId];
      const a2 = RING_AXLE_ANGLES[nextId];
      const p1 = new THREE.Vector2(Math.cos(a1) * hexR, -Math.sin(a1) * hexR);
      const p2 = new THREE.Vector2(Math.cos(a2) * hexR, -Math.sin(a2) * hexR);

      // Radial top spider spoke
      const spoke = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(hexR, 0.022, 0.04)),
        materials.bracketBronze,
      );
      spoke.position.set(p1.x * 0.5, topBridgeY, p1.y * 0.5);
      spoke.rotation.y = a1;
      root.add(spoke);

      // Top & bottom hexagonal perimeter links
      const chordLen = p1.distanceTo(p2);
      const chordAngle = Math.atan2(-(p2.y - p1.y), p2.x - p1.x);

      const topEdgeBar = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(chordLen, 0.02, 0.038)),
        materials.bracketBronze,
      );
      topEdgeBar.position.set((p1.x + p2.x) * 0.5, topBridgeY, (p1.y + p2.y) * 0.5);
      topEdgeBar.rotation.y = chordAngle;
      root.add(topEdgeBar);

      const bottomEdgeBar = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(chordLen, 0.018, 0.044)),
        materials.bracketBronze,
      );
      bottomEdgeBar.position.set((p1.x + p2.x) * 0.5, BASE_DECK_Y + 0.018, (p1.y + p2.y) * 0.5);
      bottomEdgeBar.rotation.y = chordAngle;
      root.add(bottomEdgeBar);

      // Upper & lower bearing bosses at each hexagon vertex
      const bottomBearing = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.042, 0.056, 0.026, 16)),
        materials.antiqueBrass,
      );
      bottomBearing.position.set(p1.x, BASE_DECK_Y + 0.024, p1.y);
      root.add(bottomBearing);

      const topBearing = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.04, 0.04, 0.032, 16)),
        materials.antiqueBrass,
      );
      topBearing.position.set(p1.x, topBridgeY, p1.y);
      root.add(topBearing);

      // Rotating vertical axle inside the ring gear stack
      const pAssembly = planetMap[pId];
      const axleGroup = new THREE.Group();
      axleGroup.position.set(p1.x, 0, p1.y);

      const axleHeight = topBridgeY + 0.025 - (BASE_DECK_Y + 0.016);
      const axleShaft = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.022, 0.022, axleHeight, 16)),
        materials.bluedSteel,
      );
      axleShaft.position.y = BASE_DECK_Y + 0.016 + axleHeight * 0.5;
      axleShaft.castShadow = true;
      axleGroup.add(axleShaft);

      // Pinion engaging the internal teeth of this planet's ring gear at `armY`
      const internalPinion = new THREE.Mesh(
        trackGeo(
          createSpurGearGeometry(
            RING_GEAR_CONFIG.pinionTeeth,
            RING_GEAR_CONFIG.module,
            0.044,
            0.022,
            0,
          ),
        ),
        materials.layshaftGearB,
      );
      internalPinion.position.y = pAssembly.config.armY;
      internalPinion.castShadow = true;
      internalPinion.receiveShadow = true;
      axleGroup.add(internalPinion);

      axleGroup.rotation.y = computeInternalMeshedPinionRotation(
        pAssembly.config.initialPhaseRad,
        RING_GEAR_CONFIG.ringTeeth,
        RING_GEAR_CONFIG.pinionTeeth,
        a1,
      );

      root.add(axleGroup);
      axleGroups[pId] = axleGroup;
    });

    // Base gear pairs + reversing idlers linking adjacent vertical axles around the hexagon
    RING_GEAR_STAGES.forEach((stage) => {
      const fromAxle = axleGroups[stage.fromPlanetId];
      const toAxle = axleGroups[stage.toPlanetId];
      const fromPlanet = planetMap[stage.fromPlanetId];
      const toPlanet = planetMap[stage.toPlanetId];

      const pFrom = new THREE.Vector2(
        Math.cos(stage.fromAxleAngleRad) * hexR,
        -Math.sin(stage.fromAxleAngleRad) * hexR,
      );
      const pTo = new THREE.Vector2(
        Math.cos(stage.toAxleAngleRad) * hexR,
        -Math.sin(stage.toAxleAngleRad) * hexR,
      );
      const chordAngle = Math.atan2(-(pTo.y - pFrom.y), pTo.x - pFrom.x);
      const d1 = ((stage.fromTeeth + stage.idlerTeeth) * stage.module) / 2;
      const d2 = ((stage.toTeeth + stage.idlerTeeth) * stage.module) / 2;
      const cosAlpha = THREE.MathUtils.clamp(
        (hexR * hexR + d1 * d1 - d2 * d2) / (2 * hexR * d1),
        -1,
        1,
      );
      const alpha = Math.acos(cosAlpha);
      const line1 = chordAngle - alpha;

      const idlerPos = new THREE.Vector2(
        pFrom.x + Math.cos(line1) * d1,
        pFrom.y - Math.sin(line1) * d1,
      );
      const line2 = Math.atan2(-(pTo.y - idlerPos.y), pTo.x - idlerPos.x);

      // Driver gear keyed at local 0 on `fromAxle`
      const fromGear = new THREE.Mesh(
        trackGeo(
          createSpurGearGeometry(stage.fromTeeth, stage.module, baseGearThickness, 0.022, 4),
        ),
        materials.polishedBrass,
      );
      fromGear.position.y = stage.meshY;
      fromGear.castShadow = true;
      fromGear.receiveShadow = true;
      fromAxle.add(fromGear);

      // Idler stud & reversing pinion anchored on dial deck
      const idlerFoot = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.036, 0.05, 0.022, 16)),
        materials.antiqueBrass,
      );
      idlerFoot.position.set(idlerPos.x, BASE_DECK_Y + 0.024, idlerPos.y);
      root.add(idlerFoot);

      const idlerGroup = new THREE.Group();
      idlerGroup.position.set(idlerPos.x, 0, idlerPos.y);

      const idlerSpindleH = stage.meshY + 0.018 - (BASE_DECK_Y + 0.016);
      const idlerSpindle = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.018, 0.018, idlerSpindleH, 14)),
        materials.bluedSteel,
      );
      idlerSpindle.position.y = BASE_DECK_Y + 0.016 + idlerSpindleH * 0.5;
      idlerGroup.add(idlerSpindle);

      const idlerGear = new THREE.Mesh(
        trackGeo(
          createSpurGearGeometry(stage.idlerTeeth, stage.module, baseGearThickness, 0.018, 0),
        ),
        materials.copperTrim,
      );
      idlerGear.position.y = stage.meshY;
      idlerGear.castShadow = true;
      idlerGear.receiveShadow = true;
      idlerGroup.add(idlerGear);

      const thetaFromAxleAt0 = computeInternalMeshedPinionRotation(
        fromPlanet.config.initialPhaseRad,
        RING_GEAR_CONFIG.ringTeeth,
        RING_GEAR_CONFIG.pinionTeeth,
        stage.fromAxleAngleRad,
      );
      const thetaIdlerAt0 = computeMeshedRotation(
        thetaFromAxleAt0,
        stage.fromTeeth,
        stage.idlerTeeth,
        line1,
      );
      idlerGroup.rotation.y = thetaIdlerAt0;
      root.add(idlerGroup);

      // Driven gear mounted on `toAxle` keyed to mesh with idler at t=0
      const thetaToGearWorldAt0 = computeMeshedRotation(
        thetaIdlerAt0,
        stage.idlerTeeth,
        stage.toTeeth,
        line2,
      );
      const thetaToAxleAt0 = computeInternalMeshedPinionRotation(
        toPlanet.config.initialPhaseRad,
        RING_GEAR_CONFIG.ringTeeth,
        RING_GEAR_CONFIG.pinionTeeth,
        stage.toAxleAngleRad,
      );
      const toGear = new THREE.Mesh(
        trackGeo(
          createSpurGearGeometry(stage.toTeeth, stage.module, baseGearThickness, 0.022, 4),
        ),
        materials.layshaftGearA,
      );
      toGear.position.y = stage.meshY;
      toGear.rotation.y = thetaToGearWorldAt0 - thetaToAxleAt0;
      toGear.castShadow = true;
      toGear.receiveShadow = true;
      toAxle.add(toGear);

      ringStages.push({
        id: stage.id,
        fromPlanetId: stage.fromPlanetId,
        toPlanetId: stage.toPlanetId,
        ringTeeth: RING_GEAR_CONFIG.ringTeeth,
        pinionTeeth: RING_GEAR_CONFIG.pinionTeeth,
        fromTeeth: stage.fromTeeth,
        idlerTeeth: stage.idlerTeeth,
        fromAxleAngleRad: stage.fromAxleAngleRad,
        line1,
        fromAxleGroup: fromAxle,
        idlerGroup,
      });
    });

    ringLastAxle = {
      planetId: 'b',
      ringTeeth: RING_GEAR_CONFIG.ringTeeth,
      pinionTeeth: RING_GEAR_CONFIG.pinionTeeth,
      axleAngleRad: RING_AXLE_ANGLES.b,
      axleGroup: axleGroups.b,
    };
  }

  return {
    mode,
    root,
    starGroup,
    starSphere,
    starCorona,
    flywheelGroup,
    layshaft1Group,
    layshaft2Group,
    basePositions,
    stages,
    epicyclicStages,
    traditionalStages,
    ringStages,
    ringLastAxle,
    planets,
    planetMap,
    clickables,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      extraMaterials.forEach((m) => m.dispose());
      extraTextures.forEach((t) => t.dispose());
      materials.dispose();
    },
  };
}
