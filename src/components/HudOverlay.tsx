import { Calculator, Pause, Play } from 'lucide-react';
import { PLANET_BY_ID, PLANETS, type BodyId, type OrreryMode, type PlanetId } from '../data/hd110067';
import type { CameraPreset, TelemetrySnapshot } from './OrreryViewport';

interface HudOverlayProps {
  mode: OrreryMode;
  onChangeMode: (mode: OrreryMode) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  speedMultiplier: number;
  onChangeSpeed: (speed: number) => void;
  focusTarget: BodyId;
  cameraPreset: CameraPreset;
  onSelectCameraPreset: (preset: CameraPreset) => void;
  onOpenCalculations: () => void;
  telemetry: TelemetrySnapshot;
  activeFlashes: Partial<Record<PlanetId, number>>;
}

const MODE_TABS: Array<{ id: OrreryMode; label: string }> = [
  { id: 'traditional', label: 'Traditional' },
  { id: 'sleeveless', label: 'Sleeveless' },
  { id: 'epicyclic', label: 'Epicyclic' },
  { id: 'ring-gears', label: 'Ring Gears' },
];

const MIN_SPEED = 0.25;
const MAX_SPEED = 27;

function formatSpeedBpm(speed: number): string {
  const bpm = (speed * 60) / PLANET_BY_ID.b.mechanicalPeriodDays;
  const formatted = bpm < 2 ? bpm.toFixed(1) : String(Math.round(bpm));
  return `${formatted} BPM`;
}

function sliderToSpeed(sliderValue: number): number {
  const t = Math.min(1, Math.max(0, sliderValue / 100));
  const raw = MIN_SPEED * Math.pow(MAX_SPEED / MIN_SPEED, t);
  if (raw < 1) return Math.round(raw * 20) / 20;
  if (raw < 5) return Math.round(raw * 4) / 4;
  if (raw < 15) return Math.round(raw * 2) / 2;
  return Math.round(raw);
}

function speedToSlider(speed: number): number {
  const clamped = Math.min(MAX_SPEED, Math.max(MIN_SPEED, speed));
  return Math.round((Math.log(clamped / MIN_SPEED) / Math.log(MAX_SPEED / MIN_SPEED)) * 100);
}

const VIEW_OPTIONS: Array<{ id: CameraPreset; label: string }> = [
  { id: 'perspective', label: 'Angled' },
  { id: 'top', label: 'Top' },
  { id: 'side', label: 'Front' },
];

