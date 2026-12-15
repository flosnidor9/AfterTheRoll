'use client';

import { useEffect, useId, useLayoutEffect, useRef, useState, type RefCallback } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeftIcon, ChevronRightIcon, ChevronUpDownIcon, XMarkIcon } from '@heroicons/react/24/outline';
import Image from '@/components/ArchiveImage';
import type { Character } from '@/lib/data/characters';
import { getPortraitCategories } from '@/lib/characterPortraits';

const ROSTER_SPRING = { type: 'spring', stiffness: 220, damping: 26 } as const;
const PANEL_DURATION = 0.22;
const PANEL_MAX_HEIGHT_REM = 30;
const PANEL_MAX_VIEWPORT_RATIO = 0.7;
const PANEL_GUTTER_REM = 0.75;
const ICON_BUTTON_CLASS = 'flex size-[2rem] shrink-0 items-center justify-center bg-transparent text-[var(--atr-muted)] hover:text-[var(--atr-accent)] focus-visible:outline-2 focus-visible:outline-[var(--atr-accent)] disabled:opacity-25';

function RosterCharacter({ character, selected, expanded, reducedMotion, onSelect, buttonRef }: { character: Character; selected: boolean; expanded: boolean; reducedMotion: boolean | null; onSelect: (id: string) => void; buttonRef: RefCallback<HTMLButtonElement> }) {
  return <motion.button type="button" ref={buttonRef} data-character-id={character.id} onClick={() => onSelect(character.id)}
    animate={{ opacity: selected || expanded ? 1 : 0.65 }} whileHover={reducedMotion ? undefined : { y: '-0.2rem', opacity: 1 }} whileTap={reducedMotion ? undefined : { scale: 0.97 }} transition={reducedMotion ? { duration: 0 } : ROSTER_SPRING}
    className="group relative block w-full text-left focus-visible:!outline-none" aria-label={`${character.name} 선택`} aria-pressed={selected}>
    <span className="relative block aspect-square w-full">
      <span className={`absolute inset-0 -skew-x-[12deg] overflow-hidden border-2 bg-[#d9cfd2] group-focus-visible:outline-2 group-focus-visible:outline-offset-2 group-focus-visible:outline-[var(--atr-accent)] ${selected ? 'border-[var(--atr-accent)]' : 'border-white/80'}`}>
        <span className="absolute -inset-[15%] skew-x-[12deg]"><Image src={getPortraitCategories(character)[0].expressions[0].thumbnail ?? character.portrait.cropped} alt="" fill sizes="4.25rem" className="object-cover" /></span>
      </span>
    </span>
    <span className={`mt-[0.5rem] block text-center text-xs leading-snug ${expanded ? 'break-words' : 'truncate'} ${selected ? 'font-semibold text-[var(--atr-text)]' : 'text-[var(--atr-muted)]'}`}>{character.name}</span>
  </motion.button>;
}

