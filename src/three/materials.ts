import * as THREE from 'three';
import type { PlanetId } from '../data/hd110067';

export interface OrreryMaterials {
  polishedBrass: THREE.MeshPhysicalMaterial;
  antiqueBrass: THREE.MeshPhysicalMaterial;
  brushedBronze: THREE.MeshPhysicalMaterial;
  copperTrim: THREE.MeshPhysicalMaterial;
  bluedSteel: THREE.MeshPhysicalMaterial;
  fixedShaftSteel: THREE.MeshPhysicalMaterial;
  obsidianPlinth: THREE.MeshPhysicalMaterial;
  silveredDial: THREE.MeshStandardMaterial;
  armBarBrass: THREE.MeshPhysicalMaterial;
  bracketBronze: THREE.MeshPhysicalMaterial;
  hubMaterials: Record<PlanetId, THREE.MeshPhysicalMaterial>;
  layshaftGearA: THREE.MeshPhysicalMaterial;
  layshaftGearB: THREE.MeshPhysicalMaterial;
  dispose: () => void;
}

function createBrushedMetalRoughnessMap(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y++) {
    const v = 105 + Math.floor(Math.random() * 50);
    ctx.fillStyle = `rgb(${v},${v},${v})`;
    ctx.fillRect(0, y, 256, 1);
  }
  for (let i = 0; i < 420; i++) {
    const x = Math.random() * 256;
    const y = Math.random() * 256;
    const len = 18 + Math.random() * 64;
    const v = 90 + Math.floor(Math.random() * 80);
    ctx.fillStyle = `rgba(${v},${v},${v},0.35)`;
    ctx.fillRect(x, y, len, 1);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.anisotropy = anisotropy;
  return tex;
}

export function createDialRingTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size / 2;
  const cy = size / 2;

  ctx.fillStyle = '#13161E';
  ctx.fillRect(0, 0, size, size);

  // Concentric brushed brass rings
  ctx.strokeStyle = '#C9A44C';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, 488, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(212, 175, 55, 0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(cx, cy, 430, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx, cy, 345, 0, Math.PI * 2);
  ctx.stroke();

  // Degree ticks
  for (let deg = 0; deg < 360; deg += 2) {
    const rad = (deg * Math.PI) / 180;
    const isMajor = deg % 30 === 0;
    const isMid = deg % 10 === 0;
    const rOuter = 484;
    const rInner = isMajor ? 448 : isMid ? 460 : 472;

    ctx.strokeStyle = isMajor
      ? '#E8C972'
      : isMid
        ? 'rgba(226, 190, 100, 0.72)'
        : 'rgba(226, 190, 100, 0.3)';
    ctx.lineWidth = isMajor ? 3 : isMid ? 1.8 : 1;

    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(rad) * rInner, cy + Math.sin(rad) * rInner);
    ctx.lineTo(cx + Math.cos(rad) * rOuter, cy + Math.sin(rad) * rOuter);
    ctx.stroke();

    if (isMajor) {
      ctx.save();
      ctx.translate(cx + Math.cos(rad) * 405, cy + Math.sin(rad) * 405);
      ctx.rotate(rad + Math.PI / 2);
      ctx.fillStyle = '#E2BE64';
      ctx.font = '600 20px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${deg}°`, 0, 0);
      ctx.restore();
    }
  }

  // Inscribed system legend around inner band
  const inscriptions = [
    'HD 110067',
    'COMA BERENICES',
    '3:2 · 3:2 · 3:2 · 4:3 · 4:3',
    'CHRONOMETRIC ORRERY',
  ];
  inscriptions.forEach((label, idx) => {
    const baseAngle = idx * (Math.PI / 2) + Math.PI / 4;
    ctx.save();
    ctx.translate(cx + Math.cos(baseAngle) * 372, cy + Math.sin(baseAngle) * 372);
    ctx.rotate(baseAngle + Math.PI / 2);
    ctx.fillStyle = 'rgba(232, 201, 114, 0.85)';
    ctx.font = '600 17px "Cormorant Garamond", Georgia, serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, 0);
    ctx.restore();
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

export function createPlaqueTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 512, 160);
  grad.addColorStop(0, '#B88F32');
  grad.addColorStop(0.5, '#E2BE64');
  grad.addColorStop(1, '#9E7722');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 160);

  ctx.strokeStyle = '#2E2209';
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 492, 140);

  ctx.fillStyle = '#181205';
  ctx.font = '700 46px "Cormorant Garamond", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('HD 110067', 256, 66);

  ctx.font = '600 18px "JetBrains Mono", monospace';
  ctx.fillText('RESONANT CASCADE  ·  3:2 · 3:2 · 3:2 · 4:3 · 4:3', 256, 114);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  return tex;
}

