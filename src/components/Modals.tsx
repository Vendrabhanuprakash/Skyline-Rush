import { useEffect, useState } from 'react';
import {
  Check,
  Film,
  Gem,
  Lock,
  Play,
  RotateCcw,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  ACHIEVEMENTS,
  BIOME_ORDER,
  BIOMES,
  CHARACTER_ORDER,
  CHARACTERS,
  getActiveDailyMissions,
  getActiveWeeklyMissions,
  POWER_UP_ORDER,
  POWER_UPS,
  RIG_SKINS,
  TRAILS,
} from '../game/data';
import type {
  BiomeId,
  CharacterId,
  GraphicsQuality,
  PlaygamaAdStatus,
  PowerUpId,
  RigSkinId,
  RunSummary,
  SaveState,
  TrailId,
} from '../game/types';
import { PowerUpIcon } from './Icons';

function Sheet({
  title,
  subtitle,
  crystals,
  onClose,
  children,
}: {
  title: string;
  subtitle?: string;
  crystals?: number;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-3 sm:p-6 bg-[#060f1d]/72 anim-fade">
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl bg-[#0e1f38] border border-white/15 shadow-2xl overflow-hidden anim-rise">
        <div className="px-5 sm:px-7 py-4 border-b border-white/10 flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white leading-tight">{title}</h2>
            {subtitle && <p className="text-xs sm:text-sm text-slate-300">{subtitle}</p>}
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {crystals !== undefined && (
              <div className="flex items-center gap-1.5 text-sm font-bold text-teal-300 tabular-nums">
                <Gem className="w-4 h-4" />
                {crystals.toLocaleString()}
              </div>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="w-10 h-10 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
        <div className="p-5 sm:p-7 panel-scroll flex-1">{children}</div>
      </div>
    </div>
  );
}

/* ========================= CHARACTERS ========================= */
export function CharactersModal({
  save,
  onSelect,
  onUnlock,
  onClose,
}: {
  save: SaveState;
  onSelect: (id: CharacterId) => void;
  onUnlock: (id: CharacterId) => void;
  onClose: () => void;
}) {
  return (
    <Sheet
      title="Couriers"
      subtitle="Select or unlock original skyline specialists. Changes preview live behind this panel."
      crystals={save.crystals}
      onClose={onClose}
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {CHARACTER_ORDER.map((id) => {
          const c = CHARACTERS[id];
          const unlocked = save.unlockedCharacters.includes(id);
          const selected = save.selectedCharacter === id;
          const canAfford = save.crystals >= c.unlockCost;
          return (
            <div
              key={id}
              className={`rounded-xl p-5 border flex flex-col gap-3 transition-colors ${
                selected ? 'bg-[#173156] border-amber-400/70' : 'bg-[#0a1628] border-white/10'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="font-display text-xl font-bold text-white">{c.name}</h3>
                  <div className="text-xs text-slate-300">
                    {c.role} · Signature: {POWER_UPS[c.signaturePowerUp].name}
                  </div>
                </div>
                <div className="flex gap-1.5 shrink-0">
                  <span className="w-4 h-4 rounded-sm border border-white/25" style={{ background: c.palette.primary }} />
                  <span className="w-4 h-4 rounded-sm border border-white/25" style={{ background: c.palette.secondary }} />
                  <span className="w-4 h-4 rounded-sm border border-white/25" style={{ background: c.palette.accent }} />
                </div>
              </div>
              <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">{c.tagline}</p>

              <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
                {(['speed', 'jump', 'glide', 'shield'] as const).map((stat) => (
                  <div key={stat} className="flex items-center justify-between gap-2">
                    <span className="capitalize text-slate-400">{stat}</span>
                    <div className="flex gap-1">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <span
                          key={n}
                          className="w-3.5 h-1.5 rounded-sm"
                          style={{ background: n <= c.stats[stat] ? c.palette.accent : 'rgba(255,255,255,0.14)' }}
                        />
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-1">
                {selected ? (
                  <div className="min-h-[42px] rounded-lg bg-amber-400/20 border border-amber-400/40 text-amber-300 text-sm font-semibold flex items-center justify-center gap-1.5">
                    <Check className="w-4 h-4" /> Selected
                  </div>
                ) : unlocked ? (
                  <button
                    type="button"
                    onClick={() => onSelect(id)}
                    className="w-full min-h-[42px] rounded-lg bg-white/10 hover:bg-white/20 text-white text-sm font-semibold transition-colors cursor-pointer"
                  >
                    Select {c.name}
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!canAfford}
                    onClick={() => onUnlock(id)}
                    className={`w-full min-h-[42px] rounded-lg text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      canAfford
                        ? 'bg-[#0fb9a8] hover:bg-[#14d4c1] text-[#062220]'
                        : 'bg-white/10 text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    <Lock className="w-4 h-4" />
                    Unlock · {c.unlockCost.toLocaleString()}
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </Sheet>
  );
}

/* ========================= EQUIPMENT ========================= */
export function EquipmentModal({
  save,
  onEquipAbility,
  onUpgradePowerUp,
  onSelectTrail,
  onUnlockTrail,
  onSelectSkin,
  onUnlockSkin,
  onClose,
}: {
  save: SaveState;
  onEquipAbility: (id: PowerUpId) => void;
  onUpgradePowerUp: (id: PowerUpId) => void;
  onSelectTrail: (id: TrailId) => void;
  onUnlockTrail: (id: TrailId) => void;
  onSelectSkin: (id: RigSkinId) => void;
  onUnlockSkin: (id: RigSkinId) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<'abilities' | 'cosmetics'>('abilities');

  return (
    <Sheet title="Gear & Upgrades" subtitle="Equip your active ability, upgrade durations, and customize rigs." crystals={save.crystals} onClose={onClose}>
      <div className="flex items-center gap-1 p-1 mb-5 bg-[#091527] rounded-lg w-fit">
        <button
          type="button"
          onClick={() => setTab('abilities')}
          className={`px-4 py-2 rounded-md text-sm font-semibold transition-colors cursor-pointer ${
            tab === 'abilities' ? 'bg-[#1a345a] text-white' : 'text-slate-300 hover:text-white'
          }`}
        >
          Power-Ups
        </button>
        <button
          type="button"
          onClick={() => setTab('cosmetics')}
          className={`px-4 py-2 rounded-md text-sm font-semibold transition-colors cursor-pointer ${
            tab === 'cosmetics' ? 'bg-[#1a345a] text-white' : 'text-slate-300 hover:text-white'
          }`}
        >
          Trails & Rig Skins
        </button>
      </div>

      {tab === 'abilities' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {POWER_UP_ORDER.map((id) => {
            const def = POWER_UPS[id];
            const lvl = save.powerUpLevels[id] || 1;
            const duration = def.baseDuration + (lvl - 1) * def.durationPerLevel;
            const equipped = save.equippedAbility === id;
            const maxLvl = lvl >= 5;
            const nextCost = maxLvl ? 0 : def.upgradeCosts[lvl - 1];
            const canAfford = save.crystals >= nextCost;

            return (
              <div key={id} className="rounded-xl p-4 bg-[#0a1628] border border-white/10 flex flex-col gap-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <div
                      className="w-10 h-10 rounded-lg flex items-center justify-center bg-white/10"
                      style={{ color: def.color }}
                    >
                      <PowerUpIcon id={id} className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-display text-lg font-bold text-white leading-tight">{def.name}</h3>
                      <div className="text-xs text-slate-300 tabular-nums">
                        Level {lvl}/5 · {duration.toFixed(1)}s duration
                      </div>
                    </div>
                  </div>
                </div>
                <p className="text-xs text-slate-300">{def.shortDesc}</p>
                <div className="flex items-center gap-2 mt-auto">
                  <button
                    type="button"
                    onClick={() => onEquipAbility(id)}
                    className={`flex-1 min-h-[40px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      equipped
                        ? 'bg-amber-400/20 border border-amber-400/50 text-amber-300'
                        : 'bg-white/10 hover:bg-white/20 text-white'
                    }`}
                  >
                    {equipped ? 'Equipped (E)' : 'Equip'}
                  </button>
                  <button
                    type="button"
                    disabled={maxLvl || !canAfford}
                    onClick={() => onUpgradePowerUp(id)}
                    className={`flex-1 min-h-[40px] rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      maxLvl
                        ? 'bg-white/5 text-slate-400 cursor-not-allowed'
                        : canAfford
                          ? 'bg-[#0fb9a8] hover:bg-[#14d4c1] text-[#062220]'
                          : 'bg-white/10 text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    {maxLvl ? 'Max level' : `Upgrade · ${nextCost}`}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="flex flex-col gap-6">
          <div>
            <h3 className="font-display text-lg font-bold text-white mb-3">Movement Trails</h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {TRAILS.map((tr) => {
                const unlocked = save.unlockedTrails.includes(tr.id);
                const selected = save.selectedTrail === tr.id;
                return (
                  <button
                    key={tr.id}
                    type="button"
                    disabled={!unlocked && save.crystals < tr.cost}
                    onClick={() => (unlocked ? onSelectTrail(tr.id) : onUnlockTrail(tr.id))}
                    className={`p-3.5 rounded-xl border text-left flex flex-col gap-2 transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#173156] border-amber-400/70'
                        : 'bg-[#0a1628] border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div
                      className="h-3 w-full rounded-full"
                      style={{ background: `linear-gradient(90deg, ${tr.primaryColor}, ${tr.accentColor})` }}
                    />
                    <div className="text-sm font-semibold text-white">{tr.name}</div>
                    <div className="text-xs text-slate-300">
                      {selected ? 'Equipped' : unlocked ? 'Tap to equip' : `${tr.cost} crystals`}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <h3 className="font-display text-lg font-bold text-white mb-3">Courier Rig Finishes</h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {RIG_SKINS.map((sk) => {
                const unlocked = save.unlockedRigSkins.includes(sk.id);
                const selected = save.selectedRigSkin === sk.id;
                return (
                  <button
                    key={sk.id}
                    type="button"
                    disabled={!unlocked && save.crystals < sk.cost}
                    onClick={() => (unlocked ? onSelectSkin(sk.id) : onUnlockSkin(sk.id))}
                    className={`p-3.5 rounded-xl border text-left flex flex-col gap-2 transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#173156] border-amber-400/70'
                        : 'bg-[#0a1628] border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div className="flex gap-1.5">
                      <span className="h-6 flex-1 rounded border border-white/20" style={{ background: sk.primaryColor }} />
                      <span className="h-6 w-8 rounded border border-white/20" style={{ background: sk.accentColor }} />
                    </div>
                    <div className="text-sm font-semibold text-white">{sk.name}</div>
                    <div className="text-xs text-slate-300">
                      {selected ? 'Equipped' : unlocked ? 'Tap to equip' : `${sk.cost} crystals`}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </Sheet>
  );
}

/* ========================= MISSIONS & ACHIEVEMENTS ========================= */
export function MissionsModal({
  save,
  onClaimMission,
  onClaimAchievement,
  onClaimMilestone,
  onClose,
}: {
  save: SaveState;
  onClaimMission: (period: 'daily' | 'weekly', id: string, reward: number) => void;
  onClaimAchievement: (id: string, reward: number) => void;
  onClaimMilestone: (biome: BiomeId, reward: number) => void;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<'daily' | 'weekly' | 'achievements' | 'milestones'>('daily');
  const daily = getActiveDailyMissions(save.missions.dayKey);
  const weekly = getActiveWeeklyMissions(save.missions.weekKey);

  const getAchProgress = (ach: (typeof ACHIEVEMENTS)[number]) => {
    switch (ach.metric) {
      case 'runs': return save.records.totalRuns;
      case 'distance': return save.records.totalDistance;
      case 'crystals': return save.records.totalCrystalsEarned;
      case 'cores': return save.records.totalDeliveries;
      case 'near_miss': return save.records.totalNearMisses;
      case 'wall_runs': return save.records.totalWallRuns;
      case 'biome_reach': return ach.biomeTarget && (save.records.bestBiomeDistances[ach.biomeTarget] || 0) > 0 ? 1 : 0;
      default: return 0;
    }
  };

  return (
    <Sheet title="Missions" subtitle="Complete daily runs, weekly targets, and skyline milestones." crystals={save.crystals} onClose={onClose}>
      <div className="flex flex-wrap items-center gap-1 p-1 mb-5 bg-[#091527] rounded-lg w-fit">
        {(['daily', 'weekly', 'achievements', 'milestones'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTab(t)}
            className={`px-3.5 py-2 rounded-md text-xs sm:text-sm font-semibold capitalize transition-colors cursor-pointer ${
              tab === t ? 'bg-[#1a345a] text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {(tab === 'daily' || tab === 'weekly') && (
        <div className="flex flex-col gap-3">
          {(tab === 'daily' ? daily : weekly).map((m) => {
            const prog = tab === 'daily' ? save.missions.dailyProgress[m.id] || 0 : save.missions.weeklyProgress[m.id] || 0;
            const claimed = tab === 'daily' ? save.missions.dailyClaimed[m.id] : save.missions.weeklyClaimed[m.id];
            const done = prog >= m.target;
            const pct = Math.min(1, prog / m.target);

            return (
              <div key={m.id} className="rounded-xl p-4 bg-[#0a1628] border border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex-1">
                  <div className="font-semibold text-white">{m.title}</div>
                  <div className="mt-1.5 flex items-center gap-3">
                    <div className="flex-1 max-w-xs h-2 bg-white/10 rounded-full overflow-hidden">
                      <div className="h-full bg-[#0fb9a8] origin-left" style={{ transform: `scaleX(${pct})` }} />
                    </div>
                    <span className="text-xs text-slate-300 tabular-nums">
                      {Math.min(prog, m.target)} / {m.target}
                    </span>
                  </div>
                </div>
                {claimed ? (
                  <span className="text-xs font-semibold text-slate-400">Claimed</span>
                ) : done ? (
                  <button
                    type="button"
                    onClick={() => onClaimMission(tab, m.id, m.reward)}
                    className="min-h-[40px] px-5 rounded-lg bg-[#f59e0b] hover:bg-[#fbbf24] text-[#0c1a30] text-sm font-bold cursor-pointer whitespace-nowrap"
                  >
                    Claim +{m.reward}
                  </button>
                ) : (
                  <span className="text-xs font-semibold text-teal-300 tabular-nums">Reward: {m.reward}</span>
                )}
              </div>
            );
          })}
        </div>
      )}

      {tab === 'achievements' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {ACHIEVEMENTS.map((ach) => {
            const prog = Math.min(ach.target, getAchProgress(ach));
            const done = prog >= ach.target;
            const claimed = Boolean(save.claimedAchievements[ach.id]);
            return (
              <div key={ach.id} className="rounded-xl p-4 bg-[#0a1628] border border-white/10 flex flex-col gap-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-white">{ach.title}</div>
                    <div className="text-xs text-slate-300">{ach.desc}</div>
                  </div>
                  <span className="text-xs font-semibold text-teal-300 tabular-nums shrink-0">+{ach.reward}</span>
                </div>
                <div className="flex items-center justify-between gap-3 mt-1">
                  <span className="text-xs text-slate-400 tabular-nums">
                    {prog} / {ach.target}
                  </span>
                  {claimed ? (
                    <span className="text-xs text-slate-400">Claimed</span>
                  ) : done ? (
                    <button
                      type="button"
                      onClick={() => onClaimAchievement(ach.id, ach.reward)}
                      className="px-4 py-1.5 rounded-lg bg-[#f59e0b] text-[#0c1a30] text-xs font-bold cursor-pointer"
                    >
                      Claim
                    </button>
                  ) : (
                    <span className="text-xs text-slate-500">In progress</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'milestones' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {BIOME_ORDER.map((bId) => {
            const b = BIOMES[bId];
            const best = save.records.bestBiomeDistances[bId] || 0;
            const done = best >= b.milestoneDistance;
            const claimed = Boolean(save.claimedMilestones[bId]);
            const reward = 200;
            return (
              <div key={bId} className="rounded-xl overflow-hidden bg-[#0a1628] border border-white/10 flex flex-col">
                <img
                  src={b.thumbnail}
                  alt={b.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-32 object-cover"
                />
                <div className="p-4 flex items-center justify-between gap-3">
                  <div>
                    <div className="font-display text-lg font-bold text-white">{b.name}</div>
                    <div className="text-xs text-slate-300 tabular-nums">
                      Target: {b.milestoneDistance}m · Best: {best}m
                    </div>
                  </div>
                  {claimed ? (
                    <span className="text-xs text-slate-400">Claimed</span>
                  ) : done ? (
                    <button
                      type="button"
                      onClick={() => onClaimMilestone(bId, reward)}
                      className="px-4 py-2 rounded-lg bg-[#f59e0b] text-[#0c1a30] text-xs font-bold cursor-pointer"
                    >
                      Claim +{reward}
                    </button>
                  ) : (
                    <span className="text-xs text-teal-300">+{reward}</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Sheet>
  );
}

/* ========================= RECORDS ========================= */
export function RecordsModal({ save, onClose }: { save: SaveState; onClose: () => void }) {
  const r = save.records;
  return (
    <Sheet title="Personal Records" subtitle="Lifetime skyline courier statistics saved across sessions." onClose={onClose}>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        {[
          { label: 'High Score', val: r.highScore.toLocaleString() },
          { label: 'Best Distance', val: `${r.bestDistance.toLocaleString()}m` },
          { label: 'Max Combo', val: `${r.bestCombo}x` },
          { label: 'Total Runs', val: r.totalRuns.toLocaleString() },
          { label: 'Cores Delivered', val: r.totalDeliveries.toLocaleString() },
          { label: 'Near Misses', val: r.totalNearMisses.toLocaleString() },
          { label: 'Wall Runs', val: r.totalWallRuns.toLocaleString() },
          { label: 'Crystals Earned', val: r.totalCrystalsEarned.toLocaleString() },
        ].map((item) => (
          <div key={item.label} className="rounded-xl p-4 bg-[#0a1628] border border-white/10">
            <div className="text-xs text-slate-400">{item.label}</div>
            <div className="mt-1 font-display text-2xl font-bold text-white tabular-nums">{item.val}</div>
          </div>
        ))}
      </div>

      <h3 className="font-display text-lg font-bold text-white mb-3">Districts Reached</h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {BIOME_ORDER.map((id) => {
          const b = BIOMES[id];
          const best = r.bestBiomeDistances[id] || 0;
          return (
            <div key={id} className="rounded-xl overflow-hidden bg-[#0a1628] border border-white/10 flex items-center gap-3 pr-4">
              <img src={b.thumbnail} alt={b.name} referrerPolicy="no-referrer" className="w-24 h-20 object-cover shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="font-display font-bold text-white truncate">{b.name}</div>
                <div className="text-xs text-slate-300 tabular-nums">
                  {best > 0 ? `Best run: ${best}m` : 'Not reached yet'}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </Sheet>
  );
}

/* ========================= SETTINGS ========================= */
export function SettingsModal({
  save,
  adStatus,
  onUpdate,
  onReplayTutorial,
  onClose,
}: {
  save: SaveState;
  adStatus: PlaygamaAdStatus;
  onUpdate: (patch: Partial<SaveState['settings']>) => void;
  onReplayTutorial: () => void;
  onClose: () => void;
}) {
  const s = save.settings;
  return (
    <Sheet title="Settings" subtitle="Tune audio, camera comfort, graphics quality, and starting district." onClose={onClose}>
      <div className="flex flex-col gap-6 max-w-2xl">
        {/* Audio */}
        <div className="flex flex-col gap-4 pb-5 border-b border-white/10">
          <h3 className="font-display text-lg font-bold text-white">Audio</h3>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onUpdate({ musicMuted: !s.musicMuted })}
              className="w-10 h-10 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
              aria-label="Toggle music"
            >
              {s.musicMuted ? <VolumeX className="w-5 h-5 text-slate-400" /> : <Volume2 className="w-5 h-5 text-teal-300" />}
            </button>
            <div className="flex-1">
              <div className="flex justify-between text-xs text-slate-300 mb-1">
                <span>Music Volume</span>
                <span className="tabular-nums">{s.musicMuted ? 'Muted' : `${Math.round(s.musicVolume * 100)}%`}</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={s.musicVolume}
                onChange={(e) => onUpdate({ musicVolume: Number(e.target.value), musicMuted: false })}
                className="w-full accent-[#0fb9a8]"
              />
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onUpdate({ sfxMuted: !s.sfxMuted })}
              className="w-10 h-10 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
              aria-label="Toggle sound effects"
            >
              {s.sfxMuted ? <VolumeX className="w-5 h-5 text-slate-400" /> : <Volume2 className="w-5 h-5 text-amber-300" />}
            </button>
            <div className="flex-1">
              <div className="flex justify-between text-xs text-slate-300 mb-1">
                <span>Sound Effects</span>
                <span className="tabular-nums">{s.sfxMuted ? 'Muted' : `${Math.round(s.sfxVolume * 100)}%`}</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={s.sfxVolume}
                onChange={(e) => onUpdate({ sfxVolume: Number(e.target.value), sfxMuted: false })}
                className="w-full accent-[#f59e0b]"
              />
            </div>
          </div>
        </div>

        {/* Starting Biome */}
        <div className="pb-5 border-b border-white/10">
          <h3 className="font-display text-lg font-bold text-white mb-2.5">Starting District</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {BIOME_ORDER.map((id) => {
              const b = BIOMES[id];
              const active = s.startingBiome === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => onUpdate({ startingBiome: id })}
                  className={`min-h-[42px] px-3 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#1a345a] border-amber-400/70 text-white'
                      : 'bg-[#0a1628] border-white/10 text-slate-300 hover:border-white/25'
                  }`}
                >
                  {b.name}
                </button>
              );
            })}
          </div>
        </div>

        {/* Graphics & Comfort */}
        <div className="flex flex-col gap-4">
          <div>
            <h3 className="font-display text-lg font-bold text-white mb-2">Graphics Quality</h3>
            <div className="flex flex-wrap gap-2">
              {(['auto', 'high', 'balanced', 'low'] as GraphicsQuality[]).map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => onUpdate({ quality: q })}
                  className={`min-h-[40px] px-4 rounded-lg border text-xs font-semibold capitalize transition-colors cursor-pointer ${
                    s.quality === q
                      ? 'bg-[#1a345a] border-teal-400/60 text-white'
                      : 'bg-[#0a1628] border-white/10 text-slate-300 hover:border-white/25'
                  }`}
                >
                  {q}
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-center justify-between gap-4 py-2 cursor-pointer">
            <div>
              <div className="text-sm font-semibold text-white">Reduce Camera Motion</div>
              <div className="text-xs text-slate-400">Disables speed FOV widening, camera shake, and menu drift.</div>
            </div>
            <input
              type="checkbox"
              checked={s.reducedMotion}
              onChange={(e) => onUpdate({ reducedMotion: e.target.checked })}
              className="w-5 h-5 accent-[#0fb9a8]"
            />
          </label>

          <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={onReplayTutorial}
              className="min-h-[42px] px-5 rounded-lg bg-white/10 hover:bg-white/20 text-white text-sm font-semibold cursor-pointer"
            >
              Replay Tutorial
            </button>
            <div className="text-xs text-slate-400">
              Platform: {adStatus.platformId}
            </div>
          </div>
        </div>
      </div>
    </Sheet>
  );
}

/* ========================= PAUSE ========================= */
export function PauseModal({
  onResume,
  onRestart,
  onSettings,
  onMenu,
}: {
  onResume: () => void;
  onRestart: () => void;
  onSettings: () => void;
  onMenu: () => void;
}) {
  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center p-4 bg-[#060f1d]/72 anim-fade">
      <div className="w-full max-w-sm rounded-2xl bg-[#0e1f38] border border-white/15 p-6 flex flex-col gap-3 shadow-2xl anim-rise">
        <h2 className="font-display text-3xl font-bold text-white text-center mb-1">Paused</h2>
        <button
          type="button"
          onClick={onResume}
          className="min-h-[48px] rounded-lg bg-[#f59e0b] hover:bg-[#fbbf24] text-[#0c1a30] font-display text-lg font-extrabold flex items-center justify-center gap-2 cursor-pointer"
        >
          <Play className="w-5 h-5 fill-current" /> Resume
        </button>
        <button
          type="button"
          onClick={onRestart}
          className="min-h-[46px] rounded-lg bg-white/10 hover:bg-white/20 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" /> Restart Run
        </button>
        <button
          type="button"
          onClick={onSettings}
          className="min-h-[46px] rounded-lg bg-white/10 hover:bg-white/20 text-white text-sm font-semibold cursor-pointer"
        >
          Settings
        </button>
        <button
          type="button"
          onClick={onMenu}
          className="min-h-[44px] rounded-lg text-slate-300 hover:text-white text-sm font-semibold cursor-pointer"
        >
          Main Menu
        </button>
      </div>
    </div>
  );
}

/* ========================= GAME OVER ========================= */
export function GameOverModal({
  summary,
  adStatus,
  adMessage,
  adBusy,
  onRestart,
  onMenu,
  onRewardRevive,
  onRewardDouble,
}: {
  summary: RunSummary;
  adStatus: PlaygamaAdStatus;
  adMessage: string | null;
  adBusy: boolean;
  onRestart: () => void;
  onMenu: () => void;
  onRewardRevive: () => void;
  onRewardDouble: () => void;
}) {
  const [animScore, setAnimScore] = useState(0);
  const [animCrystals, setAnimCrystals] = useState(0);

  useEffect(() => {
    const start = performance.now();
    const dur = 750;
    let raf = 0;
    const step = (ts: number) => {
      const k = Math.min(1, (ts - start) / dur);
      const eased = 1 - Math.pow(1 - k, 3);
      setAnimScore(Math.round(summary.score * eased));
      setAnimCrystals(Math.round(summary.crystals * eased));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [summary.score, summary.crystals]);

  return (
    <div className="fixed inset-0 z-30 flex items-end sm:items-center justify-center sm:justify-end p-4 sm:pr-12 pointer-events-none anim-fade">
      <div className="sky-result pointer-events-auto w-full max-w-sm rounded-2xl bg-[#0b192e]/88 border border-white/18 p-5 sm:p-6 shadow-2xl flex flex-col gap-3.5 sm:gap-4 anim-rise">
        <div className="text-center">
          {summary.isNewBest && (
            <div className="inline-flex items-center gap-1.5 text-xs font-extrabold tracking-wide text-amber-300 mb-1">
              <Trophy className="w-4 h-4" /> New Personal Record!
            </div>
          )}
          <div className="sky-result-score font-display text-5xl font-extrabold text-amber-400 tabular-nums leading-none">
            {animScore.toLocaleString()}
          </div>
          <div className="mt-1.5 text-xs font-semibold text-slate-300">
            Reached {BIOMES[summary.biomeReached].name} · {summary.distance}m
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center">
          <StatBox label="Crystals" value={`+${animCrystals}`} accent="text-teal-300" />
          <StatBox label="Combo" value={`${summary.maxCombo}x`} accent="text-amber-300" />
          <StatBox label="Cores" value={String(summary.coresDelivered)} />
        </div>

        {adStatus.rewardedSupported && (
          <div className="flex flex-col gap-2">
            {!summary.reviveUsed && (
              <button
                type="button"
                disabled={adBusy}
                onClick={onRewardRevive}
                className="min-h-[42px] rounded-full bg-[#0fb9a8]/20 hover:bg-[#0fb9a8]/35 border border-teal-400/50 text-teal-200 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Film className="w-4 h-4" /> Continue with Shield
              </button>
            )}
            {!summary.bonusDoubled && summary.crystals > 0 && (
              <button
                type="button"
                disabled={adBusy}
                onClick={onRewardDouble}
                className="min-h-[42px] rounded-full bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/45 text-amber-200 text-xs font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Film className="w-4 h-4" /> Double Crystals (+{summary.crystals})
              </button>
            )}
          </div>
        )}

        {adMessage && <div className="text-center text-xs text-slate-300">{adMessage}</div>}

        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={onRestart}
            className="sky-primary min-h-[52px] rounded-full bg-[#f59e0b] hover:bg-[#fbbf24] text-[#0c1a30] font-display text-lg font-extrabold flex items-center justify-center gap-2 shadow-[0_8px_22px_rgba(245,158,11,0.38)] cursor-pointer"
          >
            <RotateCcw className="w-5 h-5" /> Run Again
          </button>
          <button
            type="button"
            onClick={onMenu}
            className="min-h-[42px] rounded-full bg-white/10 hover:bg-white/20 text-white text-sm font-semibold cursor-pointer"
          >
            Main Menu
          </button>
        </div>
      </div>
    </div>
  );
}

function StatBox({ label, value, accent = 'text-white' }: { label: string; value: string; accent?: string }) {
  return (
    <div className="rounded-xl bg-[#071120]/80 border border-white/10 px-2 py-2.5">
      <div className="text-[11px] text-slate-400">{label}</div>
      <div className={`font-display text-lg font-bold tabular-nums ${accent}`}>{value}</div>
    </div>
  );
}
