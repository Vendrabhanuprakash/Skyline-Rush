import { useCallback, useEffect, useRef, useState } from 'react';
import { GameHUD } from './components/GameHUD';
import { LoadingScreen } from './components/LoadingScreen';
import { MainMenu } from './components/MainMenu';
import { ShowroomOverlay } from './components/ShowroomOverlay';
import {
  EquipmentModal,
  GameOverModal,
  MissionsModal,
  PauseModal,
  RecordsModal,
  SettingsModal,
} from './components/Modals';
import { audio } from './game/audio';
import { CHARACTERS, createDefaultSaveState, POWER_UPS, RIG_SKINS, TRAILS } from './game/data';
import { preloadNova } from './game/novaCharacter';
import { SkylineEngine } from './game/engine';
import { playgama } from './game/playgama';
import { applyRunToSave, loadSaveState, scheduleSaveState } from './game/storage';
import type {
  BiomeId,
  CharacterId,
  GameScreen,
  HudSnapshot,
  PlaygamaAdStatus,
  PowerUpId,
  RigSkinId,
  RunSummary,
  SaveState,
  TrailId,
} from './game/types';

const INITIAL_HUD: HudSnapshot = {
  score: 0,
  distance: 0,
  crystals: 0,
  coresDelivered: 0,
  combo: 1,
  comboTimer: 0,
  speedKmh: 76,
  biome: 'sky_gardens',
  biomeBanner: null,
  activePowerUps: [],
  abilityCooldown: 1,
  abilityReady: true,
  hasShield: false,
  callout: null,
  tutorialStep: -1,
  canRevive: true,
  pausedForAd: false,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<SkylineEngine | null>(null);
  const saveRef = useRef<SaveState>(createDefaultSaveState());
  const screenRef = useRef<GameScreen>('loading');
  const prevScreenRef = useRef<GameScreen>('menu');
  const runCountForAdsRef = useRef(0);
  const swipeStartRef = useRef<{ x: number; y: number; handled: boolean; id: number } | null>(null);

  const [loadProgress, setLoadProgress] = useState(5);
  const [loadStatus, setLoadStatus] = useState('Initializing platform bridge...');
  const [screen, setScreen] = useState<GameScreen>('loading');
  const [save, setSave] = useState<SaveState>(() => createDefaultSaveState());
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [lastSummary, setLastSummary] = useState<RunSummary | null>(null);
  const [adStatus, setAdStatus] = useState<PlaygamaAdStatus>({
    interstitialSupported: false,
    rewardedSupported: false,
    platformId: 'standalone',
    lastError: null,
  });
  const [adBusy, setAdBusy] = useState(false);
  const [adMessage, setAdMessage] = useState<string | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const setScreenSynced = useCallback((next: GameScreen) => {
    prevScreenRef.current = screenRef.current;
    screenRef.current = next;
    setScreen(next);
  }, []);

  const commitSave = useCallback((updater: (prev: SaveState) => SaveState, immediate = false) => {
    const next = updater(saveRef.current);
    saveRef.current = next;
    setSave(next);
    engineRef.current?.syncSave(next);
    audio.setConfig({
      musicVolume: next.settings.musicVolume,
      sfxVolume: next.settings.sfxVolume,
      musicMuted: next.settings.musicMuted,
      sfxMuted: next.settings.sfxMuted,
    });
    scheduleSaveState(next, immediate);
    return next;
  }, []);

  // Boot sequence: Playgama Bridge -> Storage -> 3D Engine -> Ready
  useEffect(() => {
    let cancelled = false;
    let engineInstance: SkylineEngine | null = null;

    const boot = async () => {
      setLoadProgress(12);
      setLoadStatus('Connecting Playgama Bridge...');
      await playgama.init((p) => {
        if (!cancelled) setLoadProgress(Math.max(12, p));
      });
      if (cancelled) return;

      setAdStatus(playgama.getAdStatus());
      audio.setExternalMuted(!playgama.isPlatformAudioEnabled());

      setLoadProgress(52);
      setLoadStatus('Loading courier profile...');
      playgama.setLoadingProgress(52);
      const loaded = await loadSaveState();
      if (cancelled) return;

      saveRef.current = loaded;
      setSave(loaded);
      audio.setConfig({
        musicVolume: loaded.settings.musicVolume,
        sfxVolume: loaded.settings.sfxVolume,
        musicMuted: loaded.settings.musicMuted,
        sfxMuted: loaded.settings.sfxMuted,
      });

      setLoadProgress(78);
      setLoadStatus('Building sky-city world...');
      playgama.setLoadingProgress(78);

      await preloadNova();
      if (cancelled) return;
      if (canvasMountRef.current) {
        engineInstance = new SkylineEngine(canvasMountRef.current, loaded, {
          onHudUpdate: (snapshot) => setHud(snapshot),
          onRunEnd: (summary) => {
            playgama.sendMessage('gameplay_stopped');
            playgama.sendMessage('level_failed');
            const { next, isNewBest, isNewDistance } = applyRunToSave(saveRef.current, summary);
            const finalSummary: RunSummary = { ...summary, isNewBest, isNewDistance };
            saveRef.current = next;
            setSave(next);
            engineRef.current?.syncSave(next);
            scheduleSaveState(next, true);
            setLastSummary(finalSummary);
            setAdMessage(null);
            setAdBusy(false);
            setScreenSynced('gameover');
            runCountForAdsRef.current += 1;
          },
          onContextLost: (lost) => setContextLost(lost),
          onFirstReady: () => {
            if (cancelled) return;
            setLoadProgress(100);
            setLoadStatus('Ready for launch');
            playgama.setLoadingProgress(100);
            playgama.sendMessage('game_ready');
            window.setTimeout(() => {
              if (!cancelled) setScreenSynced('menu');
            }, 220);
          },
        });
        engineRef.current = engineInstance;
      }
    };

    boot();

    return () => {
      cancelled = true;
      engineInstance?.dispose();
      engineRef.current = null;
      audio.stopMusic();
    };
  }, [setScreenSynced]);

  // Platform lifecycle events: pause, audio, ad focus, browser tab switching
  useEffect(() => {
    const syncExternalPause = (paused: boolean, forAd = false) => {
      audio.setExternalMuted(paused || !playgama.isPlatformAudioEnabled() || document.hidden);
      if (paused && screenRef.current === 'playing') {
        engineRef.current?.setPaused(true, forAd);
        if (!forAd) {
          setScreenSynced('paused');
          playgama.sendMessage('level_paused');
        }
      } else if (!paused && forAd && screenRef.current === 'playing') {
        engineRef.current?.setPaused(false, false);
      }
    };

    const unPause = playgama.onPauseChange((p) => syncExternalPause(p, false));
    const unAudio = playgama.onAudioChange((enabled) => {
      audio.setExternalMuted(!enabled || document.hidden || playgama.isAdActive());
    });
    const unAd = playgama.onAdActiveChange((active) => {
      audio.setExternalMuted(active || document.hidden || !playgama.isPlatformAudioEnabled());
      if (active) syncExternalPause(true, true);
      else syncExternalPause(false, true);
    });

    const onVisibility = () => {
      if (document.hidden) {
        audio.setExternalMuted(true);
        if (screenRef.current === 'playing') {
          engineRef.current?.setPaused(true, false);
          setScreenSynced('paused');
          playgama.sendMessage('level_paused');
        }
      } else {
        audio.setExternalMuted(!playgama.isPlatformAudioEnabled() || playgama.isAdActive());
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      unPause();
      unAudio();
      unAd();
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [setScreenSynced]);

  // Start / Restart helpers
  const startGame = useCallback(
    async (withTutorial = false, considerInterstitial = false) => {
      audio.unlock();
      audio.playClick();
      if (considerInterstitial && runCountForAdsRef.current > 0 && runCountForAdsRef.current % 2 === 0) {
        setAdBusy(true);
        await playgama.showInterstitial('game_over');
        setAdBusy(false);
      }
      setAdMessage(null);
      setLastSummary(null);
      engineRef.current?.startRun(withTutorial);
      setScreenSynced('playing');
      playgama.sendMessage('level_started');
      playgama.sendMessage('gameplay_started');
    },
    [setScreenSynced],
  );

  const handlePlay = useCallback(() => {
    const firstTime = !saveRef.current.settings.tutorialCompleted;
    if (firstTime) {
      commitSave((p) => ({ ...p, settings: { ...p.settings, tutorialCompleted: true } }), true);
    }
    startGame(firstTime, false);
  }, [commitSave, startGame]);

  const handlePauseToggle = useCallback(() => {
    if (screenRef.current === 'playing') {
      engineRef.current?.setPaused(true, false);
      setScreenSynced('paused');
      playgama.sendMessage('level_paused');
      playgama.sendMessage('gameplay_stopped');
    } else if (screenRef.current === 'paused') {
      engineRef.current?.setPaused(false, false);
      setScreenSynced('playing');
      playgama.sendMessage('level_resumed');
      playgama.sendMessage('gameplay_started');
    }
  }, [setScreenSynced]);

  const goMenu = useCallback(() => {
    audio.playClick();
    audio.stopMusic();
    engineRef.current?.setMode('menu');
    setScreenSynced('menu');
    playgama.sendMessage('gameplay_stopped');
  }, [setScreenSynced]);

  const openModal = useCallback(
    (target: GameScreen) => {
      audio.unlock();
      audio.playClick();
      if (target === 'characters' || target === 'equipment') {
        engineRef.current?.setMode('showcase');
      }
      setScreenSynced(target);
    },
    [setScreenSynced],
  );

  const closeModal = useCallback(() => {
    audio.playClick();
    if (prevScreenRef.current === 'paused' && screenRef.current === 'settings') {
      setScreenSynced('paused');
    } else {
      engineRef.current?.previewShowcaseCharacter(saveRef.current.selectedCharacter);
      engineRef.current?.setMode('menu');
      setScreenSynced('menu');
    }
  }, [setScreenSynced]);

  // Keyboard Controls
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const code = e.code;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
        e.preventDefault();
      }
      if (code === 'Escape') {
        if (screenRef.current === 'playing' || screenRef.current === 'paused') {
          handlePauseToggle();
        } else if (['characters', 'equipment', 'missions', 'records', 'settings'].includes(screenRef.current)) {
          closeModal();
        }
        return;
      }
      if (screenRef.current !== 'playing' || e.repeat) return;

      if (code === 'ArrowLeft' || code === 'KeyA') engineRef.current?.moveLeft();
      else if (code === 'ArrowRight' || code === 'KeyD') engineRef.current?.moveRight();
      else if (code === 'Space' || code === 'ArrowUp' || code === 'KeyW') engineRef.current?.jump(true);
      else if (code === 'ArrowDown' || code === 'KeyS') engineRef.current?.slide();
      else if (code === 'KeyE') engineRef.current?.triggerAbility();
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        engineRef.current?.jump(false);
      }
    };

    window.addEventListener('keydown', onKeyDown, { passive: false });
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [closeModal, handlePauseToggle]);

  // Mobile Touch / Swipe Gesture Controls (duplicate-input safe)
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (screenRef.current !== 'playing') return;
    if ((e.target as HTMLElement).closest('button')) return;
    swipeStartRef.current = { x: e.clientX, y: e.clientY, handled: false, id: e.pointerId };
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const start = swipeStartRef.current;
    if (!start || start.handled || start.id !== e.pointerId || screenRef.current !== 'playing') return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    const thresh = 26;
    if (Math.abs(dx) < thresh && Math.abs(dy) < thresh) return;
    start.handled = true;

    if (Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0) engineRef.current?.moveLeft();
      else engineRef.current?.moveRight();
    } else if (dy < 0) {
      engineRef.current?.jump(true);
    } else {
      engineRef.current?.slide();
    }
  };

  const onPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (swipeStartRef.current?.id === e.pointerId) {
      swipeStartRef.current = null;
      engineRef.current?.jump(false);
    }
  };

  // Rewarded ad handlers (strictly honest — never simulate reward!)
  const handleRewardRevive = async () => {
    if (adBusy || !lastSummary || lastSummary.reviveUsed) return;
    setAdBusy(true);
    setAdMessage('Loading video...');
    const res = await playgama.showRewarded('revive');
    setAdBusy(false);
    if (res.rewarded) {
      setAdMessage(null);
      engineRef.current?.reviveRun();
      setScreenSynced('playing');
      playgama.sendMessage('gameplay_started');
    } else {
      setAdMessage(res.error ?? 'Video closed before completion.');
    }
  };

  const handleRewardDouble = async () => {
    if (adBusy || !lastSummary || lastSummary.bonusDoubled) return;
    setAdBusy(true);
    setAdMessage('Loading video...');
    const res = await playgama.showRewarded('double_crystals');
    setAdBusy(false);
    if (res.rewarded) {
      const bonus = lastSummary.crystals;
      commitSave((p) => ({
        ...p,
        crystals: p.crystals + bonus,
        records: { ...p.records, totalCrystalsEarned: p.records.totalCrystalsEarned + bonus },
      }), true);
      setLastSummary({ ...lastSummary, bonusDoubled: true, crystals: lastSummary.crystals * 2 });
      audio.playAchievement();
      setAdMessage(`Bonus granted: +${bonus} crystals!`);
    } else {
      setAdMessage(res.error ?? 'Video closed before completion.');
    }
  };

  // Progression actions
  const handleSelectChar = (id: CharacterId) => {
    audio.playClick();
    commitSave((p) => ({ ...p, selectedCharacter: id }));
  };

  const handleUnlockChar = (id: CharacterId) => {
    const cost = CHARACTERS[id].unlockCost;
    if (saveRef.current.crystals < cost) return;
    audio.playAchievement();
    commitSave((p) => ({
      ...p,
      crystals: p.crystals - cost,
      unlockedCharacters: Array.from(new Set([...p.unlockedCharacters, id])),
      selectedCharacter: id,
    }), true);
  };

  const handleEquipAbility = (id: PowerUpId) => {
    audio.playClick();
    commitSave((p) => ({ ...p, equippedAbility: id }));
  };

  const handleUpgradePowerUp = (id: PowerUpId) => {
    const lvl = saveRef.current.powerUpLevels[id] || 1;
    if (lvl >= 5) return;
    const cost = POWER_UPS[id].upgradeCosts[lvl - 1];
    if (saveRef.current.crystals < cost) return;
    audio.playAchievement();
    commitSave((p) => ({
      ...p,
      crystals: p.crystals - cost,
      powerUpLevels: { ...p.powerUpLevels, [id]: lvl + 1 },
    }), true);
  };

  const handleSelectTrail = (id: TrailId) => {
    audio.playClick();
    commitSave((p) => ({ ...p, selectedTrail: id }));
  };

  const handleUnlockTrail = (id: TrailId) => {
    const cost = TRAILS.find((t) => t.id === id)?.cost ?? 0;
    if (saveRef.current.crystals < cost) return;
    audio.playAchievement();
    commitSave((p) => ({
      ...p,
      crystals: p.crystals - cost,
      unlockedTrails: Array.from(new Set([...p.unlockedTrails, id])),
      selectedTrail: id,
    }), true);
  };

  const handleSelectSkin = (id: RigSkinId) => {
    audio.playClick();
    commitSave((p) => ({ ...p, selectedRigSkin: id }));
  };

  const handleUnlockSkin = (id: RigSkinId) => {
    const cost = RIG_SKINS.find((t) => t.id === id)?.cost ?? 0;
    if (saveRef.current.crystals < cost) return;
    audio.playAchievement();
    commitSave((p) => ({
      ...p,
      crystals: p.crystals - cost,
      unlockedRigSkins: Array.from(new Set([...p.unlockedRigSkins, id])),
      selectedRigSkin: id,
    }), true);
  };

  const handleClaimMission = (period: 'daily' | 'weekly', id: string, reward: number) => {
    audio.playAchievement();
    playgama.sendMessage('player_got_achievement');
    commitSave((p) => ({
      ...p,
      crystals: p.crystals + reward,
      records: { ...p.records, totalCrystalsEarned: p.records.totalCrystalsEarned + reward },
      missions: {
        ...p.missions,
        dailyClaimed: period === 'daily' ? { ...p.missions.dailyClaimed, [id]: true } : p.missions.dailyClaimed,
        weeklyClaimed: period === 'weekly' ? { ...p.missions.weeklyClaimed, [id]: true } : p.missions.weeklyClaimed,
      },
    }), true);
  };

  const handleClaimAchievement = (id: string, reward: number) => {
    audio.playAchievement();
    playgama.sendMessage('player_got_achievement');
    commitSave((p) => ({
      ...p,
      crystals: p.crystals + reward,
      records: { ...p.records, totalCrystalsEarned: p.records.totalCrystalsEarned + reward },
      claimedAchievements: { ...p.claimedAchievements, [id]: true },
    }), true);
  };

  const handleClaimMilestone = (biome: BiomeId, reward: number) => {
    audio.playAchievement();
    playgama.sendMessage('player_got_achievement');
    commitSave((p) => ({
      ...p,
      crystals: p.crystals + reward,
      records: { ...p.records, totalCrystalsEarned: p.records.totalCrystalsEarned + reward },
      claimedMilestones: { ...p.claimedMilestones, [biome]: true },
    }), true);
  };

  return (
    <div
      className="relative w-full h-full overflow-hidden bg-[#0F2544]"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      {/* Dedicated WebGL Mount (never re-created by React re-renders) */}
      <div ref={canvasMountRef} className="absolute inset-0 w-full h-full" />

      {contextLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0c1a30]/95 p-6 text-center">
          <div className="max-w-sm">
            <h2 className="font-display text-2xl font-bold text-white">Graphics Context Interrupted</h2>
            <p className="mt-2 text-sm text-slate-300">
              Restoring WebGL rendering. If this persists, refresh the page.
            </p>
          </div>
        </div>
      )}

      {screen === 'loading' && <LoadingScreen progress={loadProgress} statusLabel={loadStatus} />}

      {screen === 'menu' && (
        <MainMenu
          save={save}
          onPlay={handlePlay}
          onTutorial={() => startGame(true, false)}
          onNavigate={openModal}
        />
      )}

      {screen === 'playing' && (
        <GameHUD
          hud={hud}
          equippedAbility={save.equippedAbility}
          onPause={handlePauseToggle}
          onAbility={() => engineRef.current?.triggerAbility()}
          onSkipTutorial={() => engineRef.current?.skipTutorial()}
        />
      )}

      {screen === 'paused' && (
        <PauseModal
          onResume={handlePauseToggle}
          onRestart={() => startGame(false, false)}
          onSettings={() => openModal('settings')}
          onMenu={goMenu}
        />
      )}

      {screen === 'gameover' && lastSummary && (
        <GameOverModal
          summary={lastSummary}
          adStatus={adStatus}
          adMessage={adMessage}
          adBusy={adBusy}
          onRestart={() => startGame(false, true)}
          onMenu={goMenu}
          onRewardRevive={handleRewardRevive}
          onRewardDouble={handleRewardDouble}
        />
      )}

      {screen === 'characters' && (
        <ShowroomOverlay
          save={save}
          onSelect={handleSelectChar}
          onUnlock={handleUnlockChar}
          onPreviewCharacter={(id) => engineRef.current?.previewShowcaseCharacter(id)}
          onRotate={(delta) => engineRef.current?.rotateShowcase(delta)}
          onPreviewAbility={(p) => engineRef.current?.previewShowcaseAbility(p)}
          onClose={closeModal}
        />
      )}

      {screen === 'equipment' && (
        <EquipmentModal
          save={save}
          onEquipAbility={handleEquipAbility}
          onUpgradePowerUp={handleUpgradePowerUp}
          onSelectTrail={handleSelectTrail}
          onUnlockTrail={handleUnlockTrail}
          onSelectSkin={handleSelectSkin}
          onUnlockSkin={handleUnlockSkin}
          onClose={closeModal}
        />
      )}

      {screen === 'missions' && (
        <MissionsModal
          save={save}
          onClaimMission={handleClaimMission}
          onClaimAchievement={handleClaimAchievement}
          onClaimMilestone={handleClaimMilestone}
          onClose={closeModal}
        />
      )}

      {screen === 'records' && <RecordsModal save={save} onClose={closeModal} />}

      {screen === 'settings' && (
        <SettingsModal
          save={save}
          adStatus={adStatus}
          onUpdate={(patch) => commitSave((p) => ({ ...p, settings: { ...p.settings, ...patch } }))}
          onReplayTutorial={() => startGame(true, false)}
          onClose={closeModal}
        />
      )}
    </div>
  );
}