export function createStarTexture(anisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // K0V orange-amber dwarf photosphere
  const baseGrad = ctx.createLinearGradient(0, 0, 0, 256);
  baseGrad.addColorStop(0, '#FF8B2E');
  baseGrad.addColorStop(0.5, '#FFB85C');
  baseGrad.addColorStop(1, '#FF8528');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, 512, 256);

  // Convective granulation mottling
  for (let i = 0; i < 1600; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 256;
    const r = 1.5 + Math.random() * 7;
    const bright = Math.random() > 0.45;
    ctx.fillStyle = bright ? 'rgba(255, 232, 178, 0.19)' : 'rgba(186, 68, 12, 0.22)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle magnetic starspot clusters
  for (let i = 0; i < 12; i++) {
    const x = 40 + Math.random() * 432;
    const y = 60 + Math.random() * 136;
    const r = 4 + Math.random() * 8;
    ctx.fillStyle = 'rgba(120, 35, 5, 0.35)';
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.anisotropy = anisotropy;
  return tex;
}

export function createCoronaTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 8, 128, 128, 128);
  grad.addColorStop(0, 'rgba(255, 232, 182, 0.95)');
  grad.addColorStop(0.24, 'rgba(255, 178, 82, 0.62)');
  grad.addColorStop(0.55, 'rgba(255, 130, 42, 0.20)');
  grad.addColorStop(1, 'rgba(255, 110, 20, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(128, 128, 28, 128, 128, 128);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.65)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.30)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);
  return new THREE.CanvasTexture(canvas);
}

interface SubNeptunePalette {
  baseStops: string[];
  bandColors: string[];
  stormColor: string;
}

const PLANET_PALETTES: Record<PlanetId, SubNeptunePalette> = {
  b: {
    baseStops: ['#6B2B14', '#C4682E', '#E39A4E', '#9C421C', '#5E2411'],
    bandColors: ['rgba(255, 198, 130, 0.25)', 'rgba(92, 28, 10, 0.30)'],
    stormColor: 'rgba(255, 224, 168, 0.28)',
  },
  c: {
    baseStops: ['#78562C', '#C69D59', '#E0C484', '#A67C3E', '#6B4B24'],
    bandColors: ['rgba(248, 226, 174, 0.24)', 'rgba(110, 74, 30, 0.28)'],
    stormColor: 'rgba(255, 240, 200, 0.26)',
  },
  d: {
    baseStops: ['#285662', '#4D8E98', '#83C4C7', '#3E7A84', '#214752'],
    bandColors: ['rgba(182, 232, 234, 0.25)', 'rgba(24, 66, 78, 0.30)'],
    stormColor: 'rgba(220, 250, 248, 0.28)',
  },
  e: {
    baseStops: ['#354A75', '#5C7BB3', '#8AA9DB', '#4B6799', '#2B3B61'],
    bandColors: ['rgba(196, 218, 252, 0.22)', 'rgba(32, 48, 86, 0.28)'],
    stormColor: 'rgba(218, 234, 255, 0.25)',
  },
  f: {
    baseStops: ['#3C6487', '#73A2C7', '#A9CEE8', '#5B87AD', '#325270'],
    bandColors: ['rgba(232, 246, 255, 0.26)', 'rgba(42, 74, 104, 0.24)'],
    stormColor: 'rgba(245, 252, 255, 0.32)',
  },
  g: {
    baseStops: ['#233D6E', '#4169A8', '#6B97D1', '#34558C', '#1D335C'],
    bandColors: ['rgba(165, 205, 252, 0.24)', 'rgba(20, 36, 72, 0.30)'],
    stormColor: 'rgba(204, 228, 255, 0.26)',
  },
};

export function createPlanetTextures(
  id: PlanetId,
  anisotropy: number,
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const palette = PLANET_PALETTES[id];
  const width = 512;
  const height = 256;

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = width;
  colorCanvas.height = height;
  const cCtx = colorCanvas.getContext('2d')!;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = width;
  bumpCanvas.height = height;
  const bCtx = bumpCanvas.getContext('2d')!;

  const grad = cCtx.createLinearGradient(0, 0, 0, height);
  palette.baseStops.forEach((col, i) => {
    grad.addColorStop(i / (palette.baseStops.length - 1), col);
  });
  cCtx.fillStyle = grad;
  cCtx.fillRect(0, 0, width, height);

  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, width, height);

  // Zonal atmospheric cloud bands
  for (let i = 0; i < 36; i++) {
    const y = (i / 36) * height;
    const h = 3 + Math.random() * 9;
    cCtx.fillStyle = palette.bandColors[i % palette.bandColors.length];
    cCtx.fillRect(0, y, width, h);

    const bv = i % 2 === 0 ? 152 : 108;
    bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bCtx.fillRect(0, y, width, h);
  }

  // Turbulent eddies and ovals
  for (let i = 0; i < 65; i++) {
    const x = Math.random() * width;
    const y = 24 + Math.random() * (height - 48);
    const rx = 12 + Math.random() * 38;
    const ry = 2 + Math.random() * 6;
    cCtx.fillStyle = palette.stormColor;
    cCtx.beginPath();
    cCtx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    cCtx.fill();

    bCtx.fillStyle = 'rgba(200,200,200,0.35)';
    bCtx.beginPath();
    bCtx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    bCtx.fill();
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = anisotropy;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;
  bumpMap.anisotropy = anisotropy;

  return { map, bumpMap };
}

