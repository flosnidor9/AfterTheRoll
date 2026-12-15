'use client';

import type { ReactNode } from 'react';
import { Reorder, useDragControls, useReducedMotion } from 'framer-motion';

export default function PortraitReorderItem({ id, label, onMove, children }: {
  id: string;
  label: string;
  onMove: (direction: -1 | 1) => void;
  children: (handle: ReactNode) => ReactNode;
}) {
  const controls = useDragControls();
  const reducedMotion = useReducedMotion();
  const handle = <button
    type="button"
    className="flex size-[2.5rem] shrink-0 touch-none select-none items-center justify-center rounded cursor-grab text-[var(--atr-soft)] hover:bg-white/50 focus-visible:outline-2 focus-visible:outline-[var(--atr-accent)] active:cursor-grabbing"
    aria-label={`${label} 순서 드래그`}
    aria-keyshortcuts="ArrowUp ArrowDown"
    title="드래그로 순서 변경 · 키보드 ↑ ↓"
    onPointerDown={(event) => { event.stopPropagation(); controls.start(event); }}
    onKeyDown={(event) => {
      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return;
      event.preventDefault();
      event.stopPropagation();
      onMove(event.key === 'ArrowUp' ? -1 : 1);
    }}
  >
    <svg aria-hidden="true" viewBox="0 0 24 24" className="size-[1.25rem]" fill="currentColor">
      <circle cx="9" cy="5" r="1.5" /><circle cx="15" cy="5" r="1.5" />
      <circle cx="9" cy="12" r="1.5" /><circle cx="15" cy="12" r="1.5" />
      <circle cx="9" cy="19" r="1.5" /><circle cx="15" cy="19" r="1.5" />
    </svg>
  </button>;

  return <Reorder.Item as="div" value={id} dragListener={false} dragControls={controls}
    className="relative min-w-0" transition={reducedMotion ? { duration: 0 } : undefined}
    whileDrag={{ zIndex: 1 }}>
    {children(handle)}
  </Reorder.Item>;
}
