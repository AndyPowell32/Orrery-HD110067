import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import {
  BASE_DRIVE,
  ECLIPTIC_Y,
  INITIAL_SIM_DAYS,
  PLANET_BY_ID,
  PLANETS,
  type BodyId,
  type OrreryMode,
  type PlanetId,
} from '../data/hd110067';
import { initChimeAudioUnlock, playOrbitCompletionTone } from '../audio/chime';
import {
  buildOrrery,
  computeInternalMeshedPinionRotation,
  computeMeshedRotation,
  type OrreryAssembly,
} from '../three/orreryBuilder';

export type CameraPreset = 'perspective' | 'top' | 'side';

export interface TelemetrySnapshot {
  simDays: number;
  orbits: Record<PlanetId, number>;
  flashCount: Record<PlanetId, number>;
  longitudesDeg: Record<PlanetId, number>;
}

interface OrreryViewportProps {
  mode: OrreryMode;
  isPlaying: boolean;
  speedMultiplier: number;
  focusTarget: BodyId;
  cameraPreset: CameraPreset;
  cameraTriggerId: number;
  resetTriggerId: number;
  activeFlashes: Partial<Record<PlanetId, number>>;
  onSelectBody: (id: BodyId) => void;
  onTelemetryUpdate: (snapshot: TelemetrySnapshot) => void;
}

function getPresetCamera(preset: CameraPreset): {
  pos: [number, number, number];
  target: [number, number, number];
} {
  switch (preset) {
    case 'top':
      return { pos: [0, 28.5, 0.01], target: [0, ECLIPTIC_Y - 1.2, 0] };
    case 'side':
      return { pos: [0, 3.2, 23.0], target: [0, 2.45, 0] };
    case 'perspective':
    default:
      return { pos: [0, 10.8, 24.2], target: [0, 2.35, 0] };
  }
}

// Reusable math scratch objects (zero per-frame allocations)
const _targetGoal = new THREE.Vector3();
const _camGoal = new THREE.Vector3();
const _bodyPos = new THREE.Vector3();
const _prevBodyPos = new THREE.Vector3();
const _deltaPos = new THREE.Vector3();
const _projPos = new THREE.Vector3();

