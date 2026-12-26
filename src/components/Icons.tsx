import { Footprints, Magnet, Shield, Wind, Zap } from 'lucide-react';
import type { PowerUpId } from '../game/types';

export function PowerUpIcon({ id, className = 'w-5 h-5' }: { id: PowerUpId; className?: string }) {
  switch (id) {
    case 'crystal_pulse':
      return <Magnet className={className} />;
    case 'phase_shield':
      return <Shield className={className} />;
    case 'aero_wings':
      return <Wind className={className} />;
    case 'overdrive':
      return <Zap className={className} />;
    case 'flux_boots':
      return <Footprints className={className} />;
  }
}
