import { useCallback, useEffect, useRef, useState } from 'react';
import { CalculationsModal } from './components/CalculationsModal';
import { HudOverlay } from './components/HudOverlay';
import {
  OrreryViewport,
  type CameraPreset,
  type TelemetrySnapshot,
} from './components/OrreryViewport';
import {
  INITIAL_SIM_DAYS,
  PLANET_BY_ID,
  PLANETS,
  type BodyId,
  type OrreryMode,
  type PlanetId,
} from './data/hd110067';

const FLASH_DURATION_MS = 600;

export default function App() {
  const [mode, setMode] = useState<OrreryMode>('traditional');
  const [isPlaying, setIsPlaying] = useState(true);
  const [speedMultiplier, setSpeedMultiplier] = useState(1);
  const [isCalculationsOpen, setIsCalculationsOpen] = useState(false);
  const [focusTarget, setFocusTarget] = useState<BodyId>('system');
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('perspective');
  const [cameraTriggerId, setCameraTriggerId] = useState(0);
  const [resetTriggerId, setResetTriggerId] = useState(0);

  const [telemetry, setTelemetry] = useState<TelemetrySnapshot>(() => ({
    simDays: INITIAL_SIM_DAYS,
    orbits: {
      b: INITIAL_SIM_DAYS / PLANET_BY_ID.b.mechanicalPeriodDays,
      c: INITIAL_SIM_DAYS / PLANET_BY_ID.c.mechanicalPeriodDays,
      d: INITIAL_SIM_DAYS / PLANET_BY_ID.d.mechanicalPeriodDays,
      e: INITIAL_SIM_DAYS / PLANET_BY_ID.e.mechanicalPeriodDays,
      f: INITIAL_SIM_DAYS / PLANET_BY_ID.f.mechanicalPeriodDays,
      g: INITIAL_SIM_DAYS / PLANET_BY_ID.g.mechanicalPeriodDays,
    },
    flashCount: {
      b: 0,
      c: 0,
      d: 0,
      e: 0,
      f: 0,
      g: 0,
    },
    longitudesDeg: {
      b: 0,
      c: 30,
      d: 50,
      e: 63.3,
      f: 70,
      g: 75,
    },
  }));
  const [activeFlashes, setActiveFlashes] = useState<Partial<Record<PlanetId, number>>>({});
  const prevFlashCountRef = useRef<Record<PlanetId, number>>({ ...telemetry.flashCount });
  const flashTimersRef = useRef<Partial<Record<PlanetId, number>>>({});

  useEffect(() => {
    const prev = prevFlashCountRef.current;
    const next = telemetry.flashCount;
    const newlyFlashed: Partial<Record<PlanetId, number>> = {};
    const clearedIds: PlanetId[] = [];

    PLANETS.forEach(({ id }) => {
      const n = next[id];
      const p = prev[id];
      if (n > p) {
        newlyFlashed[id] = n;
        const oldTimer = flashTimersRef.current[id];
        if (oldTimer !== undefined) window.clearTimeout(oldTimer);
        flashTimersRef.current[id] = window.setTimeout(() => {
          setActiveFlashes((cur) => {
            if (cur[id] !== n) return cur;
            const copy = { ...cur };
            delete copy[id];
            return copy;
          });
        }, FLASH_DURATION_MS);
      } else if (n === 0 && p > 0) {
        const oldTimer = flashTimersRef.current[id];
        if (oldTimer !== undefined) window.clearTimeout(oldTimer);
        delete flashTimersRef.current[id];
        clearedIds.push(id);
      }
      prev[id] = n;
    });

    if (Object.keys(newlyFlashed).length > 0 || clearedIds.length > 0) {
      setActiveFlashes((cur) => {
        const updated = { ...cur, ...newlyFlashed };
        clearedIds.forEach((id) => delete updated[id]);
        return updated;
      });
    }
  }, [telemetry.flashCount]);

  useEffect(() => {
    const timers = flashTimersRef.current;
    return () => {
      Object.values(timers).forEach((t) => {
        if (t !== undefined) window.clearTimeout(t);
      });
    };
  }, []);

  const handleSelectCameraPreset = useCallback((preset: CameraPreset) => {
    setFocusTarget('system');
    setCameraPreset(preset);
    setCameraTriggerId((id) => id + 1);
  }, []);

  const handleReset = useCallback(() => {
    setFocusTarget('system');
    setCameraPreset('perspective');
    setSpeedMultiplier(1);
    setIsPlaying(true);
    setResetTriggerId((id) => id + 1);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (e.key === 'Escape') {
        setIsCalculationsOpen(false);
      } else if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (e.key === 'c' || e.key === 'C') {
        setIsCalculationsOpen((open) => !open);
      } else if (e.key === 'r' || e.key === 'R') {
        handleReset();
      } else if (e.key === '0') {
        setFocusTarget('system');
      } else if (e.key === '1') {
        setFocusTarget('star');
      } else if (e.key === '2') {
        setFocusTarget('b');
      } else if (e.key === '3') {
        setFocusTarget('c');
      } else if (e.key === '4') {
        setFocusTarget('d');
      } else if (e.key === '5') {
        setFocusTarget('e');
      } else if (e.key === '6') {
        setFocusTarget('f');
      } else if (e.key === '7') {
        setFocusTarget('g');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleReset]);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#06080E]">
      <OrreryViewport
        mode={mode}
        isPlaying={isPlaying}
        speedMultiplier={speedMultiplier}
        focusTarget={focusTarget}
        cameraPreset={cameraPreset}
        cameraTriggerId={cameraTriggerId}
        resetTriggerId={resetTriggerId}
        activeFlashes={activeFlashes}
        onSelectBody={setFocusTarget}
        onTelemetryUpdate={setTelemetry}
      />

      <HudOverlay
        mode={mode}
        onChangeMode={setMode}
        isPlaying={isPlaying}
        onTogglePlay={() => setIsPlaying((p) => !p)}
        speedMultiplier={speedMultiplier}
        onChangeSpeed={setSpeedMultiplier}
        focusTarget={focusTarget}
        cameraPreset={cameraPreset}
        onSelectCameraPreset={handleSelectCameraPreset}
        onOpenCalculations={() => setIsCalculationsOpen(true)}
        telemetry={telemetry}
        activeFlashes={activeFlashes}
      />

      <CalculationsModal
        isOpen={isCalculationsOpen}
        onClose={() => setIsCalculationsOpen(false)}
        mode={mode}
        focusTarget={focusTarget}
        onSelectFocus={setFocusTarget}
      />
    </main>
  );
}