export default function CharacterRoster({ characters, activeId, onSelect, reducedMotion }: { characters: Character[]; activeId: string; onSelect: (id: string) => void; reducedMotion: boolean | null }) {
  const hostRef = useRef<HTMLElement>(null);
  const compactRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const buttonsRef = useRef(new Map<string, HTMLButtonElement>());
  const gridButtonsRef = useRef(new Map<string, HTMLButtonElement>());
  const focusBeforeOpen = useRef<string | null>(null);
  const [hovered, setHovered] = useState(false);
  const [pinned, setPinned] = useState(false);
  const expanded = hovered || pinned;
  const gridId = useId();

  useEffect(() => {
    const scroller = scrollerRef.current;
    const button = buttonsRef.current.get(activeId);
    if (!scroller || !button) return;
    const viewport = scroller.getBoundingClientRect();
    const bounds = button.getBoundingClientRect();
    const offset = bounds.left < viewport.left ? bounds.left - viewport.left : bounds.right > viewport.right ? bounds.right - viewport.right : 0;
    if (offset) scroller.scrollBy({ left: offset, behavior: reducedMotion ? 'instant' : 'smooth' });
  }, [activeId, characters, reducedMotion]);

  useEffect(() => {
    const scroller = scrollerRef.current;
    if (!scroller) return;
    const onWheel = (event: WheelEvent) => {
      if (expanded || event.ctrlKey || event.deltaMode !== 0 || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
      const end = scroller.scrollWidth - scroller.clientWidth;
      if (end <= 0 || (event.deltaY < 0 && scroller.scrollLeft <= 0) || (event.deltaY > 0 && scroller.scrollLeft >= end)) return;
      event.preventDefault();
      scroller.scrollLeft += event.deltaY;
    };
    scroller.addEventListener('wheel', onWheel, { passive: false });
    return () => scroller.removeEventListener('wheel', onWheel);
  }, [expanded]);

  // The overlay grows around the existing row, constrained by the stage and viewport.
  // Its absolute position leaves the portrait and profile layout unchanged.
  useLayoutEffect(() => {
    const host = hostRef.current;
    const panel = panelRef.current;
    if (!expanded || !host || !panel) return;
    const place = () => {
      const anchor = host.getBoundingClientRect();
      const stage = (host.closest('[data-character-stage]') ?? host.closest('.pc-showcase'))?.getBoundingClientRect();
      const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize);
      const gutter = PANEL_GUTTER_REM * rem;
      const top = Math.max(gutter, (stage?.top ?? 0) + gutter);
      const bottom = Math.min(window.innerHeight - gutter, (stage?.bottom ?? window.innerHeight) - gutter);
      panel.style.maxHeight = `${Math.max(0, Math.min(PANEL_MAX_HEIGHT_REM * rem, window.innerHeight * PANEL_MAX_VIEWPORT_RATIO, bottom - top))}px`;
      const height = panel.offsetHeight;
      const centered = anchor.top + (anchor.height - height) / 2;
      panel.style.top = `${Math.max(top, Math.min(centered, bottom - height)) - anchor.top}px`;
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(host);
    if (gridRef.current) observer.observe(gridRef.current);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => { observer.disconnect(); window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true); };
  }, [expanded, characters]);

  useLayoutEffect(() => {
    if (!expanded) return;
    if (pinned) closeRef.current?.focus({ preventScroll: true });
    else if (focusBeforeOpen.current) gridButtonsRef.current.get(focusBeforeOpen.current)?.focus({ preventScroll: true });
    focusBeforeOpen.current = null;
  }, [expanded, pinned]);

  const close = (restoreFocus = false) => {
    setHovered(false);
    setPinned(false);
    if (restoreFocus) requestAnimationFrame(() => toggleRef.current?.focus({ preventScroll: true }));
  };
  const select = (id: string) => {
    onSelect(id);
    if (!hovered) close(true);
  };
  const selectAdjacent = (direction: number) => {
    const index = characters.findIndex((character) => character.id === activeId);
    const next = characters[(index + direction + characters.length) % characters.length];
    if (next) onSelect(next.id);
  };

  return <nav ref={hostRef} className="pc-roster relative min-w-0 pt-[0.75rem]" aria-label="캐릭터 선택"
    onPointerLeave={() => setHovered(false)}
    onBlurCapture={(event) => { if (!event.currentTarget.contains(event.relatedTarget)) setPinned(false); }}
    onKeyDown={(event) => { if (event.key === 'Escape' && expanded) { event.preventDefault(); event.stopPropagation(); close(true); } }}>
    <div ref={compactRef} inert={expanded} aria-hidden={expanded || undefined}>
      <div className="mb-[0.5rem] flex items-center gap-[0.5rem] text-xs font-medium tracking-[0.16em] text-[var(--atr-muted)]">
        <span>Characters</span><span className="tracking-normal text-[var(--atr-soft)]">{characters.length}명</span>
        <button ref={toggleRef} type="button" onClick={() => setPinned(true)} onPointerEnter={(event) => {
          if (event.pointerType !== 'mouse') return;
          const focused = document.activeElement;
          focusBeforeOpen.current = focused && compactRef.current?.contains(focused) ? focused.getAttribute('data-character-id') : null;
          setHovered(true);
        }} aria-expanded={expanded} aria-controls={gridId} aria-label={`캐릭터 ${characters.length}명 전체 보기`} className={`${ICON_BUTTON_CLASS} ml-auto`}>
          <ChevronUpDownIcon className="size-[1.1rem]" strokeWidth={2.5} aria-hidden="true" />
        </button>
      </div>
      <div className="relative flex min-w-0 items-center gap-[0.15rem]">
        <button type="button" className={ICON_BUTTON_CLASS} disabled={characters.length < 2} onClick={() => selectAdjacent(-1)} aria-label="이전 캐릭터"><ChevronLeftIcon className="size-[1.4rem]" strokeWidth={2.5} aria-hidden="true" /></button>
        <div ref={scrollerRef} tabIndex={0} aria-label="캐릭터 목록 가로 스크롤" className="min-w-0 flex-1 overflow-x-auto overscroll-x-contain px-[0.65rem] py-[0.5rem] outline-offset-2 [scrollbar-width:thin] [scrollbar-color:var(--atr-line-strong)_transparent] focus-visible:outline-2 focus-visible:outline-[var(--atr-accent)]">
          <ul className="flex w-max gap-[0.9rem]">{characters.map((character) => <li key={character.id} className="w-[3.75rem] shrink-0 md:w-[4.25rem]">
            <RosterCharacter character={character} selected={character.id === activeId} expanded={false} reducedMotion={reducedMotion} onSelect={onSelect} buttonRef={(button) => { if (button) buttonsRef.current.set(character.id, button); else buttonsRef.current.delete(character.id); }} />
          </li>)}</ul>
        </div>
        <button type="button" className={ICON_BUTTON_CLASS} disabled={characters.length < 2} onClick={() => selectAdjacent(1)} aria-label="다음 캐릭터"><ChevronRightIcon className="size-[1.4rem]" strokeWidth={2.5} aria-hidden="true" /></button>
      </div>
    </div>

    <AnimatePresence>{expanded && <motion.div ref={panelRef} role="region" aria-label="전체 캐릭터 목록" className="absolute inset-x-0 top-0 z-[20] flex max-h-[min(70vh,30rem)] flex-col overflow-hidden border border-[var(--atr-line-strong)] bg-[rgba(250,247,244,0.97)] p-[0.75rem] will-change-[clip-path,opacity]" initial={{ opacity: 0, clipPath: 'inset(45% 0 45% 0)' }} animate={{ opacity: 1, clipPath: 'inset(0% 0 0% 0)' }} exit={{ opacity: 0, clipPath: 'inset(45% 0 45% 0)', pointerEvents: 'none' }} transition={{ duration: reducedMotion ? 0 : PANEL_DURATION }}>
      <div className="mb-[0.5rem] flex shrink-0 items-center gap-[0.5rem] text-xs font-medium tracking-[0.16em] text-[var(--atr-muted)]"><span>Characters</span><span className="tracking-normal text-[var(--atr-soft)]">{characters.length}명</span><button ref={closeRef} type="button" className={`${ICON_BUTTON_CLASS} ml-auto`} onClick={() => close(true)} aria-label="캐릭터 목록 접기" aria-expanded="true" aria-controls={gridId}><XMarkIcon className="size-[1.25rem]" strokeWidth={2.5} aria-hidden="true" /></button></div>
      <div id={gridId} ref={gridRef} tabIndex={0} className="min-h-0 overflow-y-auto overscroll-contain px-[0.6rem] py-[0.5rem] [scrollbar-width:thin] [scrollbar-color:var(--atr-line-strong)_transparent] focus-visible:outline-2 focus-visible:outline-[var(--atr-accent)]" aria-label="전체 캐릭터 스크롤">
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(3.75rem,1fr))] gap-x-[1rem] gap-y-[1.1rem] md:grid-cols-[repeat(auto-fill,minmax(4.25rem,1fr))]">{characters.map((character) => <li key={character.id} className="min-w-0">
          <RosterCharacter character={character} selected={character.id === activeId} expanded reducedMotion={reducedMotion} onSelect={select} buttonRef={(button) => { if (button) gridButtonsRef.current.set(character.id, button); else gridButtonsRef.current.delete(character.id); }} />
        </li>)}</ul>
      </div>
    </motion.div>}</AnimatePresence>
  </nav>;
}
