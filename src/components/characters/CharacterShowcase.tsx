'use client';

import Image from '@/components/ArchiveImage';
import { type CSSProperties, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion, useMotionValue, useReducedMotion, useSpring, useTransform } from 'framer-motion';
import { ArrowPathIcon, FaceSmileIcon } from '@heroicons/react/24/outline';
import type { Character } from '@/lib/data/characters';
import type { SessionLogLink } from './CharactersSection';
import { subscribeToPlays, type PlayEntry } from '@/lib/data/firebasePlays';
import { getShinobigamiMark } from '@/lib/shinobigamiMarks';
import { getPortraitCategories } from '@/lib/characterPortraits';
import { getCharacterPalette } from '@/lib/characterPalette';
import CharacterUploadButton from './CharacterUploadButton';
import CharacterManagementActions from './CharacterManagementActions';
import CharacterRoster from './CharacterRoster';
import CharacterPortrait from './CharacterPortrait';
import CharacterPrintBackdrop from './CharacterPrintBackdrop';
import CharacterInformation from './CharacterInformation';
import CharacterSelectionBackdrop, { characterWash } from './CharacterSelectionBackdrop';

const SELECTION_DURATION = 0.48;
const PORTRAIT_ENTER_X = '3rem';
const PROFILE_ENTER_Y = '0.75rem';
const PARALLAX_ANGLE = 1.6;
const PARALLAX_SPRING = { stiffness: 110, damping: 24 };
const FACTION_MARK_ROTATION = -12;
const VARIANT_BUTTON_CLASS = 'relative flex size-[2.75rem] shrink-0 items-center justify-center bg-transparent text-[var(--atr-muted)] hover:text-[var(--atr-accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--atr-accent)] disabled:cursor-default disabled:opacity-30';

