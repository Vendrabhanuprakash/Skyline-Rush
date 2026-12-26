import { useRef, useState } from 'react';
import { Check, Gem, Lock, RotateCw, Sparkles, X } from 'lucide-react';
import { CHARACTER_ORDER, CHARACTERS, POWER_UPS } from '../game/data';
import type { CharacterId, PowerUpId, SaveState } from '../game/types';
import { PowerUpIcon } from './Icons';

interface ShowroomOverlayProps {
  save: SaveState;
  onSelect: (id: CharacterId) => void;
  onUnlock: (id: CharacterId) => void;
  onPreviewCharacter: (id: CharacterId) => void;
  onRotate: (deltaRad: number) => void;
  onPreviewAbility: (powerUp: PowerUpId) => void;
  onClose: () => void;
}

export function ShowroomOverlay({
  save,
  onSelect,
  onUnlock,
  onPreviewCharacter,
  onRotate,
  onPreviewAbility,
  onClose,
}: ShowroomOverlayProps) {
  const dragRef = useRef<{ x: number; id: number } | null>(null);
  const [viewedId, setViewedId] = useState<CharacterId>(save.selectedCharacter);

  const c = CHARACTERS[viewedId];
  const unlocked = save.unlockedCharacters.includes(viewedId);
  const isEquipped = save.selectedCharacter === viewedId;
  const canAfford = save.crystals >= c.unlockCost;

  const pickCourier = (id: CharacterId) => {
    setViewedId(id);
    onPreviewCharacter(id);
    if (save.unlockedCharacters.includes(id)) {
      onSelect(id);
    }
  };

  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    dragRef.current = { x: e.clientX, id: e.pointerId };
  };
  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current || dragRef.current.id !== e.pointerId) return;
    const dx = e.clientX - dragRef.current.x;
    dragRef.current.x = e.clientX;
    onRotate(dx * 0.012);
  };
  const onUp = () => {
    dragRef.current = null;
  };

  return (
    <div
      className="fixed inset-0 z-20 flex flex-col justify-between pointer-events-auto"
      onPointerDown={onDown}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
    >
      {/* Top Bar */}
      <div className="px-5 sm:px-8 pt-4 sm:pt-6 flex items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl sm:text-4xl font-extrabold text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.65)]">
            Courier Showroom
          </h2>
          <p className="text-xs sm:text-sm text-white/85 flex items-center gap-1.5 drop-shadow-[0_1px_6px_rgba(0,0,0,0.7)]">
            <RotateCw className="w-3.5 h-3.5" /> Drag anywhere to rotate 360°
          </p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 text-sm font-bold text-teal-300 tabular-nums drop-shadow-[0_2px_6px_rgba(0,0,0,0.7)]">
            <Gem className="w-4 h-4" />
            {save.crystals.toLocaleString()}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close showroom"
            className="w-11 h-11 rounded-full bg-[#0b192e]/75 hover:bg-[#0b192e] border border-white/25 flex items-center justify-center text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Right Flank Info on desktop, compact bottom sheet on mobile portrait */}
      <div className="flex-1 flex items-end justify-center sm:items-center sm:justify-end px-4 sm:px-8 pb-3 sm:pb-0 pointer-events-none">
        <div className="pointer-events-auto w-full max-w-[360px] sm:max-w-[290px] rounded-2xl bg-[#0b192e]/84 border border-white/15 p-3.5 sm:p-5 flex flex-col gap-2.5 sm:gap-3.5 shadow-2xl">
          <div className="flex items-start justify-between gap-3 sm:block">
            <div>
              <div className="text-xs font-semibold text-amber-300">{c.role}</div>
              <h3 className="font-display text-2xl sm:text-3xl font-extrabold text-white leading-none mt-0.5">{c.name}</h3>
            </div>
            <p className="hidden sm:block mt-2 text-xs text-slate-200/90 leading-relaxed">{c.tagline}</p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-1 gap-x-4 gap-y-1.5 text-xs">
            {(['speed', 'jump', 'glide', 'shield'] as const).map((stat) => (
              <div key={stat} className="flex items-center justify-between gap-2.5 sm:gap-3">
                <span className="capitalize text-slate-300 w-12">{stat}</span>
                <div className="flex-1 h-2 bg-white/12 rounded-full overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${c.stats[stat] * 20}%`, background: c.palette.accent }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-row sm:flex-col gap-2">
            <button
              type="button"
              onClick={() => onPreviewAbility(c.signaturePowerUp)}
              className="flex-1 sm:flex-none min-h-[42px] rounded-full bg-white/12 hover:bg-white/22 border border-white/20 text-white text-xs font-bold flex items-center justify-center gap-1.5 sm:gap-2 px-3 cursor-pointer transition-colors"
            >
              <PowerUpIcon id={c.signaturePowerUp} className="w-4 h-4 text-teal-300 shrink-0" />
              <span className="truncate">Preview {POWER_UPS[c.signaturePowerUp].name}</span>
            </button>

            {isEquipped ? (
              <div className="flex-1 sm:flex-none min-h-[42px] sm:min-h-[44px] rounded-full bg-amber-400/20 border border-amber-400/50 text-amber-300 text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 px-3">
                <Check className="w-4 h-4 shrink-0" /> Active
              </div>
            ) : unlocked ? (
              <button
                type="button"
                onClick={() => onSelect(viewedId)}
                className="flex-1 sm:flex-none min-h-[42px] sm:min-h-[44px] rounded-full bg-white/15 hover:bg-white/25 text-white text-xs sm:text-sm font-bold px-3 cursor-pointer"
              >
                Equip {c.name}
              </button>
            ) : (
              <button
                type="button"
                disabled={!canAfford}
                onClick={() => onUnlock(viewedId)}
                className={`flex-1 sm:flex-none min-h-[42px] sm:min-h-[44px] rounded-full text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 px-3 cursor-pointer transition-colors ${
                  canAfford
                    ? 'bg-[#f59e0b] hover:bg-[#fbbf24] text-[#0c1a30]'
                    : 'bg-white/10 text-slate-400 cursor-not-allowed'
                }`}
              >
                <Lock className="w-4 h-4 shrink-0" /> Unlock · {c.unlockCost.toLocaleString()}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Roster Selector */}
      <div className="px-3 sm:px-8 pb-4 sm:pb-7 flex justify-center">
        <div className="flex items-center gap-1.5 sm:gap-2 p-1.5 rounded-full bg-[#0b192e]/84 border border-white/15 max-w-full overflow-x-auto">
          {CHARACTER_ORDER.map((id) => {
            const ch = CHARACTERS[id];
            const isSel = id === viewedId;
            const isUnl = save.unlockedCharacters.includes(id);
            return (
              <button
                key={id}
                type="button"
                onClick={() => pickCourier(id)}
                className={`min-h-[42px] sm:min-h-[44px] px-3.5 sm:px-5 rounded-full text-xs sm:text-sm font-bold flex items-center gap-1.5 sm:gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  isSel ? 'bg-[#f59e0b] text-[#0c1a30]' : 'text-white/90 hover:bg-white/10'
                }`}
              >
                {!isUnl && <Lock className="w-3.5 h-3.5 opacity-80" />}
                {isSel && isUnl && <Sparkles className="w-3.5 h-3.5" />}
                <span>{ch.name}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
