'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { FaceSmileIcon, XMarkIcon } from '@heroicons/react/24/outline';
import Image from '@/components/ArchiveImage';
import type { Character, CharacterPortraitCategory } from '@/lib/data/characters';

const PANEL_DURATION = 0.18;
const BUTTON_CLASS = 'flex size-[2.75rem] shrink-0 items-center justify-center bg-transparent text-[var(--atr-muted)] hover:text-[var(--atr-accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--atr-accent)]';

export default function CharacterExpressionPicker({ character, categories, categoryIndex, expressionIndex, reducedMotion, onSelect }: {
  character: Character;
  categories: CharacterPortraitCategory[];
  categoryIndex: number;
  expressionIndex: number;
  reducedMotion: boolean | null;
  onSelect: (category: number, expression: number) => void;
}) {
  const [open, setOpen] = useState(false);
  const hostRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const expression = categories[categoryIndex]?.expressions[expressionIndex];
  const crop = character.portrait.crop ?? { x: 0, y: 0, zoom: 1 };
  const position = `${(crop.x + 1) * 50}% ${(crop.y + 1) * 50}%`;

  useEffect(() => {
    if (!open) return;
    const dismiss = (event: PointerEvent) => {
      if (event.target instanceof Node && !hostRef.current?.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [open]);

  const close = () => { setOpen(false); buttonRef.current?.focus({ preventScroll: true }); };

  return <div ref={hostRef} className="relative"
    onPointerEnter={(event) => { if (event.pointerType === 'mouse') setOpen(true); }}
    onPointerLeave={() => { if (!hostRef.current?.contains(document.activeElement)) setOpen(false); }}
    onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}
    onKeyDown={(event) => {
      if (event.key === 'Escape' && open) { event.preventDefault(); event.stopPropagation(); close(); }
    }}>
    <button ref={buttonRef} type="button" className={BUTTON_CLASS} title="모든 표정 보기"
      aria-label={`모든 표정 보기 · 현재 ${expression?.name ?? '기본'}`} aria-expanded={open} aria-controls={panelId}
      onClick={() => setOpen(true)}
      onKeyDown={(event) => { if (event.key === 'ArrowDown') { event.preventDefault(); setOpen(true); } }}>
      <FaceSmileIcon className="size-[1.5rem]" strokeWidth={2.5} aria-hidden="true" />
    </button>
    <AnimatePresence>{open && <motion.section id={panelId} aria-label={`${character.name} 전체 표정`}
      className="absolute bottom-full right-0 z-[20] w-[min(24rem,calc(100vw-2.5rem))] pb-[0.5rem] will-change-[transform,opacity]"
      initial={{ opacity: 0, y: reducedMotion ? 0 : '0.4rem' }} animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: reducedMotion ? 0 : '0.4rem', pointerEvents: 'none' }} transition={{ duration: reducedMotion ? 0 : PANEL_DURATION }}>
      <div className="border border-[var(--atr-line-strong)] bg-[rgba(250,247,244,0.97)] p-[0.75rem] shadow-lg">
        <div className="mb-[0.5rem] flex items-center justify-between gap-[0.5rem]">
          <h3 className="text-sm font-medium text-[var(--atr-text)]">모든 표정</h3>
          <button type="button" className={BUTTON_CLASS} onClick={close} aria-label="표정 목록 닫기"><XMarkIcon className="size-[1.25rem]" aria-hidden="true" /></button>
        </div>
        <div className="max-h-[min(45vh,22rem)] space-y-[1rem] overflow-y-auto overscroll-contain p-[0.25rem] [scrollbar-width:thin] [scrollbar-color:var(--atr-line-strong)_transparent]">
          {categories.map((category, nextCategory) => <section key={category.id} aria-label={category.name}>
            <h4 className="mb-[0.5rem] break-words text-xs font-medium text-[var(--atr-muted)]">{category.name}</h4>
            <ul className="grid grid-cols-3 gap-[0.75rem] sm:grid-cols-4">
              {category.expressions.map((item, nextExpression) => {
                const selected = nextCategory === categoryIndex && nextExpression === expressionIndex;
                return <li key={item.id} className="min-w-0">
                  <button type="button" aria-label={`${category.name} · ${item.name}`} aria-pressed={selected}
                    className="block w-full text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--atr-accent)]"
                    onClick={() => { onSelect(nextCategory, nextExpression); close(); }}>
                    <span className={`relative block aspect-square overflow-hidden border bg-[rgba(200,121,147,0.13)] ${selected ? 'border-[var(--atr-accent)]' : 'border-[var(--atr-line)]'}`}>
                      <Image src={item.thumbnail ?? item.src} alt={`${character.name} · ${item.name}`} fill sizes="6rem" className="object-cover"
                        style={item.thumbnail ? undefined : { objectPosition: position, transform: `scale(${crop.zoom})`, transformOrigin: position }} />
                    </span>
                    <span className={`mt-[0.35rem] block break-words text-center text-xs leading-snug ${selected ? 'font-semibold text-[var(--atr-accent)]' : 'text-[var(--atr-muted)]'}`}>{item.name}</span>
                  </button>
                </li>;
              })}
            </ul>
          </section>)}
        </div>
      </div>
    </motion.section>}</AnimatePresence>
  </div>;
}
