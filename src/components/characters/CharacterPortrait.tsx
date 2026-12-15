'use client';

import Image from '@/components/ArchiveImage';
import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import type { Character } from '@/lib/data/characters';
import { getCharacterPalette } from '@/lib/characterPalette';

const STICKER_ENTER_DELAY = 0.18;
const STICKER_STAGGER = 0.09;
const ALPHA_SAMPLE_SIZE = 128;
const VISIBLE_ALPHA = 16;
const OPAQUE_ALPHA = 245;
const SILHOUETTE_OPACITY = 0.72;
const SILHOUETTE_OFFSET_X = 'clamp(0.75rem, 2vw, 2rem)';
const SILHOUETTE_OFFSET_Y = 'clamp(0.75rem, 2vw, 2rem)';
const PORTRAIT_FIT_RATIO = 0.9;
const PORTRAIT_REVEAL_DURATION = 0.18;
const STICKER_BASE_SIZE = 'clamp(2.6rem, 7vw, 4.6rem)';
const STICKER_MAX_SIZE_REM = 4.6;
type PortraitMetrics = { width: number; height: number; left: number; top: number; contentWidth: number; contentHeight: number; transparent: boolean };

function measurePortrait(image: HTMLImageElement): PortraitMetrics {
  const width = image.naturalWidth;
  const height = image.naturalHeight;
  const fallback = { width, height, left: 0, top: 0, contentWidth: width, contentHeight: height, transparent: false };
  try {
    const canvas = document.createElement('canvas');
    const ratio = ALPHA_SAMPLE_SIZE / Math.max(width, height);
    canvas.width = Math.max(1, Math.round(width * ratio));
    canvas.height = Math.max(1, Math.round(height * ratio));
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return fallback;
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
    let left = canvas.width;
    let top = canvas.height;
    let right = -1;
    let bottom = -1;
    let transparent = false;
    for (let index = 0; index < data.length; index += 4) {
      const alpha = data[index + 3];
      if (alpha < OPAQUE_ALPHA) transparent = true;
      if (alpha <= VISIBLE_ALPHA) continue;
      const pixel = index / 4;
      const x = pixel % canvas.width;
      const y = Math.floor(pixel / canvas.width);
      left = Math.min(left, x); top = Math.min(top, y);
      right = Math.max(right, x); bottom = Math.max(bottom, y);
    }
    if (right < left || bottom < top) return fallback;
    return { width, height, left: left / canvas.width * width, top: top / canvas.height * height, contentWidth: (right - left + 1) / canvas.width * width, contentHeight: (bottom - top + 1) / canvas.height * height, transparent };
  } catch {
    // External images without CORS remain viewable with their original bounds.
    return fallback;
  }
}
const STICKER_POSITIONS = [
  { x: 0.04, y: 0.2, rotate: -9 },
  { x: 0.96, y: 0.38, rotate: 8 },
  { x: 0.78, y: 0.94, rotate: -6 },
  { x: 0.08, y: 0.78, rotate: 7 },
  { x: 0.94, y: 0.12, rotate: -8 },
] as const;

export default function CharacterPortrait({ character, src, reducedMotion }: { character: Character; src: string; reducedMotion: boolean | null }) {
  const frameRef = useRef<HTMLDivElement>(null);
  const [frameSize, setFrameSize] = useState({ width: 0, height: 0 });
  const [metrics, setMetrics] = useState<PortraitMetrics | null>(null);
  const palette = getCharacterPalette(character.color ?? character.insane?.color);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    const observer = new ResizeObserver(([entry]) => {
      setFrameSize({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(frame);
    return () => observer.disconnect();
  }, []);

  const scale = metrics ? Math.min(frameSize.width / metrics.width, frameSize.height / metrics.height) * PORTRAIT_FIT_RATIO : 0;
  const fittedBox = metrics && scale > 0 ? { left: (frameSize.width - metrics.width * scale) / 2, top: frameSize.height - (metrics.top + metrics.contentHeight) * scale, width: metrics.width * scale, height: metrics.height * scale } : null;
  const imageBox = fittedBox ?? { inset: '5% 5% 0' };
  const imageBounds = metrics && fittedBox ? { left: fittedBox.left + metrics.left * scale, top: fittedBox.top + metrics.top * scale, width: metrics.contentWidth * scale, height: metrics.contentHeight * scale } : null;
  const maskImage = `url(${JSON.stringify(src)})`;

  return <div ref={frameRef} className="relative size-full">
    {fittedBox && metrics?.transparent && <motion.div className="pointer-events-none absolute inset-0 will-change-transform" style={{ x: SILHOUETTE_OFFSET_X, y: SILHOUETTE_OFFSET_Y }} initial={{ opacity: 0 }} animate={{ opacity: SILHOUETTE_OPACITY }} transition={{ duration: reducedMotion ? 0 : 0.35 }} aria-hidden="true">
      <div className="absolute blur-[0.06rem]" style={{ ...imageBox, backgroundColor: palette.silhouette, maskImage, WebkitMaskImage: maskImage, maskMode: 'alpha', maskSize: '100% 100%', WebkitMaskSize: '100% 100%', maskRepeat: 'no-repeat', WebkitMaskRepeat: 'no-repeat' }} />
    </motion.div>}
    <motion.div className="absolute" style={imageBox} initial={false} animate={{ opacity: fittedBox ? 1 : 0 }} transition={{ duration: reducedMotion ? 0 : PORTRAIT_REVEAL_DURATION }}><Image src={src} alt={`${character.name} 포트레이트`} fill priority sizes="(max-width: 48rem) 100vw, 75vw" className="object-contain object-bottom" onLoad={(event) => setMetrics(measurePortrait(event.currentTarget))} /></motion.div>
    {imageBounds && character.stickers && character.stickers.length > 0 && <div className="pointer-events-none absolute" style={imageBounds} aria-hidden="true">{character.stickers.map((sticker, index) => {
      const position = STICKER_POSITIONS[index % STICKER_POSITIONS.length];
      const size = sticker.size ?? 1;
      const displaySize = `calc(${STICKER_BASE_SIZE} * ${size})`;
      return <motion.div key={`${sticker.src}-${index}`} className="absolute" style={{ left: `${position.x * 100}%`, top: `${position.y * 100}%`, width: displaySize, height: displaySize, translate: '-50% -50%' }} initial={{ opacity: 0, y: reducedMotion ? 0 : '0.3rem', rotate: position.rotate }} animate={{ opacity: 1, y: 0, rotate: position.rotate }} transition={{ duration: reducedMotion ? 0 : 0.36, delay: reducedMotion ? 0 : STICKER_ENTER_DELAY + index * STICKER_STAGGER }}><Image src={sticker.src} alt="" fill sizes={`${STICKER_MAX_SIZE_REM * size}rem`} unoptimized className="object-contain drop-shadow-[0_0.25rem_0.35rem_rgba(91,48,64,0.24)]" /></motion.div>;
    })}</div>}
  </div>;
}

