'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import Image from '@/components/ArchiveImage';
import { getCharacterPalette } from '@/lib/characterPalette';

// A fixed print plate is generated once on load, never during animation.
const PRINT_RESOLUTION = 512;
const PRINT_OPACITY = 0.32;
const PRINT_REVEAL_DURATION = 0.48;
const BAYER_SIZE = 4;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const LUMINANCE = { red: 0.2126, green: 0.7152, blue: 0.0722 };
const INK_DENSITY = 0.86;
const MIDTONE_GAMMA = 0.8;

function printMask(image: HTMLImageElement) {
  const canvas = document.createElement('canvas');
  canvas.width = PRINT_RESOLUTION;
  canvas.height = PRINT_RESOLUTION;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context || !image.naturalWidth || !image.naturalHeight) return null;

  // Match object-cover, retaining the face near the top of portrait crops.
  const side = Math.min(image.naturalWidth, image.naturalHeight);
  context.drawImage(image, (image.naturalWidth - side) / 2, 0, side, side, 0, 0, PRINT_RESOLUTION, PRINT_RESOLUTION);
  const pixels = context.getImageData(0, 0, PRINT_RESOLUTION, PRINT_RESOLUTION);
  for (let index = 0; index < pixels.data.length; index += 4) {
    const pixel = index / 4;
    const x = pixel % PRINT_RESOLUTION;
    const y = Math.floor(pixel / PRINT_RESOLUTION);
    const luminance = (pixels.data[index] * LUMINANCE.red + pixels.data[index + 1] * LUMINANCE.green + pixels.data[index + 2] * LUMINANCE.blue) / 255;
    const ink = (1 - luminance ** MIDTONE_GAMMA) * INK_DENSITY;
    const threshold = (BAYER[(y % BAYER_SIZE) * BAYER_SIZE + x % BAYER_SIZE] + 0.5) / BAYER.length;
    pixels.data[index + 3] = ink > threshold ? pixels.data[index + 3] : 0;
    pixels.data[index] = pixels.data[index + 1] = pixels.data[index + 2] = 0;
  }
  context.putImageData(pixels, 0, 0);
  return canvas.toDataURL();
}

/** Decorative, single-ink enlargement behind the unaltered color portrait. */
export default function CharacterPrintBackdrop({ src, color, reducedMotion }: { src: string; color?: string; reducedMotion: boolean | null }) {
  const [mask, setMask] = useState<string | null>(null);
  const [useCors, setUseCors] = useState(true);
  const palette = getCharacterPalette(color);

  return <motion.div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden @3xl/character:-inset-x-[12%] @3xl/character:-top-[12%] @3xl/character:bottom-0" initial={{ opacity: 0 }} animate={{ opacity: PRINT_OPACITY }} exit={{ opacity: 0 }} transition={{ duration: reducedMotion ? 0 : PRINT_REVEAL_DURATION }}>
    <div className="absolute inset-0" style={{ maskImage: 'linear-gradient(90deg, transparent, black 38%), linear-gradient(180deg, black 55%, transparent 98%)', maskComposite: 'intersect' }}>
      <div className="absolute -top-[6%] left-[18%] aspect-square w-[125%] @3xl/character:left-[12%] @3xl/character:w-[140%]">
        <Image key={String(useCors)} src={src} alt="" fill sizes="(max-width: 48rem) 100vw, 70vw" crossOrigin={useCors ? 'anonymous' : undefined} className={`object-cover object-top grayscale ${mask ? 'opacity-0' : 'opacity-50'}`} onError={() => { if (useCors) setUseCors(false); }} onLoad={(event) => {
          if (!useCors) return;
          try { setMask(printMask(event.currentTarget)); }
          catch { /* Images without CORS retain a quiet grayscale fallback. */ }
        }} />
        {mask && <div className="absolute inset-0" style={{ backgroundColor: palette.dust, maskImage: `url(${JSON.stringify(mask)})`, maskSize: '100% 100%', maskRepeat: 'no-repeat' }} />}
      </div>
    </div>
  </motion.div>;
}
