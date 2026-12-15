'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import type { Character, CharacterLink } from '@/lib/data/characters';
import type { SessionLogLink } from './CharactersSection';
import type { PlayEntry } from '@/lib/data/firebasePlays';
import { useAuth } from '@/contexts/AuthContext';
import { subscribeToPrivateCharacterLinks } from '@/lib/data/firebasePrivateCharacterLinks';

const FACT_REVEAL_STAGGER = 0.04;

const SESSION_STATUS: Record<PlayEntry['status'], string> = {
  scheduled: '예정', ongoing: '진행', completed: '완주', dropped: '하차',
};

function sessionHref(session: PlayEntry, links: SessionLogLink[]) {
  const byId = links.find((link) => link.playId === session.id);
  if (byId) return byId.href;
  const dates = [session.startDate, session.endDate];
  return links.find((link) =>
    link.sessionTitle.trim().toLocaleLowerCase('ko-KR') === session.title.trim().toLocaleLowerCase('ko-KR')
    && dates.includes(link.date),
  )?.href;
}

function CharacterLinks({ character, privateLinks }: { character: Character; privateLinks: CharacterLink[] }) {
  const publicLinks = [
    ...(character.linkItems ?? []),
    ...(character.links.characterSheet ? [{ name: '캐릭터 시트', url: character.links.characterSheet }] : []),
    ...(character.links.commission ? [{ name: '커미션', url: character.links.commission }] : []),
  ];
  return <>
    {publicLinks.length > 0 && <div className="flex flex-wrap gap-[0.5rem]">{publicLinks.map((link) => <a key={`${link.name}-${link.url}`} className="pc-link" href={link.url} target="_blank" rel="noreferrer">{link.name} ↗</a>)}</div>}
    {privateLinks.length > 0 && <section className="border-t border-[var(--atr-line)] pt-[1rem]"><p className="pc-field-label">비공개 링크</p><div className="flex flex-wrap gap-[0.5rem]">{privateLinks.map((link) => <a key={`${link.name}-${link.url}`} className="pc-link" href={link.url} target="_blank" rel="noreferrer">{link.name} ↗</a>)}</div></section>}
  </>;
}

export default function CharacterInformation({ character, sessions, sessionLogLinks, reducedMotion }: { character: Character; sessions: PlayEntry[]; sessionLogLinks: SessionLogLink[]; reducedMotion: boolean | null }) {
  const { isAdmin } = useAuth();
  const [privateLinks, setPrivateLinks] = useState<CharacterLink[]>([]);
  useEffect(() => {
    if (!isAdmin) return;
    return subscribeToPrivateCharacterLinks(character.id, setPrivateLinks);
  }, [character.id, isAdmin]);

  const facts = [
    ['룰', character.rule], ['나이', character.age], ['성별', character.gender],
    ['종족', character.species], ['키 / 몸무게', character.heightWeight], ['직업', character.occupation],
    ['컬러', character.color ?? character.insane?.color],
  ].filter((item): item is string[] => Boolean(item[1]));
  const shinobigami = character.shinobigami;

  return <div className="@container/profile space-y-[1.35rem]">
    {facts.length > 0 && <dl className="grid grid-cols-2 gap-x-[1rem] gap-y-[0.95rem] @md/profile:grid-cols-3">{facts.map(([label, value], index) => <motion.div key={label} className="border-t border-[var(--atr-line)] pt-[0.45rem]" initial={{ opacity: 0, y: reducedMotion ? 0 : '0.65rem' }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reducedMotion ? 0 : 0.35, delay: reducedMotion ? 0 : index * FACT_REVEAL_STAGGER }}><dt className="pc-field-label">{label}</dt><dd className="text-sm leading-relaxed text-[var(--atr-text)]">{label === '컬러' && /^#[\da-f]{6}$/i.test(value) ? <span className="inline-flex items-center gap-[0.45rem]"><span className="size-[0.85rem] rounded-full border border-[var(--atr-line)]" style={{ backgroundColor: value }} aria-hidden="true" />{value}</span> : value}</dd></motion.div>)}</dl>}
    {character.coc && character.coc.characteristics.length > 0 && <section className="border-t border-[var(--atr-line)] pt-[1rem]"><h3 className="pc-field-label">특성치</h3><dl className="grid grid-cols-2 gap-[0.6rem] sm:grid-cols-4">{character.coc.characteristics.map((stat) => <div key={stat.label} className="rounded-[0.45rem] bg-white/45 p-[0.55rem]"><dt className="text-xs text-[var(--atr-soft)]">{stat.label}</dt><dd className="text-base text-[var(--atr-text)]">{stat.value}</dd></div>)}</dl></section>}
    {shinobigami && <section className="space-y-[0.55rem] border-t border-[var(--atr-line)] pt-[1rem]"><h3 className="pc-field-label">시노비가미</h3>{shinobigami.rank && <p className="text-sm">계급 · {shinobigami.rank}</p>}{(shinobigami.faction || shinobigami.subfaction) && <p className="text-sm">유파 · {[shinobigami.faction, shinobigami.subfaction].filter(Boolean).join(' / ')}</p>}{shinobigami.setting && <p className="whitespace-pre-wrap text-sm leading-relaxed">{shinobigami.setting}</p>}{shinobigami.secretArt && <p className="text-sm">오의 · {shinobigami.secretArt.name} / {shinobigami.secretArt.type}</p>}{shinobigami.ninpo.length > 0 && <p className="text-sm leading-relaxed">인법 · {shinobigami.ninpo.join(' · ')}</p>}</section>}
    {character.insane && character.insane.abilities.length > 0 && <section className="border-t border-[var(--atr-line)] pt-[1rem]"><h3 className="pc-field-label">어빌리티</h3><p className="text-sm leading-relaxed">{character.insane.abilities.join(' · ')}</p></section>}
    {character.personality && <section className="border-t border-[var(--atr-line)] pt-[1rem]"><h3 className="pc-field-label">설정과 성격</h3><p className="whitespace-pre-wrap text-sm leading-[1.8] text-[var(--atr-muted)]">{character.personality}</p></section>}
    <CharacterLinks character={character} privateLinks={isAdmin ? privateLinks : []} />
    <section className="border-t border-[var(--atr-line)] pt-[1rem]"><h3 className="pc-field-label">연결된 세션</h3>{sessions.length > 0 ? <ul className="space-y-[0.4rem]">{sessions.map((session) => { const href = sessionHref(session, sessionLogLinks); return <li key={session.id} className="text-sm text-[var(--atr-muted)]">{href ? <Link href={href} className="underline decoration-[var(--atr-accent)] underline-offset-[0.2rem] hover:text-[var(--atr-accent)]">{session.title}</Link> : session.title}<span className="ml-[0.5rem] text-xs text-[var(--atr-soft)]">{SESSION_STATUS[session.status]}</span></li>; })}</ul> : <p className="text-sm text-[var(--atr-soft)]">연결된 세션이 없습니다.</p>}</section>
  </div>;
}