export function HudOverlay({
  mode,
  onChangeMode,
  isPlaying,
  onTogglePlay,
  speedMultiplier,
  onChangeSpeed,
  focusTarget,
  cameraPreset,
  onSelectCameraPreset,
  onOpenCalculations,
  telemetry,
  activeFlashes,
}: HudOverlayProps) {
  return (
    <header className="pointer-events-none fixed top-4 inset-x-5 z-20 flex flex-wrap items-start justify-between gap-3">
      {/* Top-Left Title & Per-Planet Orbit Counts */}
      <div className="select-none pt-0.5">
        <h1 className="font-display text-2xl sm:text-[28px] font-semibold tracking-tight leading-none text-[#F3EDE0]">
          Orrery - HD 110067
        </h1>
        <div className="mt-1.5 flex items-baseline gap-2 text-xs font-mono tabular-nums text-[#A7ACBA]">
          <span className="text-[#8E95A8]">Orbits:</span>
          <div className="grid grid-cols-3 gap-x-2.5 gap-y-0.5">
            {PLANETS.map((p) => {
              const count = telemetry.orbits[p.id];
              const activeFlashSeq = activeFlashes[p.id];
              const isFlashing = activeFlashSeq !== undefined;
              const displayCount = isFlashing
                ? String(Math.floor(count + 1e-9))
                : count.toFixed(2);
              return (
                <span
                  key={isFlashing ? `${p.id}-${activeFlashSeq}` : p.id}
                  className={`inline-flex h-5 items-center min-w-[5rem] whitespace-nowrap leading-none ${
                    isFlashing ? 'animate-orbit-flash' : 'text-[#A7ACBA]'
                  }`}
                >
                  {p.letter}: {displayCount}
                </span>
              );
            })}
          </div>
        </div>
      </div>

      {/* Top-Level Mechanism Mode Tabs */}
      <div className="pointer-events-auto flex items-center gap-1.5 rounded-xl border border-[#D4AF37]/25 bg-[#0A0D16]/95 px-2 py-1.5 shadow-2xl">
        <span className="pl-1 text-xs font-bold uppercase tracking-wider whitespace-nowrap text-[#F3EDE0]">
          DESIGN
        </span>
        <div
          role="tablist"
          aria-label="Design"
          className="flex items-center gap-0.5 rounded-lg border border-white/8 bg-[#06080E] p-0.5"
        >
          {MODE_TABS.map((tab) => {
            const active = mode === tab.id;
            return (
              <button
                key={tab.id}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => onChangeMode(tab.id)}
                className={`rounded-md px-3 py-1 text-xs font-semibold tracking-wide transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E2BE64] ${
                  active
                    ? 'bg-[#E2BE64] text-[#090C14]'
                    : 'text-[#A8AEBD] hover:text-[#EAE6DC]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Top-Right Control Bar */}
      <nav
        aria-label="Orrery controls"
        className="pointer-events-auto flex flex-wrap items-center gap-1.5 rounded-xl border border-[#D4AF37]/25 bg-[#0A0D16]/95 px-2 py-1.5 shadow-2xl"
      >
        {/* View Presets */}
        <div className="flex items-center gap-1.5 shrink-0">
          <span className="pl-1 text-xs font-bold uppercase tracking-wider whitespace-nowrap text-[#F3EDE0]">
            View
          </span>
          <div
            role="group"
            aria-label="View"
            className="flex items-center gap-0.5 rounded-lg border border-white/8 bg-[#06080E] p-0.5"
          >
            {VIEW_OPTIONS.map((v) => {
              const active = focusTarget === 'system' && cameraPreset === v.id;
              return (
                <button
                  key={v.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onSelectCameraPreset(v.id)}
                  className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E2BE64] ${
                    active
                      ? 'bg-[#E2BE64] text-[#090C14]'
                      : 'text-[#A8AEBD] hover:text-[#EAE6DC]'
                  }`}
                >
                  {v.label}
                </button>
              );
            })}
          </div>
        </div>

        <div aria-hidden="true" className="hidden sm:block h-5 w-px mx-0.5 bg-white/10" />

        {/* Speed Slider */}
        <div className="flex items-center gap-2 shrink-0 px-1">
          <label
            htmlFor="speed-slider"
            className="text-xs font-bold uppercase tracking-wider whitespace-nowrap text-[#F3EDE0]"
          >
            Speed
          </label>
          <input
            id="speed-slider"
            type="range"
            min={0}
            max={100}
            step={1}
            value={speedToSlider(speedMultiplier)}
            onChange={(e) => onChangeSpeed(sliderToSpeed(Number(e.target.value)))}
            aria-label="Simulation speed"
            className="speed-slider w-24 sm:w-28 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E2BE64]"
          />
          <span className="w-16 text-right text-[11px] font-mono tabular-nums whitespace-nowrap text-[#F2DFAA]">
            {formatSpeedBpm(speedMultiplier)}
          </span>
        </div>

        {/* Play / Pause (symbol only) */}
        <button
          type="button"
          onClick={onTogglePlay}
          aria-label={isPlaying ? 'Pause simulation' : 'Play simulation'}
          title={isPlaying ? 'Pause simulation (Space)' : 'Play simulation (Space)'}
          className={`inline-flex items-center justify-center rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E2BE64] ${
            isPlaying
              ? 'bg-[#E2BE64] text-[#090C14] hover:bg-[#ECCB7A]'
              : 'bg-[#1A2033] text-[#EAE6DC] hover:bg-[#232B42]'
          }`}
        >
          {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
        </button>

        <div aria-hidden="true" className="hidden sm:block h-5 w-px mx-0.5 bg-white/10" />

        {/* Calculations Modal Trigger */}
        <button
          type="button"
          onClick={onOpenCalculations}
          title="Open clockwork ratios and accuracy calculations (C)"
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/30 bg-[#101524] px-2.5 py-1.5 text-xs font-medium text-[#EAE6DC] transition-colors hover:border-[#E2BE64]/65 hover:text-[#F2DFAA] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E2BE64]"
        >
          <Calculator className="h-3.5 w-3.5 text-[#E2BE64]" />
          <span>Calculations</span>
        </button>
      </nav>
    </header>
  );
}
