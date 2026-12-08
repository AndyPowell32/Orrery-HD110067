import * as THREE from 'three';

/**
 * Generates an extruded spur gear oriented horizontally in the XZ plane.
 * Tooth #0 is centered at +X (angle = 0), and local polar angle advances
 * identically to Three.js rotation.y (+X toward -Z), guaranteeing exact tooth
 * meshing phase math.
 */
export function createSpurGearGeometry(
  teeth: number,
  moduleSize: number,
  thickness: number,
  boreRadius: number,
  spokes = 4,
): THREE.BufferGeometry {
  const pitchRadius = (teeth * moduleSize) / 2;
  const addendum = moduleSize * 0.92;
  const dedendum = moduleSize * 1.12;
  const outerRadius = pitchRadius + addendum;
  const rootRadius = Math.max(boreRadius + 0.025, pitchRadius - dedendum);

  const shape = new THREE.Shape();
  const step = (Math.PI * 2) / teeth;

  for (let i = 0; i < teeth; i++) {
    const centerAngle = i * step;
    const aRootStart = centerAngle - step * 0.38;
    const aPitchLeft = centerAngle - step * 0.24;
    const aTipLeft = centerAngle - step * 0.12;
    const aTipRight = centerAngle + step * 0.12;
    const aPitchRight = centerAngle + step * 0.24;
    const aRootEnd = centerAngle + step * 0.38;
    const aValleyMid = centerAngle + step * 0.5;

    const pts: Array<[number, number]> = [
      [Math.cos(aRootStart) * rootRadius, Math.sin(aRootStart) * rootRadius],
      [Math.cos(aPitchLeft) * pitchRadius, Math.sin(aPitchLeft) * pitchRadius],
      [Math.cos(aTipLeft) * outerRadius, Math.sin(aTipLeft) * outerRadius],
      [Math.cos(aTipRight) * outerRadius, Math.sin(aTipRight) * outerRadius],
      [Math.cos(aPitchRight) * pitchRadius, Math.sin(aPitchRight) * pitchRadius],
      [Math.cos(aRootEnd) * rootRadius, Math.sin(aRootEnd) * rootRadius],
      [Math.cos(aValleyMid) * rootRadius, Math.sin(aValleyMid) * rootRadius],
    ];

    if (i === 0) {
      shape.moveTo(pts[0][0], pts[0][1]);
      for (let p = 1; p < pts.length; p++) {
        shape.lineTo(pts[p][0], pts[p][1]);
      }
    } else {
      for (let p = 0; p < pts.length; p++) {
        shape.lineTo(pts[p][0], pts[p][1]);
      }
    }
  }
  shape.closePath();

  // Central bore hole
  if (boreRadius > 0.008) {
    const bore = new THREE.Path();
    bore.absarc(0, 0, boreRadius, 0, Math.PI * 2, true);
    shape.holes.push(bore);
  }

  // Parallel-spoke lightening cutouts for larger wheels
  const rimInner = rootRadius - Math.max(0.045, moduleSize * 2.2);
  const hubOuter = boreRadius + Math.max(0.045, moduleSize * 2.0);
  const webSpan = rimInner - hubOuter;
  if (spokes > 0 && webSpan > 0.055) {
    const spokeSector = (Math.PI * 2) / spokes;
    const maxSafeHalfWidth = Math.sin((Math.PI / spokes) * 0.72) * hubOuter;
    const targetHalfWidth = Math.max(0.017, Math.min(0.028, webSpan * 0.22));
    const halfSpoke = Math.min(targetHalfWidth, maxSafeHalfWidth);

    if (halfSpoke < hubOuter * 0.95) {
      const innerOffset = Math.asin(halfSpoke / hubOuter);
      const outerOffset = Math.asin(halfSpoke / rimInner);

      if (spokeSector - 2 * innerOffset > 0.12) {
        for (let s = 0; s < spokes; s++) {
          const thetaA = s * spokeSector;
          const thetaB = (s + 1) * spokeSector;
          const aInnerStart = thetaA + innerOffset;
          const aInnerEnd = thetaB - innerOffset;
          const aOuterStart = thetaA + outerOffset;
          const aOuterEnd = thetaB - outerOffset;

          const hole = new THREE.Path();
          hole.moveTo(Math.cos(aInnerStart) * hubOuter, Math.sin(aInnerStart) * hubOuter);
          hole.absarc(0, 0, hubOuter, aInnerStart, aInnerEnd, false);
          hole.lineTo(Math.cos(aOuterEnd) * rimInner, Math.sin(aOuterEnd) * rimInner);
          hole.absarc(0, 0, rimInner, aOuterEnd, aOuterStart, true);
          hole.closePath();
          shape.holes.push(hole);
        }
      }
    }
  }

  const bevel = Math.min(0.002, moduleSize * 0.2, thickness * 0.12);
  const extrudeDepth = Math.max(0.004, thickness - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: extrudeDepth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 16,
  });

  // Center extrusion along Z, then rotate onto XZ plane so +2D-Y maps to -Z
  geo.translate(0, 0, -extrudeDepth * 0.5);
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates an extruded internal-toothed ring gear oriented horizontally in the XZ plane.
 * Tooth #0 points inward along +X (angle = 0), matching `computeInternalMeshedPinionRotation`.
 */
