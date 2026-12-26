import { useState } from 'react';
import { MEDIA_ASSETS } from '../game/data';

interface LoadingScreenProps {
  progress: number;
  statusLabel: string;
}

export function LoadingScreen({ progress, statusLabel }: LoadingScreenProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end bg-[#0c1a30] text-white">
      {!imgFailed ? (
        <img
          src={MEDIA_ASSETS.cover}
          alt="Skyline Rush rooftop courier leaping across sunlit sky gardens"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="absolute inset-0 w-full h-full object-cover"
        />
      ) : (
        <div
          className="absolute inset-0"
          style={{ background: 'linear-gradient(160deg, #1b62b8 0%, #0f2544 65%, #091322 100%)' }}
        />
      )}
      <div
        className="absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(10,22,42,0.22) 0%, rgba(10,22,42,0.45) 55%, rgba(8,16,32,0.92) 100%)',
        }}
      />

      <div className="relative z-10 w-full max-w-xl mx-auto px-6 pb-12 sm:pb-16 flex flex-col gap-5 anim-fade">
        <div>
          <h1
            className="font-display text-4xl sm:text-6xl font-extrabold tracking-tight text-white leading-none"
            style={{ textWrap: 'balance' }}
          >
            Skyline Rush
          </h1>
          <p className="mt-2 text-sm sm:text-base font-medium tracking-wide text-amber-300">
            Rooftop Rally
          </p>
        </div>

        <div className="flex flex-col gap-2">
          <div className="h-2 w-full bg-white/15 rounded-full overflow-hidden">
            <div
              className="h-full bg-[#0fb9a8] transition-transform duration-200 origin-left"
              style={{ transform: `scaleX(${Math.max(0.04, Math.min(1, progress / 100))})` }}
            />
          </div>
          <div className="flex items-center justify-between text-xs text-slate-200/90 tabular-nums">
            <span>{statusLabel}</span>
            <span>{Math.round(progress)}%</span>
          </div>
        </div>
      </div>
    </div>
  );
}
