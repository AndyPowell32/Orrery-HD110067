import { X } from 'lucide-react';
import {
  EPICYCLIC_STAGES,
  INTER_ARM_STAGES,
  PLANETS,
  RING_GEAR_CONFIG,
  RING_GEAR_STAGES,
  TRADITIONAL_STAGES,
  type BodyId,
  type OrreryMode,
  type PlanetId,
} from '../data/hd110067';

interface CalculationsModalProps {
  isOpen: boolean;
  onClose: () => void;
  mode: OrreryMode;
  focusTarget: BodyId;
  onSelectFocus: (id: BodyId) => void;
}

function getSleevelessStageToPlanet(planetId: PlanetId) {
  return INTER_ARM_STAGES.find((s) => s.toPlanetId === planetId);
}

function getEpicyclicStageToPlanet(planetId: PlanetId) {
  return EPICYCLIC_STAGES.find((s) => s.toPlanetId === planetId);
}

function getTraditionalStageToPlanet(planetId: PlanetId) {
  return TRADITIONAL_STAGES.find((s) => s.toPlanetId === planetId);
}

function getRingStageToPlanet(planetId: PlanetId) {
  return RING_GEAR_STAGES.find((s) => s.toPlanetId === planetId);
}

const MODE_LABELS: Record<OrreryMode, string> = {
  sleeveless: 'Sleeveless',
  epicyclic: 'Epicyclic',
  traditional: 'Traditional',
  'ring-gears': 'Ring Gears',
};