export function createRingGearGeometry(
  teeth: number,
  moduleSize: number,
  thickness: number,
  outerRadius: number,
): THREE.BufferGeometry {
  const pitchRadius = (teeth * moduleSize) / 2;
  const addendum = moduleSize * 0.92;
  const dedendum = moduleSize * 1.12;
  const tipRadius = pitchRadius - addendum; // innermost tooth tip
  const rootRadius = pitchRadius + dedendum; // bottom of tooth valley

  const shape = new THREE.Shape();
  shape.absarc(0, 0, Math.max(rootRadius + 0.04, outerRadius), 0, Math.PI * 2, false);

  const hole = new THREE.Path();
  const step = (Math.PI * 2) / teeth;

  // Trace internal teeth clockwise so ShapeUtils treats it as an inner cutout hole
  for (let i = 0; i < teeth; i++) {
    const centerAngle = -i * step;
    const aRootStart = centerAngle + step * 0.38;
    const aPitchLeft = centerAngle + step * 0.24;
    const aTipLeft = centerAngle + step * 0.12;
    const aTipRight = centerAngle - step * 0.12;
    const aPitchRight = centerAngle - step * 0.24;
    const aRootEnd = centerAngle - step * 0.38;
    const aValleyMid = centerAngle - step * 0.5;

    const pts: Array<[number, number]> = [
      [Math.cos(aRootStart) * rootRadius, Math.sin(aRootStart) * rootRadius],
      [Math.cos(aPitchLeft) * pitchRadius, Math.sin(aPitchLeft) * pitchRadius],
      [Math.cos(aTipLeft) * tipRadius, Math.sin(aTipLeft) * tipRadius],
      [Math.cos(aTipRight) * tipRadius, Math.sin(aTipRight) * tipRadius],
      [Math.cos(aPitchRight) * pitchRadius, Math.sin(aPitchRight) * pitchRadius],
      [Math.cos(aRootEnd) * rootRadius, Math.sin(aRootEnd) * rootRadius],
      [Math.cos(aValleyMid) * rootRadius, Math.sin(aValleyMid) * rootRadius],
    ];

    if (i === 0) {
      hole.moveTo(pts[0][0], pts[0][1]);
      for (let p = 1; p < pts.length; p++) {
        hole.lineTo(pts[p][0], pts[p][1]);
      }
    } else {
      for (let p = 0; p < pts.length; p++) {
        hole.lineTo(pts[p][0], pts[p][1]);
      }
    }
  }
  hole.closePath();
  shape.holes.push(hole);

  const bevel = Math.min(0.002, moduleSize * 0.2, thickness * 0.12);
  const extrudeDepth = Math.max(0.004, thickness - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: extrudeDepth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 24,
  });

  geo.translate(0, 0, -extrudeDepth * 0.5);
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates an open-centered annular sleeve/collar extruded along Y.
 */
