import bridge, { EVENT_NAME, INTERSTITIAL_STATE, PLATFORM_MESSAGE, REWARDED_STATE } from '@playgama/bridge';
import type { PlaygamaAdStatus } from './types';

type BoolListener = (val: boolean) => void;

/**
 * Official Playgama Bridge v2.5.3 adapter.
 * Never simulates rewarded ad completion or fake SDK success — rewards fire
 * ONLY when Playgama Bridge explicitly emits REWARDED_STATE.REWARDED.
 */
class PlaygamaService {
  private initialized = false;
  private initPromise: Promise<void> | null = null;
  private pauseListeners = new Set<BoolListener>();
  private audioListeners = new Set<BoolListener>();
  private adActiveListeners = new Set<BoolListener>();
  private lastError: string | null = null;
  private rewardedCallback: ((rewarded: boolean, error?: string) => void) | null = null;
  private rewardedEarned = false;
  private interstitialCallback: (() => void) | null = null;
  private adInProgress = false;

  async init(onProgress?: (pct: number) => void): Promise<void> {
    if (this.initialized) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      try {
        onProgress?.(10);
        await bridge.initialize({ configFilePath: './playgama-bridge-config.json' });
        this.initialized = true;

        bridge.platform.on(EVENT_NAME.PAUSE_STATE_CHANGED, (isPaused: boolean) => {
          this.pauseListeners.forEach((cb) => cb(Boolean(isPaused)));
        });

        bridge.platform.on(EVENT_NAME.AUDIO_STATE_CHANGED, (isEnabled: boolean) => {
          this.audioListeners.forEach((cb) => cb(Boolean(isEnabled)));
        });

        bridge.advertisement.on(EVENT_NAME.INTERSTITIAL_STATE_CHANGED, (state: string) => {
          if (state === INTERSTITIAL_STATE.OPENED || state === INTERSTITIAL_STATE.LOADING) {
            this.setAdActive(true);
          } else if (state === INTERSTITIAL_STATE.CLOSED || state === INTERSTITIAL_STATE.FAILED) {
            if (state === INTERSTITIAL_STATE.FAILED) {
              this.lastError = 'Interstitial unavailable right now.';
            }
            this.setAdActive(false);
            const cb = this.interstitialCallback;
            this.interstitialCallback = null;
            cb?.();
          }
        });

        bridge.advertisement.on(EVENT_NAME.REWARDED_STATE_CHANGED, (state: string) => {
          if (state === REWARDED_STATE.LOADING || state === REWARDED_STATE.OPENED) {
            this.setAdActive(true);
          } else if (state === REWARDED_STATE.REWARDED) {
            // ONLY grant reward on authentic SDK REWARDED event
            this.rewardedEarned = true;
          } else if (state === REWARDED_STATE.CLOSED) {
            this.setAdActive(false);
            const cb = this.rewardedCallback;
            const earned = this.rewardedEarned;
            this.rewardedCallback = null;
            this.rewardedEarned = false;
            cb?.(earned);
          } else if (state === REWARDED_STATE.FAILED) {
            this.lastError = 'Rewarded video could not be loaded.';
            this.setAdActive(false);
            const cb = this.rewardedCallback;
            this.rewardedCallback = null;
            this.rewardedEarned = false;
            cb?.(false, 'Rewarded video unavailable right now.');
          }
        });

        bridge.setGameLoadingProgress(40);
        onProgress?.(40);
      } catch (err) {
        this.lastError = err instanceof Error ? err.message : 'Bridge initialization failed.';
        // Still allow core game to run cleanly in standalone browsers
        this.initialized = false;
        onProgress?.(40);
      }
    })();

    return this.initPromise;
  }

  private setAdActive(active: boolean) {
    this.adInProgress = active;
    this.adActiveListeners.forEach((cb) => cb(active));
  }

  isAdActive(): boolean {
    return this.adInProgress;
  }

  isPlatformAudioEnabled(): boolean {
    if (!this.initialized) return true;
    try {
      return bridge.platform.isAudioEnabled !== false;
    } catch {
      return true;
    }
  }

  isPlatformPaused(): boolean {
    if (!this.initialized) return false;
    try {
      return Boolean(bridge.platform.isPaused);
    } catch {
      return false;
    }
  }

  getLanguage(): string {
    if (!this.initialized) return navigator.language || 'en';
    try {
      return bridge.platform.language || 'en';
    } catch {
      return 'en';
    }
  }

  setLoadingProgress(percent: number) {
    if (!this.initialized) return;
    try {
      bridge.setGameLoadingProgress(Math.max(0, Math.min(100, Math.round(percent))));
    } catch {
      // Ignore safely
    }
  }

  sendMessage(
    message:
      | 'game_ready'
      | 'gameplay_started'
      | 'gameplay_stopped'
      | 'level_started'
      | 'level_completed'
      | 'level_failed'
      | 'level_paused'
      | 'level_resumed'
      | 'player_got_achievement',
  ) {
    if (!this.initialized) return;
    try {
      const map: Record<string, string> = {
        game_ready: PLATFORM_MESSAGE.GAME_READY,
        gameplay_started: PLATFORM_MESSAGE.GAMEPLAY_STARTED,
        gameplay_stopped: PLATFORM_MESSAGE.GAMEPLAY_STOPPED,
        level_started: PLATFORM_MESSAGE.LEVEL_STARTED,
        level_completed: PLATFORM_MESSAGE.LEVEL_COMPLETED,
        level_failed: PLATFORM_MESSAGE.LEVEL_FAILED,
        level_paused: PLATFORM_MESSAGE.LEVEL_PAUSED,
        level_resumed: PLATFORM_MESSAGE.LEVEL_RESUMED,
        player_got_achievement: PLATFORM_MESSAGE.PLAYER_GOT_ACHIEVEMENT,
      };
      bridge.platform.sendMessage(map[message] ?? message).catch(() => {});
    } catch {
      // Ignore safely
    }
  }

  getAdStatus(): PlaygamaAdStatus {
    if (!this.initialized) {
      return {
        interstitialSupported: false,
        rewardedSupported: false,
        platformId: 'standalone',
        lastError: this.lastError,
      };
    }
    try {
      return {
        interstitialSupported: Boolean(bridge.advertisement.isInterstitialSupported),
        rewardedSupported: Boolean(bridge.advertisement.isRewardedSupported),
        platformId: bridge.platform.id || 'standalone',
        lastError: this.lastError,
      };
    } catch {
      return {
        interstitialSupported: false,
        rewardedSupported: false,
        platformId: 'standalone',
        lastError: this.lastError,
      };
    }
  }

  showInterstitial(placement = 'game_over'): Promise<void> {
    if (!this.initialized || !bridge.advertisement.isInterstitialSupported || this.adInProgress) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      const safetyTimer = window.setTimeout(() => {
        if (this.interstitialCallback) {
          this.interstitialCallback = null;
          this.setAdActive(false);
          resolve();
        }
      }, 15000);

      this.interstitialCallback = () => {
        window.clearTimeout(safetyTimer);
        resolve();
      };

      try {
        bridge.advertisement.showInterstitial(placement);
      } catch {
        window.clearTimeout(safetyTimer);
        this.interstitialCallback = null;
        this.setAdActive(false);
        resolve();
      }
    });
  }

  showRewarded(placement = 'double_crystals'): Promise<{ rewarded: boolean; error?: string }> {
    if (!this.initialized || !bridge.advertisement.isRewardedSupported) {
      return Promise.resolve({
        rewarded: false,
        error: 'Rewarded video ads are not available on this platform.',
      });
    }
    if (this.adInProgress) {
      return Promise.resolve({
        rewarded: false,
        error: 'Another advertisement is currently active.',
      });
    }

    return new Promise((resolve) => {
      const safetyTimer = window.setTimeout(() => {
        if (this.rewardedCallback) {
          this.rewardedCallback = null;
          this.rewardedEarned = false;
          this.setAdActive(false);
          resolve({ rewarded: false, error: 'Advertisement timed out.' });
        }
      }, 25000);

      this.rewardedEarned = false;
      this.rewardedCallback = (rewarded, error) => {
        window.clearTimeout(safetyTimer);
        resolve({ rewarded, error });
      };

      try {
        bridge.advertisement.showRewarded(placement);
      } catch {
        window.clearTimeout(safetyTimer);
        this.rewardedCallback = null;
        this.rewardedEarned = false;
        this.setAdActive(false);
        resolve({ rewarded: false, error: 'Could not start rewarded video.' });
      }
    });
  }

  async storageGet(keys: string[]): Promise<(string | null)[]> {
    if (this.initialized) {
      try {
        const res = await bridge.storage.get(keys, false);
        if (Array.isArray(res)) {
          return res.map((v) => (v === null || v === undefined ? null : typeof v === 'string' ? v : JSON.stringify(v)));
        }
      } catch {
        // Fallback below if storage API rejects in sandbox
      }
    }
    try {
      return keys.map((k) => window.localStorage.getItem(`skyline_rush_${k}`));
    } catch {
      return keys.map(() => null);
    }
  }

  async storageSet(keys: string[], values: string[]): Promise<void> {
    if (this.initialized) {
      try {
        await bridge.storage.set(keys, values);
        await bridge.storage.flush().catch(() => {});
        return;
      } catch {
        // Fallback below
      }
    }
    try {
      keys.forEach((k, i) => window.localStorage.setItem(`skyline_rush_${k}`, values[i]));
    } catch {
      // Ignore quota errors gracefully
    }
  }

  onPauseChange(cb: BoolListener) {
    this.pauseListeners.add(cb);
    return () => {
      this.pauseListeners.delete(cb);
    };
  }

  onAudioChange(cb: BoolListener) {
    this.audioListeners.add(cb);
    return () => {
      this.audioListeners.delete(cb);
    };
  }

  onAdActiveChange(cb: BoolListener) {
    this.adActiveListeners.add(cb);
    return () => {
      this.adActiveListeners.delete(cb);
    };
  }
}

export const playgama = new PlaygamaService();