export function OrreryViewport({
  mode,
  isPlaying,
  speedMultiplier,
  focusTarget,
  cameraPreset,
  cameraTriggerId,
  resetTriggerId,
  activeFlashes,
  onSelectBody,
  onTelemetryUpdate,
}: OrreryViewportProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const labelRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const orreryRef = useRef<OrreryAssembly | null>(null);
  const simDaysRef = useRef(INITIAL_SIM_DAYS);
  const [contextLost, setContextLost] = useState(false);

  const stateRef = useRef({
    mode,
    isPlaying,
    speedMultiplier,
    focusTarget,
    cameraPreset,
    cameraTriggerId,
    resetTriggerId,
    onSelectBody,
    onTelemetryUpdate,
  });
  stateRef.current = {
    mode,
    isPlaying,
    speedMultiplier,
    focusTarget,
    cameraPreset,
    cameraTriggerId,
    resetTriggerId,
    onSelectBody,
    onTelemetryUpdate,
  };

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const cleanupAudioUnlock = initChimeAudioUnlock();

    const isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x06080e);
    scene.fog = new THREE.FogExp2(0x06080e, 0.0072);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 260);
    const initCam = getPresetCamera('perspective');
    camera.position.set(...initCam.pos);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    rendererRef.current = renderer;
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setContextLost(true);
    };
    const handleContextRestored = () => {
      setContextLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    // Studio environment reflection (PMREM)
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    roomEnv.dispose();
    pmrem.dispose();

    // Balanced 3-point warm/cool studio lighting + starlight point light
    const hemiLight = new THREE.HemisphereLight(0x88b4e8, 0x18130d, 0.75);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff1d8, 1.55);
    keyLight.position.set(14, 24, 16);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.width = 2048;
    keyLight.shadow.mapSize.height = 2048;
    keyLight.shadow.camera.near = 2;
    keyLight.shadow.camera.far = 65;
    keyLight.shadow.camera.left = -16;
    keyLight.shadow.camera.right = 16;
    keyLight.shadow.camera.top = 16;
    keyLight.shadow.camera.bottom = -16;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x9fc2f0, 0.8);
    rimLight.position.set(-16, 11, -18);
    scene.add(rimLight);

    const starLight = new THREE.PointLight(0xffb85c, 68, 62, 1.4);
    starLight.position.set(0, ECLIPTIC_Y, 0);
    scene.add(starLight);

    // Instanced deep-space starfield
    const starCount = 1400;
    const starGeo = new THREE.SphereGeometry(0.11, 6, 6);
    const starMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const starField = new THREE.InstancedMesh(starGeo, starMat, starCount);
    const dummy = new THREE.Object3D();
    const tmpCol = new THREE.Color();
    const starPalette = [0xfff4e8, 0xdbe9ff, 0xffdfb8, 0xe8e8f2];

    for (let i = 0; i < starCount; i++) {
      const u = Math.random();
      const v = Math.random();
      const theta = u * 2 * Math.PI;
      const phi = Math.acos(2 * v - 1);
      const r = 58 + Math.random() * 62;
      dummy.position.set(
        r * Math.sin(phi) * Math.cos(theta),
        r * Math.cos(phi),
        r * Math.sin(phi) * Math.sin(theta),
      );
      dummy.scale.setScalar(0.45 + Math.random() * 1.15);
      dummy.updateMatrix();
      starField.setMatrixAt(i, dummy.matrix);
      tmpCol.setHex(starPalette[i % starPalette.length]);
      tmpCol.multiplyScalar(0.55 + Math.random() * 0.45);
      starField.setColorAt(i, tmpCol);
    }
    starField.instanceMatrix.needsUpdate = true;
    if (starField.instanceColor) starField.instanceColor.needsUpdate = true;
    starField.computeBoundingSphere();
    scene.add(starField);

    // Build HD 110067 mechanical orrery for active mode
    const initialOrrery = buildOrrery(
      renderer.capabilities.getMaxAnisotropy(),
      stateRef.current.mode,
    );
    orreryRef.current = initialOrrery;
    scene.add(initialOrrery.root);

    // OrbitControls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.minDistance = 2.6;
    controls.maxDistance = 54;
    controls.maxPolarAngle = Math.PI * 0.85;
    controls.target.set(...initCam.target);
    controls.update();

    let isTransitioning = false;
    let lastFocus = stateRef.current.focusTarget;
    let lastCameraTrigger = stateRef.current.cameraTriggerId;
    let lastResetTrigger = stateRef.current.resetTriggerId;
    let hasPrevBodyPos = false;

    const handleControlStart = () => {
      isTransitioning = false;
    };
    controls.addEventListener('start', handleControlStart);

    // Layer-1 Raycasting for clicking 3D star & planets
    const raycaster = new THREE.Raycaster();
    raycaster.layers.set(1);
    const pointerNdc = new THREE.Vector2();
    let pointerDownXY = { x: 0, y: 0 };
    let lastHoverTime = 0;

    const updateNdc = (clientX: number, clientY: number) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
      pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    };

    const onPointerDown = (e: PointerEvent) => {
      pointerDownXY = { x: e.clientX, y: e.clientY };
    };

    const onPointerUp = (e: PointerEvent) => {
      const orrery = orreryRef.current;
      if (!orrery) return;
      const dx = e.clientX - pointerDownXY.x;
      const dy = e.clientY - pointerDownXY.y;
      if (dx * dx + dy * dy > 36) return;
      updateNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(orrery.clickables, false);
      if (hits.length > 0) {
        const bodyId = hits[0].object.userData.bodyId as BodyId | undefined;
        if (bodyId) stateRef.current.onSelectBody(bodyId);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      const orrery = orreryRef.current;
      if (!orrery) return;
      const now = performance.now();
      if (now - lastHoverTime < 50) return;
      lastHoverTime = now;
      updateNdc(e.clientX, e.clientY);
      raycaster.setFromCamera(pointerNdc, camera);
      const hits = raycaster.intersectObjects(orrery.clickables, false);
      renderer.domElement.style.cursor = hits.length > 0 ? 'pointer' : 'grab';
    };

    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointerup', onPointerUp);
    renderer.domElement.addEventListener('pointermove', onPointerMove);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    };
    window.addEventListener('resize', onResize);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    let lastTime = performance.now();
    let lastTelemetryTime = 0;
    let frameId = 0;
    let disposed = false;

    const longitudesDeg: Record<PlanetId, number> = {
      b: 0,
      c: 0,
      d: 0,
      e: 0,
      f: 0,
      g: 0,
    };
    const orbits: Record<PlanetId, number> = {
      b: INITIAL_SIM_DAYS / PLANET_BY_ID.b.mechanicalPeriodDays,
      c: INITIAL_SIM_DAYS / PLANET_BY_ID.c.mechanicalPeriodDays,
      d: INITIAL_SIM_DAYS / PLANET_BY_ID.d.mechanicalPeriodDays,
      e: INITIAL_SIM_DAYS / PLANET_BY_ID.e.mechanicalPeriodDays,
      f: INITIAL_SIM_DAYS / PLANET_BY_ID.f.mechanicalPeriodDays,
      g: INITIAL_SIM_DAYS / PLANET_BY_ID.g.mechanicalPeriodDays,
    };
    const prevCompletedOrbits: Record<PlanetId, number> = {
      b: Math.floor(orbits.b + 1e-9),
      c: Math.floor(orbits.c + 1e-9),
      d: Math.floor(orbits.d + 1e-9),
      e: Math.floor(orbits.e + 1e-9),
      f: Math.floor(orbits.f + 1e-9),
      g: Math.floor(orbits.g + 1e-9),
    };
    const flashCount: Record<PlanetId, number> = {
      b: 0,
      c: 0,
      d: 0,
      e: 0,
      f: 0,
      g: 0,
    };

    const getBodyWorldPosition = (
      orrery: OrreryAssembly,
      id: BodyId,
      out: THREE.Vector3,
    ): boolean => {
      if (id === 'star') {
        orrery.starGroup.getWorldPosition(out);
        return true;
      }
      const p = orrery.planets.find((item) => item.config.id === id);
      if (!p) return false;
      p.planetPivot.getWorldPosition(out);
      return true;
    };

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (status === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;

      const now = performance.now();
      const dt = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      const cur = stateRef.current;
      const orrery = orreryRef.current;
      if (!orrery) return;

      // Handle reset / view preset / focus triggers
      let didReset = false;
      if (cur.resetTriggerId !== lastResetTrigger) {
        lastResetTrigger = cur.resetTriggerId;
        didReset = true;
        simDaysRef.current = INITIAL_SIM_DAYS;
        PLANETS.forEach((p) => {
          const initOrbits = INITIAL_SIM_DAYS / p.mechanicalPeriodDays;
          orbits[p.id] = initOrbits;
          prevCompletedOrbits[p.id] = Math.floor(initOrbits + 1e-9);
          flashCount[p.id] = 0;
        });
        const camCfg = getPresetCamera(cur.cameraPreset);
        _targetGoal.set(...camCfg.target);
        _camGoal.set(...camCfg.pos);
        isTransitioning = true;
        hasPrevBodyPos = false;
      }

      if (cur.cameraTriggerId !== lastCameraTrigger) {
        lastCameraTrigger = cur.cameraTriggerId;
        const camCfg = getPresetCamera(cur.cameraPreset);
        _targetGoal.set(...camCfg.target);
        _camGoal.set(...camCfg.pos);
        isTransitioning = true;
        hasPrevBodyPos = false;
      }

      if (cur.focusTarget !== lastFocus) {
        lastFocus = cur.focusTarget;
        hasPrevBodyPos = false;
        if (cur.focusTarget === 'system') {
          const camCfg = getPresetCamera(cur.cameraPreset);
          _targetGoal.set(...camCfg.target);
          _camGoal.set(...camCfg.pos);
          isTransitioning = true;
        } else if (getBodyWorldPosition(orrery, cur.focusTarget, _bodyPos)) {
          _targetGoal.copy(_bodyPos);
          const p = orrery.planets.find((item) => item.config.id === cur.focusTarget);
          const dist = p ? Math.max(3.6, p.config.visualRadius * 7.2) : 6.4;
          _camGoal.set(_bodyPos.x + dist * 0.72, _bodyPos.y + dist * 0.48, _bodyPos.z + dist * 0.85);
          isTransitioning = true;
        }
      }

      // Advance mechanical clockwork simulation
      const speed = cur.isPlaying ? cur.speedMultiplier : 0;
      simDaysRef.current += dt * speed;
      const simDays = simDaysRef.current;

      orrery.starSphere.rotation.y += dt * 0.14;

      // 1. Base drive train (Flywheel -> Layshaft 1 -> Layshaft 2 -> Planet g input)
      const line0to1 = orrery.basePositions.alpha1 + Math.PI;
      const line1to2 = orrery.basePositions.alpha2 + Math.PI;
      const flywheelTheta = -simDays * Math.PI * 2; // 1 rev/day
      orrery.flywheelGroup.rotation.y = flywheelTheta;

      const lay1Theta = computeMeshedRotation(
        flywheelTheta,
        BASE_DRIVE.stage1PinionTeeth,
        BASE_DRIVE.stage1WheelTeeth,
        line0to1,
      );
      orrery.layshaft1Group.rotation.y = lay1Theta;

      const lay2Theta = computeMeshedRotation(
        lay1Theta,
        BASE_DRIVE.stage2PinionTeeth,
        BASE_DRIVE.stage2WheelTeeth,
        line1to2,
      );
      orrery.layshaft2Group.rotation.y = lay2Theta;

      // 2. Planet arms (g -> f -> e -> d -> c -> b) via exact cascade periods
      // Each close-in sub-Neptune is tidally locked (1:1 synchronous rotation via its arm mount)
      const completedNowIds: PlanetId[] = [];
      orrery.planets.forEach((p) => {
        const id = p.config.id;
        const omega = (Math.PI * 2) / p.config.mechanicalPeriodDays;
        const angle = p.config.initialPhaseRad + simDays * omega;
        p.armGroup.rotation.y = angle;
        p.planetMesh.rotation.y = 0;
        longitudesDeg[id] = (((angle * 180) / Math.PI) % 360 + 360) % 360;

        const orbitCount = simDays / p.config.mechanicalPeriodDays;
        orbits[id] = orbitCount;
        const completed = Math.floor(orbitCount + 1e-9);
        if (completed > prevCompletedOrbits[id]) {
          prevCompletedOrbits[id] = completed;
          flashCount[id] += 1;
          completedNowIds.push(id);
        }
      });
      if (completedNowIds.length > 0) {
        playOrbitCompletionTone(completedNowIds);
      }
      const completedNow = completedNowIds.length;

      // 3A. Sleeveless fixed-axis layshafts
      orrery.stages.forEach((stage) => {
        const fromArmAngle = orrery.planetMap[stage.fromPlanetId].armGroup.rotation.y;
        stage.layshaftGroup.rotation.y = computeMeshedRotation(
          fromArmAngle,
          stage.lowerHubTeeth,
          stage.layshaftLowerTeeth,
          stage.bracketAngleRad,
        );
      });

      // 3B. Epicyclic carrier-mounted compound planetary spindles
      orrery.epicyclicStages.forEach((stage) => {
        const fromArmAngle = orrery.planetMap[stage.fromPlanetId].armGroup.rotation.y;
        const toArmAngle = orrery.planetMap[stage.toPlanetId].armGroup.rotation.y;
        stage.planetGroup.rotation.y = computeMeshedRotation(
          fromArmAngle - toArmAngle,
          stage.inputSunTeeth,
          stage.planetLowerTeeth,
          0,
        );
      });

      // 3C. Traditional sleeved lower-gearbox vertical transfer arbors
      orrery.traditionalStages.forEach((stage) => {
        const fromArmAngle = orrery.planetMap[stage.fromPlanetId].armGroup.rotation.y;
        stage.arborGroup.rotation.y = computeMeshedRotation(
          fromArmAngle + stage.fromGearLocalAngle,
          stage.fromTeeth,
          stage.arborInTeeth,
          stage.arborAngleRad,
        );
      });

      // 3D. Ring Gears mode: 6 hexagonal vertical axles + 5 base idler stages
      orrery.ringStages.forEach((stage) => {
        const fromRingAngle = orrery.planetMap[stage.fromPlanetId].armGroup.rotation.y;
        const fromAxleAngle = computeInternalMeshedPinionRotation(
          fromRingAngle,
          stage.ringTeeth,
          stage.pinionTeeth,
          stage.fromAxleAngleRad,
        );
        stage.fromAxleGroup.rotation.y = fromAxleAngle;
        stage.idlerGroup.rotation.y = computeMeshedRotation(
          fromAxleAngle,
          stage.fromTeeth,
          stage.idlerTeeth,
          stage.line1,
        );
      });
      if (orrery.ringLastAxle) {
        const lastRingAngle = orrery.planetMap[orrery.ringLastAxle.planetId].armGroup.rotation.y;
        orrery.ringLastAxle.axleGroup.rotation.y = computeInternalMeshedPinionRotation(
          lastRingAngle,
          orrery.ringLastAxle.ringTeeth,
          orrery.ringLastAxle.pinionTeeth,
          orrery.ringLastAxle.axleAngleRad,
        );
      }

      // Follow focused body smoothly
      if (cur.focusTarget !== 'system' && getBodyWorldPosition(orrery, cur.focusTarget, _bodyPos)) {
        if (isTransitioning) {
          _targetGoal.copy(_bodyPos);
        } else {
          if (hasPrevBodyPos) {
            _deltaPos.subVectors(_bodyPos, _prevBodyPos);
            controls.target.add(_deltaPos);
            camera.position.add(_deltaPos);
          }
          _prevBodyPos.copy(_bodyPos);
          hasPrevBodyPos = true;
        }
      }

      if (isTransitioning) {
        const lambda = 5.5;
        controls.target.x = THREE.MathUtils.damp(controls.target.x, _targetGoal.x, lambda, dt);
        controls.target.y = THREE.MathUtils.damp(controls.target.y, _targetGoal.y, lambda, dt);
        controls.target.z = THREE.MathUtils.damp(controls.target.z, _targetGoal.z, lambda, dt);
        camera.position.x = THREE.MathUtils.damp(camera.position.x, _camGoal.x, lambda, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, _camGoal.y, lambda, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, _camGoal.z, lambda, dt);

        if (camera.position.distanceTo(_camGoal) < 0.06 && controls.target.distanceTo(_targetGoal) < 0.04) {
          isTransitioning = false;
          if (cur.focusTarget !== 'system') {
            _prevBodyPos.copy(_targetGoal);
            hasPrevBodyPos = true;
          }
        }
      }

      controls.update();
      renderer.render(scene, camera);

      // Update projected 3D DOM labels
      const viewW = renderer.domElement.clientWidth || window.innerWidth;
      const viewH = renderer.domElement.clientHeight || window.innerHeight;

      const projectLabel = (id: string, obj: THREE.Object3D, yOffset: number) => {
        const el = labelRefs.current[id];
        if (!el) return;
        obj.getWorldPosition(_projPos);
        _projPos.y += yOffset;
        _projPos.project(camera);
        if (_projPos.z > 1 || _projPos.z < -1) {
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
          return;
        }
        const sx = (_projPos.x * 0.5 + 0.5) * viewW;
        const sy = (-_projPos.y * 0.5 + 0.5) * viewH;
        el.style.opacity = '1';
        el.style.pointerEvents = 'auto';
        el.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
      };

      orrery.planets.forEach((p) => {
        projectLabel(p.config.id, p.planetPivot, p.config.visualRadius + 0.42);
      });

      // Throttled telemetry snapshot (~10 Hz), or immediate flush when any planet completes an orbit or resets
      if (didReset || completedNow > 0 || now - lastTelemetryTime > 95) {
        lastTelemetryTime = now;
        cur.onTelemetryUpdate({
          simDays,
          orbits: { ...orbits },
          flashCount: { ...flashCount },
          longitudesDeg: { ...longitudesDeg },
        });
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    frameId = isSoftwareGl ? window.setTimeout(tick, 0) : requestAnimationFrame(tick);

    return () => {
      disposed = true;
      cleanupAudioUnlock();
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', onResize);
      controls.removeEventListener('start', handleControlStart);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointerup', onPointerUp);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      controls.dispose();
      starGeo.dispose();
      starMat.dispose();
      envRT.dispose();
      orreryRef.current?.dispose();
      orreryRef.current = null;
      sceneRef.current = null;
      rendererRef.current = null;
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Swap mechanism assembly smoothly when switching between Sleeveless and Epicyclic tabs
  useEffect(() => {
    const scene = sceneRef.current;
    const renderer = rendererRef.current;
    const prev = orreryRef.current;
    if (!scene || !renderer || !prev || prev.mode === mode) return;

    scene.remove(prev.root);
    prev.dispose();
    const next = buildOrrery(renderer.capabilities.getMaxAnisotropy(), mode);
    orreryRef.current = next;
    scene.add(next.root);
  }, [mode]);

  const labels: Array<{ id: BodyId; label: string; accent: string }> = PLANETS.map((p) => ({
    id: p.id as BodyId,
    label: p.letter,
    accent: p.accentHex,
  }));

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#06080E]">
      <div ref={mountRef} className="w-full h-full" />

      {/* Projected 3D Celestial Labels */}
      <div className="pointer-events-none fixed inset-0 z-10 transition-opacity duration-200">
        {labels.map((item) => {
          const active = focusTarget === item.id;
          const flashSeq =
            item.id !== 'star' && item.id !== 'system' ? activeFlashes[item.id] : undefined;
          const flashClass =
            flashSeq !== undefined
              ? flashSeq % 2 === 0
                ? 'animate-label-flash-a'
                : 'animate-label-flash-b'
              : '';
          return (
            <div
              key={item.id}
              ref={(el) => {
                labelRefs.current[item.id] = el;
              }}
              className="absolute top-0 left-0"
            >
              <button
                type="button"
                onClick={() => onSelectBody(item.id)}
                className={`px-2 py-0.5 text-[11px] font-medium tracking-wide whitespace-nowrap transition-colors duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-1 ${
                  active
                    ? 'bg-[#121622]/95 text-[#F2DFAA] border border-[#E2BE64]/70 focus-visible:ring-[#E2BE64]'
                    : 'bg-[#090C14]/85 text-[#D8D3C8] border border-white/15 hover:border-[#E2BE64]/50 hover:text-[#F2DFAA] focus-visible:ring-[#E2BE64]'
                } ${flashClass}`}
                style={{
                  borderRadius: '4px',
                  borderTopColor: active ? item.accent : undefined,
                }}
              >
                {item.label}
              </button>
            </div>
          );
        })}
      </div>

      {contextLost && (
        <div className="fixed inset-0 z-30 flex items-center justify-center p-6 text-center bg-[#06080E]/95">
          <div className="max-w-md border p-6 border-[#E2BE64]/30 bg-[#0B0E17] text-[#EAE6DC]">
            <h2 className="font-display text-2xl">WebGL Context Interrupted</h2>
            <p className="mt-2 text-sm text-[#9DA3B4]">
              Graphics acceleration was suspended by the browser. Reload the page or restore GPU
              access to resume the 3D mechanical orrery.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
