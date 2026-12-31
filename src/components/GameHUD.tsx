import { Gem, Pause, Shield } from 'lucide-react';
import { POWER_UPS } from '../game/data';
import type { HudSnapshot, PowerUpId } from '../game/types';
import { PowerUpIcon } from './Icons';

interface GameHUDProps {
  hud: HudSnapshot;
  equippedAbility: PowerUpId;
  onPause: () => void;
  onAbility: () => void;
  onSkipTutorial: () => void;
}

const TUTORIAL_STEPS = [
  'Swipe left or right (A / D) to switch lanes',
  'Steer through energy crystals',
  'Swipe up (Space) to jump over hazards',
  'Swipe down (S) to slide under arches',
  'Tap Ability (E) to trigger your gear',
];

export function GameHUD({ hud, equippedAbility, onPause, onAbility, onSkipTutorial }: GameHUDProps) {
  const abilityDef = POWER_UPS[equippedAbility];
  const radius = 30;
  const circ = 2 * Math.PI * radius;
  const dashOffset = circ * (1 - Math.max(0, Math.min(1, hud.abilityCooldown)));

  return (
    <div className="sky-hud fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-3 sm:p-6">
      {/* Top Row: Open Typographic Game Counters (no bulky SaaS cards!) */}
      <div className="flex items-start justify-between gap-4">
        <div className="sky-score flex flex-col items-start">
          <div className="font-display text-4xl sm:text-5xl font-extrabold tracking-tight leading-none text-white tabular-nums drop-shadow-[0_3px_10px_rgba(0,0,0,0.65)]">
            {hud.score.toLocaleString()}
          </div>
          <div className="mt-1 flex items-center gap-3 text-sm font-bold tabular-nums drop-shadow-[0_2px_6px_rgba(0,0,0,0.75)]">
            <span className="text-white/95">{hud.distance}m</span>
            <span className="inline-flex items-center gap-1 text-teal-300">
              <Gem className="w-4 h-4 fill-teal-300/30" />
              {hud.crystals}
            </span>
            {hud.coresDelivered > 0 && (
              <span className="text-amber-300">{hud.coresDelivered} cores</span>
            )}
          </div>
        </div>

        {/* Center Combo Multiplier + Subtle District Toast */}
        <div className="flex flex-col items-center gap-2">
          {hud.combo > 1 && (
            <div className="flex items-center gap-2 drop-shadow-[0_3px_8px_rgba(0,0,0,0.7)]">
              <div className="relative w-12 h-12 flex items-center justify-center">
                <svg className="absolute inset-0 w-12 h-12 -rotate-90" viewBox="0 0 48 48">
                  <circle cx="24" cy="24" r="19" fill="rgba(10,22,42,0.55)" stroke="rgba(255,255,255,0.2)" strokeWidth="4" />
                  <circle
                    cx="24"
                    cy="24"
                    r="19"
                    fill="none"
                    stroke="#f59e0b"
                    strokeWidth="4"
                    strokeLinecap="round"
                    strokeDasharray={2 * Math.PI * 19}
                    strokeDashoffset={2 * Math.PI * 19 * (1 - hud.comboTimer)}
                  />
                </svg>
                <span className="relative font-display text-lg font-extrabold text-amber-300 tabular-nums">
                  {hud.combo}x
                </span>
              </div>
            </div>
          )}

          {hud.biomeBanner && (
            <div
              key={hud.biomeBanner}
              className="font-display text-sm sm:text-base font-bold tracking-wider text-white/95 drop-shadow-[0_2px_10px_rgba(0,0,0,0.78)] anim-fade"
            >
              {hud.biomeBanner}
            </div>
          )}
        </div>

        {/* Right: Speed / Shield / Pause Icon */}
        <div className="pointer-events-auto flex items-center gap-2.5">
          {hud.hasShield && (
            <div className="w-9 h-9 rounded-full bg-sky-500/30 border border-sky-300/70 flex items-center justify-center text-sky-200 drop-shadow-[0_2px_8px_rgba(0,0,0,0.5)]">
              <Shield className="w-4 h-4" />
            </div>
          )}
          <span className="hidden sm:inline font-display text-sm font-bold text-white/90 tabular-nums drop-shadow-[0_2px_6px_rgba(0,0,0,0.7)]">
            {hud.speedKmh} km/h
          </span>
          <button
            type="button"
            onClick={onPause}
            aria-label="Pause game"
            className="sky-pause w-11 h-11 rounded-full bg-[#0b192e]/65 hover:bg-[#0b192e]/90 border border-white/25 flex items-center justify-center text-white transition-colors cursor-pointer"
          >
            <Pause className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Compact Non-Blocking Callout */}
      <div className="flex flex-col items-center justify-center">
        {hud.callout && (
          <div
            key={hud.callout.id}
            className={`font-display font-extrabold text-lg sm:text-2xl tracking-wide drop-shadow-[0_3px_12px_rgba(0,0,0,0.75)] flex items-center gap-2 anim-callout ${
              hud.callout.tone === 'amber'
                ? 'text-amber-300'
                : hud.callout.tone === 'sky'
                  ? 'text-sky-300'
                  : hud.callout.tone === 'rose'
                    ? 'text-rose-300'
                    : 'text-teal-300'
            }`}
          >
            <span>{hud.callout.label}</span>
            <span className="text-white tabular-nums">{hud.callout.bonus}</span>
          </div>
        )}

        {hud.tutorialStep >= 0 && hud.tutorialStep < TUTORIAL_STEPS.length && (
          <div className="pointer-events-auto mt-6 rounded-full bg-[#0b192e]/82 border border-teal-300/60 px-5 py-2 flex items-center gap-3 anim-rise">
            <span className="text-xs sm:text-sm font-semibold text-white">
              {TUTORIAL_STEPS[hud.tutorialStep]}
            </span>
            <button
              type="button"
              onClick={onSkipTutorial}
              className="text-xs font-bold text-teal-300 hover:text-white underline cursor-pointer whitespace-nowrap"
            >
              Skip
            </button>
          </div>
        )}
      </div>

      {/* Bottom Row: Minimal Active Buff Bars + Radial Ability Trigger */}
      <div className="flex items-end justify-between gap-4">
        <div className="flex flex-col gap-2">
          {hud.activePowerUps.map((p) => {
            const def = POWER_UPS[p.id];
            const ratio = Math.max(0, Math.min(1, p.remaining / p.duration));
            return (
              <div key={p.id} className="flex items-center gap-2">
                <span
                  className="w-7 h-7 rounded-full flex items-center justify-center bg-[#0b192e]/75 border border-white/20"
                  style={{ color: def.color }}
                >
                  <PowerUpIcon id={p.id} className="w-4 h-4" />
                </span>
                <div className="w-28 sm:w-32 h-2 rounded-full bg-[#0b192e]/65 border border-white/20 overflow-hidden">
                  <div
                    className="h-full origin-left rounded-full"
                    style={{ backgroundColor: def.color, transform: `scaleX(${ratio})` }}
                  />
                </div>
              </div>
            );
          })}
        </div>

        {/* Sleek Radial Cooldown Ability Button */}
        <button
          type="button"
          onClick={onAbility}
          disabled={!hud.abilityReady}
          aria-label={`Activate ${abilityDef.name}`}
          className="pointer-events-auto relative w-[74px] h-[74px] rounded-full flex items-center justify-center transition-transform active:scale-95 cursor-pointer disabled:cursor-not-allowed"
        >
          <svg className="absolute inset-0 w-full h-full -rotate-90" viewBox="0 0 74 74">
            <circle
              cx="37"
              cy="37"
              r={radius}
              fill={hud.abilityReady ? 'rgba(11,25,46,0.82)' : 'rgba(11,25,46,0.52)'}
              stroke="rgba(255,255,255,0.2)"
              strokeWidth="5"
            />
            <circle
              cx="37"
              cy="37"
              r={radius}
              fill="none"
              stroke={hud.abilityReady ? '#f59e0b' : '#38bdf8'}
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray={circ}
              strokeDashoffset={dashOffset}
            />
          </svg>
          <div className={`relative z-10 flex flex-col items-center ${hud.abilityReady ? 'text-amber-300' : 'text-slate-300'}`}>
            <PowerUpIcon id={equippedAbility} className="w-6 h-6" />
            <span className="text-[10px] font-extrabold leading-none mt-0.5">
              {hud.abilityReady ? 'E' : `${Math.round(hud.abilityCooldown * 100)}%`}
            </span>
          </div>
        </button>
      </div>
    </div>
  );
}
