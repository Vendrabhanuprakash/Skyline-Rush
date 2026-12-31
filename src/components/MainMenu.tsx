import { Award, Gem, Play, Settings, SlidersHorizontal, Trophy, User } from 'lucide-react';
import { BIOMES, CHARACTERS, getActiveDailyMissions, getActiveWeeklyMissions } from '../game/data';
import type { GameScreen, SaveState } from '../game/types';

interface MainMenuProps {
  save: SaveState;
  onPlay: () => void;
  onTutorial: () => void;
  onNavigate: (screen: GameScreen) => void;
}

export function MainMenu({ save, onPlay, onTutorial, onNavigate }: MainMenuProps) {
  const char = CHARACTERS[save.selectedCharacter];
  const biome = BIOMES[save.settings.startingBiome];

  const claimableCount =
    getActiveDailyMissions(save.missions.dayKey).filter(
      (m) => (save.missions.dailyProgress[m.id] || 0) >= m.target && !save.missions.dailyClaimed[m.id],
    ).length +
    getActiveWeeklyMissions(save.missions.weekKey).filter(
      (m) => (save.missions.weeklyProgress[m.id] || 0) >= m.target && !save.missions.weeklyClaimed[m.id],
    ).length;

  return (
    <div className="sky-menu fixed inset-0 z-10 pointer-events-none flex flex-col justify-between p-4 sm:p-8">
      {/* Minimal Open Header */}
      <header className="sky-menu-header flex items-start justify-between gap-3">
        <div>
          <h1 className="sky-wordmark font-display text-3xl sm:text-5xl font-extrabold tracking-tight text-white drop-shadow-[0_4px_14px_rgba(0,0,0,0.62)] leading-none">
            Skyline Rush
          </h1>
          <div className="mt-1 text-xs sm:text-sm font-semibold text-amber-300 drop-shadow-[0_2px_8px_rgba(0,0,0,0.75)]">
            Rooftop Rally · {biome.name}
          </div>
        </div>

        <div className="sky-wallet flex items-center gap-2 sm:gap-4 text-sm sm:text-base font-extrabold tabular-nums drop-shadow-[0_2px_8px_rgba(0,0,0,0.78)]">
          <span className="inline-flex items-center gap-1.5 text-teal-300">
            <Gem className="w-4 h-4 fill-teal-300/30" />
            {save.crystals.toLocaleString()}
          </span>
          <span className="inline-flex items-center gap-1.5 text-amber-300">
            <Trophy className="w-4 h-4" />
            {save.records.highScore.toLocaleString()}
          </span>
        </div>
      </header>

      {/* Bottom Actions + Sleek Floating Dock */}
      <footer className="flex flex-col items-center gap-3.5">
        <div className="pointer-events-auto flex items-center gap-3">
          <button
            type="button"
            onClick={onPlay}
            className="sky-primary min-h-[54px] px-8 sm:px-16 rounded-full bg-[#f59e0b] hover:bg-[#fbbf24] active:scale-[0.98] text-[#0c1a30] font-display text-xl sm:text-2xl font-extrabold tracking-wide flex items-center gap-2.5 shadow-[0_10px_28px_rgba(245,158,11,0.45)] transition-all cursor-pointer whitespace-nowrap"
          >
            <Play className="w-6 h-6 fill-current" />
            Play
          </button>
          <button
            type="button"
            onClick={onTutorial}
            className="min-h-[54px] px-6 rounded-full bg-[#0b192e]/75 hover:bg-[#0b192e]/95 border border-white/25 text-white text-sm font-bold transition-colors cursor-pointer whitespace-nowrap"
          >
            Tutorial
          </button>
        </div>

        <nav
          aria-label="Game menu"
          className="sky-dock pointer-events-auto flex items-center gap-1 sm:gap-2 p-1.5 rounded-2xl bg-[#0b192e]/78 border border-white/18"
        >
          <DockBtn icon={<User className="w-4 h-4" />} label={char.name} onClick={() => onNavigate('characters')} />
          <DockBtn icon={<SlidersHorizontal className="w-4 h-4" />} label="Gear" onClick={() => onNavigate('equipment')} />
          <DockBtn
            icon={<Award className="w-4 h-4" />}
            label={claimableCount > 0 ? `Missions (${claimableCount})` : 'Missions'}
            highlight={claimableCount > 0}
            onClick={() => onNavigate('missions')}
          />
          <DockBtn icon={<Trophy className="w-4 h-4" />} label="Records" onClick={() => onNavigate('records')} />
          <DockBtn icon={<Settings className="w-4 h-4" />} label="Settings" onClick={() => onNavigate('settings')} />
        </nav>
      </footer>
    </div>
  );
}

function DockBtn({
  icon,
  label,
  highlight,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  highlight?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={`min-h-[48px] px-2 sm:px-4 rounded-xl flex flex-col sm:flex-row items-center justify-center gap-1 text-[10px] sm:text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
        highlight
          ? 'bg-[#0fb9a8] text-[#062220] hover:bg-[#14d4c1]'
          : 'text-white/90 hover:bg-white/15'
      }`}
    >
      {icon}
      <span className="max-w-[70px] truncate">{label}</span>
    </button>
  );
}