export function CalculationsModal({
  isOpen,
  onClose,
  mode,
  focusTarget,
  onSelectFocus,
}: CalculationsModalProps) {
  if (!isOpen) return null;

  const isEpicyclic = mode === 'epicyclic';
  const isTraditional = mode === 'traditional';
  const isRingGears = mode === 'ring-gears';

  const selectAndClose = (id: BodyId) => {
    onSelectFocus(id);
    onClose();
  };

  return (
    <section
      role="dialog"
      aria-modal="true"
      aria-label="Calculations and Accuracy"
      className="fixed inset-0 z-40 overflow-y-auto bg-[#06080E] text-[#EAE6DC]"
    >
      <div className="mx-auto max-w-5xl px-6 py-8 sm:py-12">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-white/10">
          <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight leading-none text-[#F3EDE0]">
            Calculations and Accuracy ({MODE_LABELS[mode]})
          </h2>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close calculations view"
            title="Close calculations (Esc)"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF37]/30 bg-[#0D111C] px-3.5 py-2 text-xs font-medium text-[#EAE6DC] transition-colors hover:border-[#E2BE64]/65 hover:text-[#F2DFAA] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#E2BE64]"
          >
            <X className="h-4 w-4 text-[#E2BE64]" />
            <span>Close</span>
          </button>
        </div>

        {/* System Summary */}
        <div className="mt-5 space-y-3 text-sm leading-relaxed text-[#9DA3B4]">
          <p>
            HD 110067 is an extrasolar planetary system, located 105 light-years from Earth in the
            constellation Coma Berenices. The six planets (b,c,d,e,f,g) orbit the host star in a
            rhythmic orbital resonance.
          </p>
          <p>
            The innermost planet orbits three times for every two times for the next planet out – a
            3:2 resonance. The 2nd and 3rd planets, and the 3rd and 4th planets also have 3:2
            resonance. The 4th and 5th planets, and the 5th and 6th planets, have 4:3 resonance.
            This results in the innermost planet completing six orbits while the outermost planet
            completes one.
          </p>
        </div>

        {/* Gear Train & Orbital Accuracy Table */}
        <div className="mt-6 overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/10 text-xs font-medium text-[#8B92A5]">
                <th className="py-3 pr-4 font-medium">Planets</th>
                <th className="py-3 px-4 font-medium">Ratio</th>
                <th className="py-3 px-4 font-medium">Gear Teeth</th>
                <th className="py-3 px-4 text-right font-medium">
                  <div>Orbit Periods (Earth Days)</div>
                  <div className="text-[11px] font-normal text-[#6F7689]">Modelled/Measured</div>
                </th>
                <th className="py-3 pl-4 text-right font-medium">Accuracy</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/6 text-sm">
              {/* Planets g -> b */}
              {[...PLANETS].reverse().map((planet) => {
                const simpleStage = getSleevelessStageToPlanet(planet.id);
                const epiStage = getEpicyclicStageToPlanet(planet.id);
                const tradStage = getTraditionalStageToPlanet(planet.id);
                const ringStage = getRingStageToPlanet(planet.id);
                const selected = focusTarget === planet.id;
                const activeStage = isEpicyclic
                  ? epiStage
                  : isTraditional
                    ? tradStage
                    : isRingGears
                      ? ringStage
                      : simpleStage;
                const planetPairLabel = activeStage
                  ? `${activeStage.fromPlanetId}:${activeStage.toPlanetId}`
                  : planet.id;
                const stageResonance = activeStage?.resonanceLabel;
                const stageStepUp = activeStage?.stepUpRatio;

                return (
                  <tr
                    key={planet.id}
                    onClick={() => selectAndClose(planet.id)}
                    className={`cursor-pointer transition-colors ${
                      selected ? 'bg-[#E2BE64]/10' : 'hover:bg-white/4'
                    }`}
                  >
                    <td className="py-3.5 pr-4 font-mono text-xs whitespace-nowrap">
                      <span
                        className={`font-semibold ${
                          selected ? 'text-[#F2DFAA]' : 'text-[#EAE6DC]'
                        }`}
                      >
                        {planetPairLabel}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs tabular-nums whitespace-nowrap text-[#D8B968]">
                      {stageResonance && stageStepUp !== undefined
                        ? `${stageResonance} (${stageStepUp.toFixed(4)}×)`
                        : '1.0000×'}
                    </td>
                    <td className="py-3.5 px-4 font-mono text-xs tabular-nums whitespace-nowrap text-[#C8C3B8]">
                      {isEpicyclic
                        ? epiStage
                          ? `${epiStage.inputSunTeeth}/${epiStage.planetLowerTeeth} · ${epiStage.planetUpperTeeth}/${epiStage.fixedSunTeeth}`
                          : ''
                        : isTraditional
                          ? tradStage
                            ? `${tradStage.fromTeeth}/${tradStage.arborInTeeth} × ${tradStage.arborOutTeeth}/${tradStage.toTeeth}`
                            : ''
                          : isRingGears
                            ? ringStage
                              ? `${ringStage.fromTeeth}/${ringStage.toTeeth} (via ${ringStage.idlerTeeth}T idler) · ${RING_GEAR_CONFIG.pinionTeeth}/${RING_GEAR_CONFIG.ringTeeth} ring`
                              : ''
                            : simpleStage
                              ? `${simpleStage.lowerHubTeeth}/${simpleStage.layshaftLowerTeeth} × ${simpleStage.layshaftUpperTeeth}/${simpleStage.upperHubTeeth}`
                              : ''}
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums whitespace-nowrap text-[#EAE6DC]">
                      <span>{planet.mechanicalPeriodDays.toFixed(3)}</span>
                      <span className="mx-1 text-[#6E7587]">/</span>
                      <span className="text-[#9AA1B2]">{planet.orbitalPeriodDays.toFixed(3)}</span>
                    </td>
                    <td className="py-3.5 pl-4 text-right font-mono text-xs tabular-nums whitespace-nowrap text-[#7FD3A8]">
                      {planet.accuracyPct.toFixed(2)}%
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Harmonic Audio Note */}
        <div className="mt-8 space-y-3 border-t border-white/10 pt-6 text-sm leading-relaxed text-[#9DA3B4]">
          <h3 className="font-display text-lg font-semibold tracking-tight text-[#F3EDE0]">
            Harmonic Tones
          </h3>
          <p>
            The orrery&apos;s musical tones match the planet&apos;s exact harmonic orbital ratios (1
            : 4/3 : 16/9 : 8/3 : 4 : 6, anchored at 220 Hz for planet g). Each planet sounds its own
            gentle note when crossing the zero line alone and combines into a fuller ringing chord
            when multiple planets align. In musical terms, the 3:2 and 4:3 ratios of HD
            110067&apos;s planets are perfect fifths and perfect fourths.
          </p>
          <p className="text-[#F2DFAA]">Max speed and max volume recommended.</p>
        </div>
      </div>
    </section>
  );
}
