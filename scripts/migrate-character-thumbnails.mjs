import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { EXPRESSION_THUMBNAIL_SIZE, EXPRESSION_THUMBNAIL_QUALITY, portraitCropBounds } from '../src/lib/portraitCrop.ts';

function assetPath(publicRoot, src) {
  const prefix = '/images/characters/';
  const offset = src.indexOf(prefix);
  if (offset < 0 || /^https?:/i.test(src)) throw new Error(`Expected a local character image: ${src}`);
  const root = path.resolve(publicRoot, 'images', 'characters');
  const target = path.resolve(root, src.slice(offset + prefix.length));
  if (!target.startsWith(`${root}${path.sep}`)) throw new Error(`Image is outside the character directory: ${src}`);
  return target;
}

/** Originals remain intact; the index is written only after every thumbnail succeeds. */
export async function migrateCharacterThumbnails(indexPath, publicRoot) {
  const archive = JSON.parse(await fs.readFile(indexPath, 'utf8'));
  let generated = 0;
  let originalBytes = 0;
  let thumbnailBytes = 0;
  for (const character of archive.characters ?? []) {
    const categories = character.portraitCategories?.filter((category) => category.expressions.length) ?? [];
    if (!categories.length) categories.push({ id: 'default', name: '기본', expressions: [{ id: 'default', name: '기본', src: character.portrait.original }] });
    const crop = character.portrait.crop ?? { x: 0, y: 0, zoom: 1 };
    for (const category of categories) for (const expression of category.expressions) {
      if (expression.thumbnail) {
        try { await fs.access(assetPath(publicRoot, expression.thumbnail)); continue; }
        catch (error) { if (error.code !== 'ENOENT') throw error; }
      }
      const source = await fs.readFile(assetPath(publicRoot, expression.src));
      const digest = createHash('sha256').update(source).update(JSON.stringify({ crop, size: EXPRESSION_THUMBNAIL_SIZE, quality: EXPRESSION_THUMBNAIL_QUALITY })).digest('hex').slice(0, 20);
      const thumbnail = `/images/characters/${character.id}/thumbnails/${digest}.webp`;
      const output = assetPath(publicRoot, thumbnail);
      const image = sharp(source).autoOrient();
      // Materialize orientation before using its dimensions for the shared crop math.
      const oriented = await image.png().toBuffer({ resolveWithObject: true });
      const bounds = portraitCropBounds(oriented.info.width, oriented.info.height, crop);
      const side = Math.max(1, Math.floor(bounds.size));
      const buffer = await sharp(oriented.data).extract({
        left: Math.min(oriented.info.width - side, Math.round(bounds.x)),
        top: Math.min(oriented.info.height - side, Math.round(bounds.y)),
        width: side, height: side,
      }).resize(EXPRESSION_THUMBNAIL_SIZE, EXPRESSION_THUMBNAIL_SIZE).webp({ quality: EXPRESSION_THUMBNAIL_QUALITY }).toBuffer();
      await fs.mkdir(path.dirname(output), { recursive: true });
      await fs.writeFile(output, buffer);
      expression.thumbnail = thumbnail;
      generated++;
      originalBytes += source.length;
      thumbnailBytes += buffer.length;
    }
    character.portraitCategories = categories;
  }
  await fs.writeFile(indexPath, `${JSON.stringify(archive, null, 2)}\n`);
  return { generated, originalBytes, thumbnailBytes };
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  const [indexPath, publicRoot] = process.argv.slice(2);
  if (!indexPath || !publicRoot) throw new Error('Usage: node scripts/migrate-character-thumbnails.mjs <characters.json> <public-root>');
  console.log(JSON.stringify(await migrateCharacterThumbnails(indexPath, publicRoot)));
}
