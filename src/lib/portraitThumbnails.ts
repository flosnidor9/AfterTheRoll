import type { CharacterCrop } from './data/characters';
import type { PortraitCategoryDraft, preparePortraitCategories } from './characterPortraits';
import { EXPRESSION_THUMBNAIL_QUALITY, EXPRESSION_THUMBNAIL_SIZE, portraitCropBounds } from './portraitCrop';

async function thumbnailFile(source: Blob, crop: CharacterCrop): Promise<File> {
  const image = new window.Image();
  const url = URL.createObjectURL(source);
  try {
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('표정 썸네일을 만들 이미지를 읽을 수 없습니다.'));
      image.src = url;
    });
    const { x, y, size } = portraitCropBounds(image.naturalWidth, image.naturalHeight, crop);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = EXPRESSION_THUMBNAIL_SIZE;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('표정 썸네일을 만들 수 없습니다.');
    context.drawImage(image, x, y, size, size, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(
      (result) => result ? resolve(result) : reject(new Error('표정 썸네일 저장에 실패했습니다.')),
      'image/webp', EXPRESSION_THUMBNAIL_QUALITY / 100,
    ));
    return new File([blob], 'thumbnail.webp', { type: 'image/webp' });
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Generate sequentially to keep memory bounded when many full-size images are uploaded. */
export async function preparePortraitThumbnails(
  characterId: string,
  prepared: ReturnType<typeof preparePortraitCategories>,
  drafts: PortraitCategoryDraft[],
  crop: CharacterCrop,
  options: { primaryFile?: File | null; regenerate?: boolean } = {},
) {
  const assets = [...prepared.assets];
  const categories = [];
  for (const [categoryIndex, category] of prepared.categories.entries()) {
    const expressions = [];
    for (const [expressionIndex, expression] of category.expressions.entries()) {
      const draft = drafts[categoryIndex].expressions[expressionIndex];
      const file = categoryIndex === 0 && expressionIndex === 0 ? options.primaryFile ?? draft.file : draft.file;
      if (expression.thumbnail && !file && !options.regenerate) {
        expressions.push(expression);
        continue;
      }
      let source: Blob;
      if (file) source = file;
      else {
        const response = await fetch(draft.src);
        if (!response.ok) throw new Error(`${expression.name} 표정 이미지를 불러오지 못했습니다.`);
        source = await response.blob();
      }
      const thumbnail = `/images/characters/${characterId}/thumbnails/${crypto.randomUUID()}.webp`;
      assets.push({ src: thumbnail, file: await thumbnailFile(source, crop) });
      expressions.push({ ...expression, thumbnail });
    }
    categories.push({ ...category, expressions });
  }
  return { categories, assets };
}
