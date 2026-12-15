import type { Character, CharacterPortraitCategory } from './data/characters';

export type PortraitAsset = { file: File; src: string };
export type PortraitCategoryDraft = Omit<CharacterPortraitCategory, 'expressions'> & {
  expressions: (CharacterPortraitCategory['expressions'][number] & { file?: File })[];
};

export function movePortraitItem<T>(items: T[], index: number, direction: -1 | 1): T[] {
  const target = index + direction;
  if (index < 0 || index >= items.length || target < 0 || target >= items.length) return items;
  const reordered = [...items];
  [reordered[index], reordered[target]] = [reordered[target], reordered[index]];
  return reordered;
}

export function replacePortraitImage(category: PortraitCategoryDraft, expressionId: string, file: File): PortraitCategoryDraft {
  return { ...category, expressions: category.expressions.map((expression) => expression.id === expressionId ? { ...expression, file } : expression) };
}

export function createDefaultPortraitCategory(src = ''): CharacterPortraitCategory {
  return { id: 'default', name: '기본', expressions: [{ id: 'default', name: '기본', src }] };
}

export function getPortraitCategories(character: Character): CharacterPortraitCategory[] {
  const categories = (character.portraitCategories ?? []).filter((category) => category.expressions.length > 0);
  if (categories.length) return categories;
  const fallback = createDefaultPortraitCategory(character.portrait.original);
  fallback.expressions[0].thumbnail = character.portrait.cropped;
  return [fallback];
}

export function createPortraitCategoryDrafts(character?: Character): PortraitCategoryDraft[] {
  return character ? getPortraitCategories(character) : [createDefaultPortraitCategory()];
}

export function addPortraitImages(category: PortraitCategoryDraft, files: File[]): PortraitCategoryDraft {
  const expressions = [...category.expressions];
  for (const file of files) {
    const emptyIndex = expressions.findIndex((expression) => !expression.src && !expression.file);
    if (emptyIndex >= 0) expressions[emptyIndex] = { ...expressions[emptyIndex], file };
    else expressions.push({ id: crypto.randomUUID(), name: file.name.replace(/\.[^.]+$/, ''), src: '', file });
  }
  return { ...category, expressions };
}

export function removePortraitExpression(category: PortraitCategoryDraft, expressionId: string, required = false): PortraitCategoryDraft {
  const expressions = category.expressions.filter((expression) => expression.id !== expressionId);
  return { ...category, expressions: required && !expressions.length ? createDefaultPortraitCategory().expressions : expressions };
}

export function preparePortraitCategories(characterId: string, drafts: PortraitCategoryDraft[], primarySrc?: string) {
  if (!drafts.length) throw new Error('기본 카테고리를 추가해 주세요.');
  const assets: PortraitAsset[] = [];
  const categories = drafts.map((category, categoryIndex): CharacterPortraitCategory => {
    if (!category.name.trim() || !category.expressions.length) {
      throw new Error('포트레이트 카테고리 이름과 표정 이미지를 추가해 주세요.');
    }
    return {
      id: category.id,
      name: category.name.trim(),
      expressions: category.expressions.map((expression, expressionIndex) => {
        if (!expression.name.trim()) throw new Error('표정 이름을 입력해 주세요.');
        const primary = categoryIndex === 0 && expressionIndex === 0 && primarySrc;
        const extension = expression.file?.name.split('.').pop()?.toLowerCase() ?? 'webp';
        const revision = expression.file && expression.src ? `-${crypto.randomUUID()}` : '';
        const src = primary || (expression.file
          ? `/images/characters/${characterId}/portraits/${expression.id}${revision}.${extension}`
          : expression.src);
        if (!src) throw new Error('표정 이미지를 선택해 주세요.');
        if (expression.file && !primary) assets.push({ file: expression.file, src });
        return { id: expression.id, name: expression.name.trim(), src, ...(!expression.file && expression.thumbnail && (!primary || primary === expression.src) ? { thumbnail: expression.thumbnail } : {}) };
      }),
    };
  });
  return { categories, assets };
}