export default function CharacterShowcase({ characters, sessionLogLinks = [] }: { characters: Character[]; sessionLogLinks?: SessionLogLink[] }) {
  const [characterList, setCharacterList] = useState(characters);
  const [activeId, setActiveId] = useState<string | null>(characters.length === 1 ? characters[0].id : null);
  const [originalUrl, setOriginalUrl] = useState<string | null>(null);
  const [plays, setPlays] = useState<PlayEntry[]>([]);
  const [portraitSelection, setPortraitSelection] = useState({ characterId: '', category: 0, expression: 0 });
  const reducedMotion = useReducedMotion();
  const pointerX = useMotionValue(0);
  const pointerY = useMotionValue(0);
  const smoothX = useSpring(pointerX, PARALLAX_SPRING);
  const smoothY = useSpring(pointerY, PARALLAX_SPRING);
  const tiltX = useTransform(smoothY, [-0.5, 0.5], [PARALLAX_ANGLE, -PARALLAX_ANGLE]);
  const tiltY = useTransform(smoothX, [-0.5, 0.5], [-PARALLAX_ANGLE, PARALLAX_ANGLE]);

  useEffect(() => {
    if (characters.length <= 1) return;
    const frame = requestAnimationFrame(() => setActiveId(characters[Math.floor(Math.random() * characters.length)].id));
    return () => cancelAnimationFrame(frame);
  }, [characters]);
  useEffect(() => subscribeToPlays(setPlays), []);

  const sortedCharacters = useMemo(() => {
    const sessionDates = new Map(plays.map((play) => [play.id, play.endDate || play.startDate]));
    const latestDates = new Map(characterList.map((character) => [
      character.id,
      character.sessionKeys.reduce((latest, key) => {
        const date = sessionDates.get(key) ?? '';
        return date > latest ? date : latest;
      }, ''),
    ]));
    return [...characterList].sort((a, b) => (latestDates.get(b.id) ?? '').localeCompare(latestDates.get(a.id) ?? ''));
  }, [characterList, plays]);
  const active = activeId === null ? undefined : sortedCharacters.find((character) => character.id === activeId) ?? sortedCharacters[0];
  const characterColor = active?.color ?? active?.insane?.color;
  const palette = getCharacterPalette(characterColor);
  const shinobigamiMark = active ? getShinobigamiMark(active.shinobigami?.subfaction) ?? getShinobigamiMark(active.shinobigami?.faction) : undefined;
  const playById = new Map(plays.map((play) => [play.id, play]));
  const sessions = (active?.sessionKeys.flatMap((key) => { const play = playById.get(key); return play ? [play] : []; }) ?? [])
    .sort((a, b) => (b.endDate || b.startDate).localeCompare(a.endDate || a.startDate));
  const categories = active ? getPortraitCategories(active) : [];
  const selection = portraitSelection.characterId === active?.id ? portraitSelection : { category: 0, expression: 0 };
  const category = categories[selection.category] ?? categories[0];
  const expression = category?.expressions[selection.expression] ?? category?.expressions[0];
  const portraitSrc = expression?.src ?? active?.portrait.original ?? '';
  const printSrc = category?.expressions[0]?.src ?? active?.portrait.cropped ?? '';
  const resetPortraitTilt = () => { pointerX.set(0); pointerY.set(0); };
  const selectCharacter = (id: string) => {
    setActiveId(id);
    setPortraitSelection({ characterId: id, category: 0, expression: 0 });
    resetPortraitTilt();
  };
  const updateCharacter = (updated: Character) => setCharacterList((current) => current.map((character) => character.id === updated.id ? updated : character));
  const deleteCharacter = () => setCharacterList((current) => current.filter((character) => character.id !== active?.id));
  const transition = { duration: reducedMotion ? 0 : SELECTION_DURATION };
  const heading = active ? (
    <header className="relative shrink-0 pb-[0.5rem] @3xl/character:pb-[1.25rem]">
      {shinobigamiMark && <div className="pointer-events-none absolute right-[0.5rem] top-[1rem] size-[8rem] opacity-[0.08] @5xl/character:size-[10rem]" style={{ rotate: `${FACTION_MARK_ROTATION}deg` }} aria-hidden="true"><Image src={shinobigamiMark} alt="" fill sizes="10rem" className="object-contain" /></div>}
      {active.alias && <p className="relative mb-[0.5rem] text-sm tracking-[0.16em] text-[var(--atr-muted)]">{active.alias}</p>}
      <h2 className="afterroll-title relative break-words text-3xl leading-tight tracking-tight @xl/character:text-4xl @3xl/character:w-[calc(100%+3rem)] @3xl/character:text-5xl @5xl/character:text-6xl">{active.name}</h2>
      {active.rule && <p className="relative mt-[1rem] flex items-center gap-[0.6rem] text-xs uppercase tracking-[0.14em] text-[var(--atr-muted)]"><span className="inline-block h-[0.65rem] w-[0.3rem] -skew-x-[12deg] bg-[var(--atr-accent)]" aria-hidden="true" />{active.rule}</p>}
      {active.catchphrase && <p className="relative mt-[0.75rem] border-l-2 @3xl/character:mt-[1.25rem] pl-[0.8rem] text-sm italic @3xl/character:text-base leading-relaxed text-[var(--atr-text)]" style={{ borderColor: characterWash(characterColor, 0.65) }}>“{active.catchphrase}”</p>}
    </header>
  ) : null;

  return <section className="pc-showcase @container/character relative isolate min-h-full overflow-hidden font-[family-name:var(--font-sans)] text-[var(--atr-text)]" style={{ '--atr-accent': palette.accent } as CSSProperties} aria-busy={characterList.length > 0 && !active}>
    <CharacterSelectionBackdrop characterId={active?.id ?? 'empty'} color={characterColor} reducedMotion={reducedMotion} />
    <div className="relative mx-auto max-w-[84rem] px-[0.75rem] @3xl/character:px-[1.5rem]">
      <div className="relative z-[4] flex flex-wrap items-center justify-end gap-[0.5rem] pt-[0.75rem] empty:hidden">
        {active && <CharacterManagementActions key={active.id} placement="inline" character={active} onUpdated={updateCharacter} onDeleted={deleteCharacter} />}
        <CharacterUploadButton />
      </div>

      {active ? <section data-character-stage aria-label={`${active.name} 포트레이트와 프로필`} className="relative flex min-w-0 flex-col gap-[0.25rem] @3xl/character:block @3xl/character:h-[calc(100vh-8rem)] @3xl/character:min-h-0 @3xl/character:max-h-[58rem]">
        <div className="relative z-[3] pt-[1rem] @3xl/character:hidden">{heading}</div>
        <div className="relative order-1 h-[clamp(15rem,38vh,24rem)] w-full @3xl/character:absolute @3xl/character:bottom-0 @3xl/character:right-[4%] @3xl/character:top-[3rem] @3xl/character:left-[34%] @3xl/character:h-auto @3xl/character:min-h-0 @3xl/character:w-auto">
          <AnimatePresence initial={false}>
            <CharacterPrintBackdrop key={`${active.id}-${printSrc}`} src={printSrc} color={characterColor} reducedMotion={reducedMotion} />
          </AnimatePresence>
          <div className="relative size-full" style={{ perspective: '80rem' }}>
            <AnimatePresence initial={false}>
              <motion.div key={`${active.id}-${expression?.id}`} className="absolute inset-0 will-change-transform" initial={{ opacity: 0, x: reducedMotion ? 0 : PORTRAIT_ENTER_X }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: reducedMotion ? 0 : '-1rem' }} transition={transition}>
                <motion.button type="button" onClick={() => setOriginalUrl(portraitSrc)}
                  onPointerMove={(event) => { if (reducedMotion || event.pointerType === 'touch') return; const bounds = event.currentTarget.getBoundingClientRect(); pointerX.set((event.clientX - bounds.left) / bounds.width - 0.5); pointerY.set((event.clientY - bounds.top) / bounds.height - 0.5); }}
                  onPointerLeave={resetPortraitTilt} onPointerCancel={resetPortraitTilt} onBlur={resetPortraitTilt}
                  style={{ rotateX: reducedMotion ? 0 : tiltX, rotateY: reducedMotion ? 0 : tiltY }}
                  className="relative block size-full cursor-zoom-in focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--atr-accent)]" aria-label={`${active.name} 원본 이미지 보기`}>
                  <CharacterPortrait key={portraitSrc} character={active} src={portraitSrc} reducedMotion={reducedMotion} />
                </motion.button>
              </motion.div>
            </AnimatePresence>
          </div>
          <div className="pointer-events-none absolute bottom-[1.25rem] right-[0.5rem] z-[2] max-w-full @3xl/character:bottom-[8%] @3xl/character:right-[8%]">
            <div className="pointer-events-auto flex flex-wrap items-center justify-end gap-[0.25rem]">
              <button type="button" className={VARIANT_BUTTON_CLASS} disabled={categories.length < 2} title="카테고리 바꾸기" aria-label={`카테고리 바꾸기 · 현재 ${category?.name}`} onClick={() => setPortraitSelection({ characterId: active.id, category: (categories.indexOf(category) + 1) % categories.length, expression: 0 })}><ArrowPathIcon className="size-[1.5rem]" strokeWidth={2.5} aria-hidden="true" /></button>
              <button type="button" className={VARIANT_BUTTON_CLASS} disabled={!category || category.expressions.length < 2} title="표정 바꾸기" aria-label={`표정 바꾸기 · 현재 ${expression?.name}`} onClick={() => setPortraitSelection({ characterId: active.id, category: categories.indexOf(category), expression: (category.expressions.indexOf(expression) + 1) % category.expressions.length })}><FaceSmileIcon className="size-[1.5rem]" strokeWidth={2.5} aria-hidden="true" /></button>
              <p className="w-full pr-[0.5rem] text-right text-xs text-[var(--atr-muted)]" role="status" aria-live="polite">{category?.name} <span className="mx-[0.25rem] opacity-40">/</span> {expression?.name}</p>
              {active.copyright?.name && <p className="w-full pr-[0.5rem] text-right text-xs text-[var(--atr-soft)]">© {active.copyright.url ? <a href={active.copyright.url} target="_blank" rel="noreferrer" className="underline underline-offset-[0.2rem]">{active.copyright.name}</a> : active.copyright.name}</p>}
            </div>
          </div>
        </div>

        <div className="relative z-[3] order-2 flex min-w-0 flex-col gap-[0.75rem] pb-[1rem] pt-[0.25rem] @3xl/character:absolute @3xl/character:inset-y-[2rem] @3xl/character:left-[5%] @3xl/character:w-[44%] @3xl/character:max-w-[31rem] @3xl/character:gap-0 @3xl/character:py-0">
          <div className="pointer-events-none absolute -inset-y-[1rem] -left-[1rem] -right-[4rem] bg-[linear-gradient(90deg,rgba(247,244,240,0.94)_0%,rgba(247,244,240,0.72)_70%,transparent_100%)]" aria-hidden="true" />
          <AnimatePresence initial={false} mode="popLayout">
            <motion.article key={active.id} className="relative order-2 flex min-h-0 min-w-0 flex-col @3xl/character:order-1 @3xl/character:flex-1" initial={{ opacity: 0, y: reducedMotion ? 0 : PROFILE_ENTER_Y }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: reducedMotion ? 0 : '-0.5rem' }} transition={transition}>
              <div className="hidden @3xl/character:block">{heading}</div>
              <div tabIndex={0} role="region" aria-label={`${active.name} 상세 프로필`} className="min-h-0 min-w-0 break-words pb-[0.75rem] pr-[0.65rem] outline-offset-2 [scrollbar-width:thin] [scrollbar-color:var(--atr-line-strong)_transparent] focus-visible:outline-2 focus-visible:outline-[var(--atr-accent)] @3xl/character:flex-1 @3xl/character:overflow-y-auto @3xl/character:overscroll-contain">
                <CharacterInformation character={active} sessions={sessions} sessionLogLinks={sessionLogLinks} reducedMotion={reducedMotion} />
              </div>
            </motion.article>
          </AnimatePresence>
          <div className="relative order-1 min-w-0 shrink-0 @3xl/character:order-2 @3xl/character:mt-[1rem] @3xl/character:border-t @3xl/character:border-[var(--atr-line)] @3xl/character:pt-[0.5rem]">
            <CharacterRoster characters={sortedCharacters} activeId={active.id} onSelect={selectCharacter} reducedMotion={reducedMotion} />
          </div>
        </div>
      </section> : characterList.length > 0 ? <div className="flex min-h-[65vh] items-center justify-center" role="status"><p className="text-sm tracking-[0.12em] text-[var(--atr-soft)]">캐릭터를 불러오는 중…</p></div> : <p className="py-[8rem] text-center text-sm text-[var(--atr-muted)]">아직 보관된 캐릭터가 없습니다.</p>}
    </div>
    <AnimatePresence>{originalUrl && <motion.div role="dialog" aria-label="캐릭터 원본 이미지" className="fixed inset-0 z-[200] flex items-center justify-center bg-black/85 p-[1rem]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOriginalUrl(null)}><button type="button" className="absolute right-[1.5rem] top-[1.5rem] z-[1] text-sm text-white" onClick={() => setOriginalUrl(null)}>닫기 ×</button><div className="relative h-[85vh] w-[85vw]" onClick={(event) => {
      const image = event.currentTarget.querySelector('img');
      if (!image?.naturalWidth || !image.naturalHeight) return;
      const bounds = image.getBoundingClientRect();
      const width = Math.min(bounds.width, bounds.height * image.naturalWidth / image.naturalHeight);
      const height = Math.min(bounds.height, bounds.width * image.naturalHeight / image.naturalWidth);
      const left = bounds.left + (bounds.width - width) / 2;
      const top = bounds.top + (bounds.height - height) / 2;
      if (event.clientX >= left && event.clientX <= left + width && event.clientY >= top && event.clientY <= top + height) event.stopPropagation();
    }}><Image src={originalUrl} alt={`${active?.name ?? '캐릭터'} 원본 이미지`} fill sizes="85vw" className="object-contain" /></div></motion.div>}</AnimatePresence>
  </section>;
}