export function createAnnularDrumGeometry(
  innerRadius: number,
  outerRadius: number,
  height: number,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.absarc(0, 0, outerRadius, 0, Math.PI * 2, false);
  const hole = new THREE.Path();
  hole.absarc(0, 0, innerRadius, 0, Math.PI * 2, true);
  shape.holes.push(hole);

  const bevel = 0.004;
  const extrudeDepth = Math.max(0.01, height - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: extrudeDepth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 36,
  });

  geo.translate(0, 0, -extrudeDepth * 0.5);
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}


/**
 * Generates a stationary outrigger bracket clamped around the fixed central shaft
 * at origin and reaching out to `centerDistance` along +X for the layshaft spindle.
 */
export function createClampBracketGeometry(
  centerDistance: number,
  shaftRadius: number,
  thickness: number,
): THREE.BufferGeometry {
  const clampOuter = shaftRadius + 0.065;
  const tipOuter = 0.085;
  const halfNeckInner = 0.075;
  const halfNeckOuter = 0.055;

  const shape = new THREE.Shape();
  shape.moveTo(0, clampOuter);
  shape.absarc(0, 0, clampOuter, Math.PI / 2, Math.PI * 1.5, false);
  shape.lineTo(0, -clampOuter);
  shape.quadraticCurveTo(centerDistance * 0.35, -halfNeckInner, centerDistance, -tipOuter);
  shape.absarc(centerDistance, 0, tipOuter, -Math.PI / 2, Math.PI / 2, false);
  shape.quadraticCurveTo(centerDistance * 0.35, halfNeckOuter, 0, clampOuter);
  shape.closePath();

  const shaftHole = new THREE.Path();
  shaftHole.absarc(0, 0, shaftRadius + 0.002, 0, Math.PI * 2, true);
  shape.holes.push(shaftHole);

  const layshaftHole = new THREE.Path();
  layshaftHole.absarc(centerDistance, 0, 0.036, 0, Math.PI * 2, true);
  shape.holes.push(layshaftHole);

  const bevel = 0.005;
  const depth = Math.max(0.01, thickness - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 24,
  });

  geo.translate(0, 0, -depth * 0.5);
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates a tapered, slotted horological brass planet arm extending along +X
 * from `startX` to `endX`.
 */
export function createSlottedArmGeometry(
  startX: number,
  endX: number,
  rootHalfWidth: number,
  tipHalfWidth: number,
  thickness: number,
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(startX, -rootHalfWidth);
  shape.lineTo(endX, -tipHalfWidth);
  shape.absarc(endX, 0, tipHalfWidth, -Math.PI / 2, Math.PI / 2, false);
  shape.lineTo(startX, rootHalfWidth);
  shape.closePath();

  const length = endX - startX;
  if (length > 1.6) {
    const slotStart = startX + 0.58;
    const slotEnd = endX - 0.35;
    if (slotEnd - slotStart > 0.5) {
      const slot = new THREE.Path();
      const hw0 = rootHalfWidth * 0.36;
      const hw1 = tipHalfWidth * 0.36;
      slot.moveTo(slotStart, -hw0);
      slot.lineTo(slotEnd, -hw1);
      slot.lineTo(slotEnd, hw1);
      slot.lineTo(slotStart, hw0);
      slot.closePath();
      shape.holes.push(slot);
    }
  }

  const bevel = 0.005;
  const depth = Math.max(0.01, thickness - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 16,
  });

  geo.translate(0, 0, -depth * 0.5);
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}
