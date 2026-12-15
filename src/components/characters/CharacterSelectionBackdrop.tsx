'use client';

import { AnimatePresence, motion } from 'framer-motion';
import CharacterDust from './CharacterDust';
import { characterWash } from '@/lib/characterPalette';
export { characterWash } from '@/lib/characterPalette';

const WASH_DURATION = 0.6;
const AMBIENT_DURATION = 24;
const GRAIN_TEXTURE = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.8' numOctaves='3' stitchTiles='stitch'/%3E%3C/filter%3E%3Cpath fill='%23000' filter='url(%23n)' opacity='.16' d='M0 0h160v160H0z'/%3E%3C/svg%3E")`;

export default function CharacterSelectionBackdrop({ characterId, color, reducedMotion }: { characterId: string; color?: string; reducedMotion: boolean | null }) {
  return <div className="pointer-events-none absolute inset-0 overflow-hidden bg-[#f5f2ee]" aria-hidden="true">
    <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_28%_0%,rgba(204,193,213,0.2),transparent_55%),linear-gradient(120deg,#faf7f1_0%,#f2eef1_55%,#f7f5f1_100%)]" />
    <AnimatePresence initial={false}><motion.div key={characterId} className="absolute -inset-[15%] will-change-transform" style={{ background: `radial-gradient(ellipse at 64% 48%, ${characterWash(color, 0.18)}, transparent 48%), radial-gradient(ellipse at 40% 0%, ${characterWash(color, 0.08)}, transparent 52%)` }} initial={{ opacity: 0 }} animate={{ opacity: 1, ...(reducedMotion ? {} : { x: ['-1%', '1%', '-1%'], scale: [1, 1.04, 1] }) }} exit={{ opacity: 0 }} transition={{ opacity: { duration: reducedMotion ? 0 : WASH_DURATION }, x: { duration: AMBIENT_DURATION, repeat: Infinity, ease: 'easeInOut' }, scale: { duration: AMBIENT_DURATION, repeat: Infinity, ease: 'easeInOut' } }} /></AnimatePresence>
    <div className="absolute -top-[28%] left-[24%] aspect-square w-[75%] rounded-full border border-[#a99183]/[0.14]" />
    <div className="absolute -top-[25%] left-[26%] aspect-square w-[71%] rounded-full border border-[#a99183]/[0.08]" />
    <div className="absolute -left-[8%] top-[-30%] h-[140%] w-[42%] rotate-[24deg] bg-[linear-gradient(90deg,transparent,rgba(255,255,255,0.5),transparent)]" />
    <div className="absolute inset-0 opacity-[0.12] mix-blend-multiply" style={{ backgroundImage: GRAIN_TEXTURE }} />
    <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_60%_45%,transparent_35%,rgba(255,253,248,0.5)_100%)]" />
    <div className="absolute inset-x-0 bottom-0 h-[8rem] bg-[linear-gradient(0deg,#f5f2ee,transparent)]" />
    <CharacterDust color={color} reducedMotion={reducedMotion} />
  </div>;
}
