const DEFAULT_COLOR = '#b58a9c';
const MUTED_SATURATION = 0.78;
const DUST_DEPTH = 0.5;
const SILHOUETTE_DEPTH = 0.38;
const HIGHLIGHT_WHITE = 0.86;

type Rgb = [number, number, number];

function channels(color?: string): Rgb {
  const expanded = color && /^#[\da-f]{3}$/i.test(color)
    ? `#${[...color.slice(1)].map((channel) => channel.repeat(2)).join('')}`
    : color;
  const source = expanded && /^#[\da-f]{6}$/i.test(expanded) ? expanded : DEFAULT_COLOR;
  return [1, 3, 5].map((offset) => Number.parseInt(source.slice(offset, offset + 2), 16)) as Rgb;
}

function rgb(values: Rgb, alpha = 1) {
  return `rgba(${values.map(Math.round).join(', ')}, ${alpha})`;
}

export function characterWash(color: string | undefined, alpha: number) {
  return rgb(channels(color), alpha);
}

/** One hue supplies the accent, dark silhouette and visible dust on a light stage. */
export function getCharacterPalette(color?: string) {
  const source = channels(color);
  const average = source.reduce((total, value) => total + value, 0) / source.length;
  const muted = source.map((value) => average + (value - average) * MUTED_SATURATION) as Rgb;
  // Normalizing the strongest channel keeps pale pink and mint visible as dust.
  const peak = Math.max(...muted, 1);
  const dust = muted.map((value) => value / peak * 255 * DUST_DEPTH) as Rgb;
  const silhouette = muted.map((value) => value / peak * 255 * SILHOUETTE_DEPTH) as Rgb;
  const highlight = muted.map((value) => value + (255 - value) * HIGHLIGHT_WHITE) as Rgb;
  return {
    accent: rgb(dust),
    dust: rgb(dust),
    dustGlow: rgb(muted, 0.42),
    silhouette: rgb(silhouette),
    highlight: rgb(highlight),
  };
}
