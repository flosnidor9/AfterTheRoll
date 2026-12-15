'use client';

import { type ReactNode, useEffect, useState } from 'react';
import Image from '@/components/ArchiveImage';
import { Reorder } from 'framer-motion';
import PortraitReorderItem from './PortraitReorderItem';
import { addPortraitImages, movePortraitItem, removePortraitExpression, replacePortraitImage, type PortraitCategoryDraft } from '@/lib/characterPortraits';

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
    <p className="text-xs leading-relaxed text-[var(--atr-soft)]">점 모양 손잡이를 드래그해 카테고리와 사진 순서를 바꿀 수 있습니다. 손잡이에 키보드 포커스를 두고 ↑ ↓ 키로도 이동할 수 있습니다. 첫 번째 카테고리의 첫 사진이 대표 사진으로 표시됩니다.</p>
    <Reorder.Group as="div" axis="y" values={value.map((category) => category.id)} onReorder={(ids) => onChange(ids.map((id) => value.find((category) => category.id === id)!))} className="space-y-[0.75rem]">
    {value.map((category, categoryIndex) => <PortraitReorderItem key={category.id} id={category.id} label={`${category.name || '새'} 카테고리`} onMove={(direction) => onChange(movePortraitItem(value, categoryIndex, direction))}>
      {(categoryHandle) => <fieldset className="min-w-0 space-y-[0.65rem] rounded-[0.5rem] border border-[var(--atr-line)] bg-[var(--atr-bg)] p-[0.75rem]">
      <legend className="px-[0.25rem] text-xs text-[var(--atr-muted)]">{category.name || '새 카테고리'}</legend>
      <div className="flex items-center gap-[0.5rem]">
        {categoryHandle}
        <input className="pc-field min-w-0" aria-label="카테고리 이름" placeholder="예: 평상복" value={category.name} onChange={(event) => update(category.id, { name: event.target.value })} />
        {categoryIndex > 0 && <button type="button" className="pc-link shrink-0" aria-label={`${category.name || '새'} 카테고리 삭제`} onClick={() => onChange(value.filter((item) => item.id !== category.id))}>삭제</button>}
      </div>
      <Reorder.Group as="div" axis="y" values={category.expressions.map((expression) => expression.id)} onReorder={(ids) => update(category.id, { expressions: ids.map((id) => category.expressions.find((expression) => expression.id === id)!) })} className="space-y-[0.65rem]">
      {category.expressions.map((expression, expressionIndex) => {
        if (!expression.src && !expression.file) return null;
        return <PortraitReorderItem key={expression.id} id={expression.id} label={`${category.name} ${expression.name} 사진`} onMove={(direction) => update(category.id, { expressions: movePortraitItem(category.expressions, expressionIndex, direction) })}>
          {(expressionHandle) => <div className="flex flex-wrap items-center gap-[0.5rem] rounded bg-white/50 p-[0.35rem]">
            {expressionHandle}
            <ExpressionPreview expression={expression} />
            <input className="pc-field min-w-0 flex-1" aria-label={`${category.name} 표정 이름`} value={expression.name} onChange={(event) => update(category.id, { expressions: category.expressions.map((item) => item.id === expression.id ? { ...item, name: event.target.value } : item) })} />
            <label className="pc-link relative shrink-0 cursor-pointer focus-within:outline focus-within:outline-2">
              사진 교체
              <input type="file" accept={ACCEPT_IMAGES} className="sr-only" aria-label={`${category.name} ${expression.name} 사진 교체`} onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) update(category.id, replacePortraitImage(category, expression.id, file));
                event.target.value = '';
              }} />
            </label>
            <button type="button" className="pc-link shrink-0" aria-label={`${expression.name} 표정 삭제`} onClick={() => update(category.id, removePortraitExpression(category, expression.id, categoryIndex === 0))}>삭제</button>
          </div>}
        </PortraitReorderItem>;
      })}
      </Reorder.Group>
      {categoryIndex === 0 && primaryPreview}
      <label className="block space-y-[0.35rem] text-xs text-[var(--atr-muted)]">
        <span>표정 이미지 추가 (여러 장 선택 가능)</span>
        <input type="file" accept={ACCEPT_IMAGES} multiple className="block w-full min-w-0 text-xs file:mr-[0.5rem] file:rounded file:border file:border-[var(--atr-line)] file:bg-white/60 file:p-[0.4rem] file:text-[var(--atr-muted)]" onChange={(event) => {
          update(category.id, addPortraitImages(category, Array.from(event.target.files ?? [])));
          event.target.value = '';
        }} />
      </label>
    </fieldset>}
    </PortraitReorderItem>)}
    </Reorder.Group>
  </section>;
}
