'use client';

import { type ReactNode, useEffect, useState } from 'react';
import Image from '@/components/ArchiveImage';
import { addPortraitImages, removePortraitExpression, type PortraitCategoryDraft } from '@/lib/characterPortraits';

type ExpressionDraft = PortraitCategoryDraft['expressions'][number];
const ACCEPT_IMAGES = 'image/jpeg,image/png,image/webp,image/gif,image/apng';

function ExpressionPreview({ expression }: { expression: ExpressionDraft }) {
  const [preview, setPreview] = useState(expression.src);
  useEffect(() => {
    if (!expression.file) return;
    const url = URL.createObjectURL(expression.file);
    const frame = requestAnimationFrame(() => setPreview(url));
    return () => { cancelAnimationFrame(frame); URL.revokeObjectURL(url); };
  }, [expression.file, expression.src]);
  const src = expression.file ? preview : expression.src;
  return <div className="relative h-[4rem] w-[3rem] shrink-0 overflow-hidden rounded bg-white/50">{src && <Image src={src} alt={`${expression.name} 미리보기`} fill sizes="3rem" className="object-contain" />}</div>;
}

export default function PortraitCategoriesEditor({ value, onChange, primaryPreview }: { value: PortraitCategoryDraft[]; onChange: (value: PortraitCategoryDraft[]) => void; primaryPreview?: ReactNode }) {
  const update = (id: string, changes: Partial<PortraitCategoryDraft>) => onChange(value.map((category) => category.id === id ? { ...category, ...changes } : category));
  return <section className="space-y-[0.75rem]">
    <div className="flex flex-wrap items-center justify-between gap-[0.5rem]">
      <h3 className="pc-field-label mb-0">포트레이트 카테고리 · 표정</h3>
      <button type="button" className="pc-link" onClick={() => onChange([...value, { id: crypto.randomUUID(), name: '', expressions: [] }])}>+ 카테고리 추가</button>
    </div>
    <p className="text-xs leading-relaxed text-[var(--atr-soft)]">첫 번째 카테고리와 첫 번째 이미지가 기본으로 표시됩니다. 여러 장을 한 번에 추가할 수 있습니다.</p>
    {value.map((category, categoryIndex) => <fieldset key={category.id} className="min-w-0 space-y-[0.65rem] rounded-[0.5rem] border border-[var(--atr-line)] p-[0.75rem]">
      <legend className="px-[0.25rem] text-xs text-[var(--atr-muted)]">{category.name || '새 카테고리'}</legend>
      <div className="flex items-center gap-[0.5rem]">
        <input className="pc-field min-w-0" aria-label="카테고리 이름" placeholder="예: 평상복" value={category.name} onChange={(event) => update(category.id, { name: event.target.value })} />
        {categoryIndex > 0 && <button type="button" className="pc-link shrink-0" aria-label={`${category.name || '새'} 카테고리 삭제`} onClick={() => onChange(value.filter((item) => item.id !== category.id))}>삭제</button>}
      </div>
      {category.expressions.map((expression, expressionIndex) => {
        if (!expression.src && !expression.file) return null;
        const primary = categoryIndex === 0 && expressionIndex === 0;
        return <div key={expression.id} className="space-y-[0.65rem]">
          <div className="flex items-center gap-[0.5rem]">
            <ExpressionPreview expression={expression} />
            <input className="pc-field min-w-0" aria-label={`${category.name} 표정 이름`} value={expression.name} onChange={(event) => update(category.id, { expressions: category.expressions.map((item) => item.id === expression.id ? { ...item, name: event.target.value } : item) })} />
            <button type="button" className="pc-link shrink-0" aria-label={`${expression.name} 표정 삭제`} onClick={() => update(category.id, removePortraitExpression(category, expression.id, categoryIndex === 0))}>삭제</button>
          </div>
          {primary && primaryPreview}
        </div>;
      })}
      <label className="block space-y-[0.35rem] text-xs text-[var(--atr-muted)]">
        <span>표정 이미지 추가 (여러 장 선택 가능)</span>
        <input type="file" accept={ACCEPT_IMAGES} multiple className="block w-full min-w-0 text-xs file:mr-[0.5rem] file:rounded file:border file:border-[var(--atr-line)] file:bg-white/60 file:p-[0.4rem] file:text-[var(--atr-muted)]" onChange={(event) => {
          update(category.id, addPortraitImages(category, Array.from(event.target.files ?? [])));
          event.target.value = '';
        }} />
      </label>
    </fieldset>)}
  </section>;
}
