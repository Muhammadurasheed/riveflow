'use client';

import { useEffect, useState } from 'react';

export const RIVE_MOTION = {
  easeStandard: [0.2, 0, 0, 1] as const,
  easeDecel: [0.05, 0.7, 0.1, 1] as const,
  durations: {
    micro: 0.12,
    state: 0.2,
    reveal: 0.32,
    transition: 0.5,
    countUp: 0.9,
  },
  springs: {
    sheet: { type: 'spring' as const, stiffness: 420, damping: 38 },
    card: { type: 'spring' as const, stiffness: 300, damping: 30 },
    vessel: { type: 'spring' as const, stiffness: 120, damping: 22, mass: 0.9 },
  },
} as const;

interface NavigatorWithConnection extends Navigator {
  connection?: {
    saveData?: boolean;
  };
  deviceMemory?: number;
}

/**
 * Returns true when reduced motion is preferred, Data Saver is active,
 * or deviceMemory <= 2 GB so animations gracefully degrade to calm cross-fades.
 */
export function useReducedMotionOrSaveData(forceReduced = false): boolean {
  const [reduced, setReduced] = useState(forceReduced);

  useEffect(() => {
    if (forceReduced) {
      setReduced(true);
      return;
    }

    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    const nav = navigator as NavigatorWithConnection;
    const isLowPower =
      Boolean(nav.connection?.saveData) ||
      (typeof nav.deviceMemory === 'number' && nav.deviceMemory <= 2);

    const update = () => {
      setReduced(media.matches || isLowPower);
    };

    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [forceReduced]);

  return reduced;
}