export function createOrreryMaterials(anisotropy: number): OrreryMaterials {
  const brushedMap = createBrushedMetalRoughnessMap(anisotropy);

  const polishedBrass = new THREE.MeshPhysicalMaterial({
    color: 0xe2be64,
    metalness: 0.94,
    roughness: 0.2,
    roughnessMap: brushedMap,
    anisotropy: 0.72,
    clearcoat: 0.25,
    clearcoatRoughness: 0.18,
  });

  const antiqueBrass = new THREE.MeshPhysicalMaterial({
    color: 0xb68a38,
    metalness: 0.88,
    roughness: 0.36,
    roughnessMap: brushedMap,
    anisotropy: 0.55,
  });

  const brushedBronze = new THREE.MeshPhysicalMaterial({
    color: 0x8c6334,
    metalness: 0.86,
    roughness: 0.42,
    roughnessMap: brushedMap,
  });

  const copperTrim = new THREE.MeshPhysicalMaterial({
    color: 0xc9744d,
    metalness: 0.92,
    roughness: 0.24,
    anisotropy: 0.65,
  });

  const bluedSteel = new THREE.MeshPhysicalMaterial({
    color: 0x2f4364,
    metalness: 0.9,
    roughness: 0.22,
    clearcoat: 0.35,
  });

  // Single fixed central shaft: dark gunmetal-blued steel, matte-satin contrast against brass hubs
  const fixedShaftSteel = new THREE.MeshPhysicalMaterial({
    color: 0x252e3f,
    metalness: 0.85,
    roughness: 0.48,
    roughnessMap: brushedMap,
  });

  const obsidianPlinth = new THREE.MeshPhysicalMaterial({
    color: 0x10141f,
    metalness: 0.14,
    roughness: 0.28,
    clearcoat: 0.65,
    clearcoatRoughness: 0.16,
  });

  const silveredDial = new THREE.MeshStandardMaterial({
    map: createDialRingTexture(anisotropy),
    metalness: 0.58,
    roughness: 0.42,
  });

  const armBarBrass = new THREE.MeshPhysicalMaterial({
    color: 0xcfa349,
    metalness: 0.92,
    roughness: 0.28,
    roughnessMap: brushedMap,
    anisotropy: 0.7,
  });

  const bracketBronze = new THREE.MeshPhysicalMaterial({
    color: 0x5c4b37,
    metalness: 0.78,
    roughness: 0.48,
  });

  const layshaftGearA = new THREE.MeshPhysicalMaterial({
    color: 0xd9b35b,
    metalness: 0.93,
    roughness: 0.24,
    anisotropy: 0.65,
  });

  const layshaftGearB = new THREE.MeshPhysicalMaterial({
    color: 0xb97c46,
    metalness: 0.9,
    roughness: 0.29,
    anisotropy: 0.6,
  });

  const hubMaterials: Record<PlanetId, THREE.MeshPhysicalMaterial> = {
    b: new THREE.MeshPhysicalMaterial({ color: 0xdf9f57, metalness: 0.9, roughness: 0.26 }),
    c: new THREE.MeshPhysicalMaterial({ color: 0xd6b96e, metalness: 0.91, roughness: 0.25 }),
    d: new THREE.MeshPhysicalMaterial({ color: 0x76a8aa, metalness: 0.84, roughness: 0.31 }),
    e: new THREE.MeshPhysicalMaterial({ color: 0x708ec4, metalness: 0.84, roughness: 0.3 }),
    f: new THREE.MeshPhysicalMaterial({ color: 0x89b1d4, metalness: 0.84, roughness: 0.29 }),
    g: new THREE.MeshPhysicalMaterial({ color: 0x5c7eb8, metalness: 0.84, roughness: 0.32 }),
  };

  const allMaterials: THREE.Material[] = [
    polishedBrass,
    antiqueBrass,
    brushedBronze,
    copperTrim,
    bluedSteel,
    fixedShaftSteel,
    obsidianPlinth,
    silveredDial,
    armBarBrass,
    bracketBronze,
    layshaftGearA,
    layshaftGearB,
    ...Object.values(hubMaterials),
  ];

  return {
    polishedBrass,
    antiqueBrass,
    brushedBronze,
    copperTrim,
    bluedSteel,
    fixedShaftSteel,
    obsidianPlinth,
    silveredDial,
    armBarBrass,
    bracketBronze,
    hubMaterials,
    layshaftGearA,
    layshaftGearB,
    dispose: () => {
      brushedMap.dispose();
      silveredDial.map?.dispose();
      allMaterials.forEach((m) => m.dispose());
    },
  };
}
