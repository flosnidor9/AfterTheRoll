'use client';

import { useRef } from 'react';
import { motion, useInView } from 'framer-motion';
import { getCharacterPalette } from '@/lib/characterPalette';

const PARTICLE_COUNT = 64;
const MOBILE_PARTICLE_COUNT = 28;
const SPARKLE_INTERVAL = 6;
const BASE_DURATION = 14;
const DURATION_SPREAD = 12;
const DRIFT_DISTANCE_REM = 3;
const RISE_DISTANCE_REM = 9;
const MIN_SIZE_REM = 0.14;
const SIZE_SPREAD_REM = 0.18;

function seededValue(seed: number) {
  const value = Math.sin(seed * 12.9898) * 43758.5453;
  return value - Math.floor(value);
}

const PARTICLES = Array.from({ length: PARTICLE_COUNT }, (_, index) => ({
  id: index,
  left: `${seededValue(index + 1) * 100}%`,
  top: `${seededValue(index + 101) * 100}%`,
  size: `${MIN_SIZE_REM + seededValue(index + 201) * SIZE_SPREAD_REM}rem`,
  drift: `${(seededValue(index + 301) - 0.5) * DRIFT_DISTANCE_REM}rem`,
  rise: `${-(RISE_DISTANCE_REM + seededValue(index + 401) * RISE_DISTANCE_REM)}rem`,
  duration: BASE_DURATION + seededValue(index + 501) * DURATION_SPREAD,
  delay: seededValue(index + 601) * -BASE_DURATION,
  sparkle: index % SPARKLE_INTERVAL === 0,
}));

export default function CharacterDust({ color, reducedMotion }: { color?: string; reducedMotion: boolean | null }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { amount: 0.1 });
  const animated = inView && !reducedMotion;
  const palette = getCharacterPalette(color);

  return <motion.div ref={ref} className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true" initial={false} animate={{ '--dust-core': palette.dust, '--dust-glow': palette.dustGlow, '--dust-highlight': palette.highlight }} transition={{ duration: reducedMotion ? 0 : 0.55 }}>
    {PARTICLES.map((particle) => <motion.span key={particle.id}
      className={`absolute will-change-transform ${particle.id >= MOBILE_PARTICLE_COUNT ? 'hidden md:block' : ''}`}
      style={{ left: particle.left, top: particle.top, width: particle.size, height: particle.size }}
      initial={false}
      animate={animated ? { x: ['0rem', particle.drift], y: ['0rem', particle.rise], opacity: [0, 0.8, 1, 0.75, 0] } : { x: '0rem', y: '0rem', opacity: 0.6 }}
      transition={animated ? { duration: particle.duration, delay: particle.delay, repeat: Infinity, ease: 'linear' } : { duration: 0 }}>
      <motion.span className="absolute inset-0 rounded-full bg-[radial-gradient(circle,var(--dust-highlight)_5%,var(--dust-core)_55%,transparent_100%)]" initial={false} animate={animated ? { opacity: [0.65, 1, 0.65], scale: [0.85, 1.35, 0.85] } : { opacity: 0.8, scale: 1 }} transition={animated ? { duration: particle.duration / 4, repeat: Infinity, ease: 'easeInOut' } : { duration: 0 }}>
        <span className="absolute -inset-[0.5rem] rounded-full bg-[radial-gradient(circle,var(--dust-glow),transparent_65%)]" />
        {particle.sparkle && <>
          <span className="absolute left-1/2 top-1/2 h-[0.08rem] w-[0.65rem] -translate-x-1/2 -translate-y-1/2 bg-[linear-gradient(90deg,transparent,var(--dust-core)_30%,var(--dust-highlight)_50%,var(--dust-core)_70%,transparent)]" />
          <span className="absolute left-1/2 top-1/2 h-[0.65rem] w-[0.08rem] -translate-x-1/2 -translate-y-1/2 bg-[linear-gradient(0deg,transparent,var(--dust-core)_30%,var(--dust-highlight)_50%,var(--dust-core)_70%,transparent)]" />
        </>}
      </motion.span>
    </motion.span>)}
  </motion.div>;
}
