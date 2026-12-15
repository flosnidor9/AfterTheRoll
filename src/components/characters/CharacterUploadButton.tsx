"use client";

/* eslint-disable @next/next/no-img-element */
import {
  ChangeEvent,
  CSSProperties,
  PointerEvent,
  WheelEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { useAuth } from "@/contexts/AuthContext";
import type { Character, CharacterLink, CocCharacterData, InsaneCharacterData, ShinobigamiCharacterData } from "@/lib/data/characters";
import { characterImagePaths, characterStickerPaths, uploadCharacter } from "@/lib/characterUpload";
import { savePrivateCharacterLinks } from '@/lib/data/firebasePrivateCharacterLinks';
import CharacterSessionSelector from '@/components/characters/CharacterSessionSelector';
import StickerPreview from '@/components/characters/StickerPreview';
import PortraitCategoriesEditor from './PortraitCategoriesEditor';
import { createPortraitCategoryDrafts, preparePortraitCategories, type PortraitCategoryDraft } from '@/lib/characterPortraits';
import { preparePortraitThumbnails } from '@/lib/portraitThumbnails';
import { subscribeToPlaysOptions } from '@/lib/data/firebasePlays';
import { isCocRule, isInsaneRule, isShinobigamiRule, parseCocofoliaCharacter } from '@/lib/cocofoliaCharacter';

const OUTPUT_SIZE = 1024;
const MAX_ZOOM = 3;
type Crop = { x: number; y: number; zoom: number };
type Profile = {
  name: string;
  alias: string;
  catchphrase: string;
  color: string;
  age: string;
  gender: string;
  heightWeight: string;
  occupation: string;
  personality: string;
};
const EMPTY: Profile = {
  name: "",
  alias: "",
  catchphrase: "",
  color: "",
  age: "",
  gender: "",
  heightWeight: "",
  occupation: "",
  personality: "",
};
const DEFAULT_CROP: Crop = { x: 0, y: 0, zoom: 1 };
const DEFAULT_STICKER_SIZE = 1;
const STICKER_SIZE_MIN = 0.5;
const STICKER_SIZE_MAX = 1.8;
const STICKER_SIZE_STEP = 0.1;
const clamp = (value: number) => Math.max(-1, Math.min(1, value));

async function cropPortrait(file: File, crop: Crop) {
  const image = new Image();
  const url = URL.createObjectURL(file);
  try {
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () =>
        reject(new Error("선택한 이미지를 읽을 수 없습니다."));
      image.src = url;
    });
    const size = Math.min(image.naturalWidth, image.naturalHeight) / crop.zoom;
    const x = Math.max(
      0,
      Math.min(
        image.naturalWidth - size,
        ((image.naturalWidth - size) / 2) * (1 + crop.x),
      ),
    );
    const y = Math.max(
      0,
      Math.min(
        image.naturalHeight - size,
        ((image.naturalHeight - size) / 2) * (1 + crop.y),
      ),
    );
    const canvas = document.createElement("canvas");
    canvas.width = OUTPUT_SIZE;
    canvas.height = OUTPUT_SIZE;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("이미지를 자를 수 없습니다.");
    context.drawImage(image, x, y, size, size, 0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(
        (blob) =>
          blob
            ? resolve(blob)
            : reject(new Error("이미지를 만들지 못했습니다.")),
        "image/webp",
        0.9,
      ),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

function CropPreview({
  file,
  crop,
  onCropChange,
}: {
  file: File;
  crop: Crop;
  onCropChange: (crop: Crop) => void;
}) {
  const [src, setSrc] = useState("");
  const [size, setSize] = useState({ width: 0, height: 0 });
  const stage = useRef<HTMLDivElement>(null);
  const start = useRef<{ x: number; y: number; crop: Crop } | null>(null);
  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    const preventScroll = (event: globalThis.WheelEvent) => event.preventDefault();
    element.addEventListener('wheel', preventScroll, { passive: false });
    return () => element.removeEventListener('wheel', preventScroll);
  }, []);
  useEffect(() => {
    const reader = new FileReader();
    reader.onload = () => setSrc(String(reader.result));
    reader.readAsDataURL(file);
    return () => reader.abort();
  }, [file]);
  const landscape = size.width >= size.height;
  const frameW = size.width
    ? landscape
      ? ((size.height / size.width) * 100) / crop.zoom
      : 100 / crop.zoom
    : 100;
  const frameH = size.height
    ? landscape
      ? 100 / crop.zoom
      : ((size.width / size.height) * 100) / crop.zoom
    : 100;
  const left = ((crop.x + 1) / 2) * (100 - frameW);
  const top = ((crop.y + 1) / 2) * (100 - frameH);
  function move(event: PointerEvent<HTMLDivElement>) {
    const origin = start.current;
    const rect = stage.current?.getBoundingClientRect();
    if (!origin || !rect) return;
    const roomX = rect.width * (1 - frameW / 100);
    const roomY = rect.height * (1 - frameH / 100);
    const dx = event.clientX - origin.x;
    const dy = event.clientY - origin.y;
    const newCrop = { ...origin.crop };
    if (roomX > 0) newCrop.x = clamp(origin.crop.x + dx / (roomX / 2));
    if (roomY > 0) newCrop.y = clamp(origin.crop.y + dy / (roomY / 2));
    onCropChange(newCrop);
  }
  function zoomAt(clientX: number, clientY: number, nextZoom: number) {
    const rect = stage.current?.getBoundingClientRect();
    if (!rect || !size.width || !size.height) return;
    const zoom = Math.max(1, Math.min(MAX_ZOOM, nextZoom));
    const oldSide = Math.min(size.width, size.height) / crop.zoom;
    const newSide = Math.min(size.width, size.height) / zoom;
    const oldLeft = ((size.width - oldSide) * (1 + crop.x)) / 2;
    const oldTop = ((size.height - oldSide) * (1 + crop.y)) / 2;
    const pointerX = ((clientX - rect.left) / rect.width) * size.width;
    const pointerY = ((clientY - rect.top) / rect.height) * size.height;
    const ratioX = (pointerX - oldLeft) / oldSide;
    const ratioY = (pointerY - oldTop) / oldSide;
    const newLeft = Math.max(
      0,
      Math.min(size.width - newSide, pointerX - ratioX * newSide),
    );
    const newTop = Math.max(
      0,
      Math.min(size.height - newSide, pointerY - ratioY * newSide),
    );
    onCropChange({
      x:
        size.width === newSide
          ? 0
          : clamp((newLeft / (size.width - newSide)) * 2 - 1),
      y:
        size.height === newSide
          ? 0
          : clamp((newTop / (size.height - newSide)) * 2 - 1),
      zoom,
    });
  }
  function onWheel(event: WheelEvent<HTMLDivElement>) {
    event.preventDefault();
    zoomAt(
      event.clientX,
      event.clientY,
      crop.zoom + (event.deltaY < 0 ? 0.1 : -0.1),
    );
  }
  return (
    <section>
      <div className="mb-[0.35rem] flex justify-between gap-[0.5rem]">
        <p className="pc-field-label mb-0">1:1 외형 크롭</p>
        <p className="afterroll-meta text-[0.68rem] text-[var(--atr-soft)]">
          드래그·휠로 위치와 확대를 조절하세요
        </p>
      </div>
      <div className="pc-upload-zone flex justify-center p-[0.4rem]">
        <div
          ref={stage}
          className="relative touch-none select-none overflow-hidden bg-[rgba(200,121,147,0.14)]"
          style={{
            width:
              size.width && !landscape
                ? `${Math.min(24, (24 * size.width) / size.height)}rem`
                : "100%",
            maxWidth: "100%",
          }}
          onWheel={onWheel}
          onPointerMove={move}
          onPointerUp={() => {
            start.current = null;
          }}
          onPointerCancel={() => {
            start.current = null;
          }}
        >
          {src && (
            <img
              src={src}
              alt="선택한 외형 원본 미리보기"
              className="block h-auto w-full"
              draggable={false}
              onLoad={(event) =>
                setSize({
                  width: event.currentTarget.naturalWidth,
                  height: event.currentTarget.naturalHeight,
                })
              }
            />
          )}
          {size.width > 0 && (
            <div
              className="pc-crop-frame absolute cursor-grab border-[0.12rem] border-white active:cursor-grabbing"
              style={{
                left: `${left}%`,
                top: `${top}%`,
                width: `${frameW}%`,
                height: `${frameH}%`,
              }}
              onPointerDown={(event) => {
                event.preventDefault();
                event.currentTarget.setPointerCapture(event.pointerId);
                start.current = { x: event.clientX, y: event.clientY, crop };
              }}
            />
          )}
        </div>
      </div>
      <label className="mt-[0.55rem] block">
        <span className="pc-field-label">
          확대 <output className="ml-[0.25rem]">{crop.zoom.toFixed(1)}×</output>
        </span>
        <input
          className="w-full accent-[var(--atr-muted)]"
          type="range"
          min="1"
          max={MAX_ZOOM}
          step="0.1"
          value={crop.zoom}
          onChange={(event) =>
            zoomAt(
              (stage.current?.getBoundingClientRect().left ?? 0) +
                (stage.current?.clientWidth ?? 0) / 2,
              (stage.current?.getBoundingClientRect().top ?? 0) +
                (stage.current?.clientHeight ?? 0) / 2,
              Number(event.target.value),
            )
          }
        />
      </label>
    </section>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  return (
    <label>
      <span className="pc-field-label">{label}</span>
      <input
        className="pc-field"
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
      />
    </label>
  );
}

function CocCharacteristics({ characteristics }: { characteristics: CocCharacterData['characteristics'] }) {
  if (!characteristics.length) return null;
  return <section className="rounded-[0.45rem] border border-dashed border-[var(--atr-line)] p-[0.7rem]"><p className="pc-field-label">특성치</p><dl className="mt-[0.45rem] grid grid-cols-3 gap-x-[0.7rem] gap-y-[0.35rem] sm:grid-cols-5">{characteristics.map((stat) => <div key={stat.label} className="flex items-baseline gap-[0.35rem]"><dt className="afterroll-meta text-[0.68rem] text-[var(--atr-soft)]">{stat.label}</dt><dd className="afterroll-meta text-[0.75rem] text-[var(--atr-text)]">{stat.value}</dd></div>)}</dl></section>;
}

function ShinobigamiImportedValues({ value }: { value: ShinobigamiCharacterData | undefined }) {
  if (!value) return null;
  const facts = [['계급', value.rank], ['유파 / 하위 유파', [value.faction, value.subfaction].filter(Boolean).join(' · ')]] as const;
  return <section className="rounded-[0.45rem] border border-dashed border-[var(--atr-line)] p-[0.7rem]"><p className="pc-field-label">룰 정보</p>{facts.some(([, fieldValue]) => fieldValue) && <dl className="mt-[0.45rem] grid grid-cols-2 gap-x-[0.7rem] gap-y-[0.35rem]">{facts.filter(([, fieldValue]) => fieldValue).map(([label, fieldValue]) => <div key={label}><dt className="afterroll-meta text-[0.68rem] text-[var(--atr-soft)]">{label}</dt><dd className="afterroll-meta text-[0.75rem] text-[var(--atr-text)]">{fieldValue}</dd></div>)}</dl>}{value.secretArt && <p className="afterroll-meta mt-[0.55rem] text-[0.76rem] text-[var(--atr-muted)]"><span className="text-[var(--atr-soft)]">오의</span> {value.secretArt.name} · {value.secretArt.type}</p>}{value.ninpo.length > 0 && <div className="mt-[0.55rem]"><p className="pc-field-label">인법</p><p className="afterroll-meta mt-[0.3rem] text-[0.72rem] leading-[1.6] text-[var(--atr-muted)]">{value.ninpo.join(' · ')}</p></div>}</section>;
}

function ColorField({ value, onChange }: { value?: string; onChange: (value: string) => void }) {
  const normalizedValue = value ?? '';
  const isHex = /^#[\da-f]{6}$/i.test(normalizedValue);
  return <label><span className="pc-field-label">Color</span><div className="flex items-center gap-[0.5rem]"><input className={isHex ? "pc-field pc-color-field min-w-0 flex-1" : "pc-field min-w-0 flex-1"} value={normalizedValue} onChange={(event) => onChange(event.target.value)} placeholder="#FFC0CB" style={isHex ? { "--pc-character-color": normalizedValue } as CSSProperties : undefined} /><span className="size-[1.8rem] shrink-0 rounded-full border border-[var(--atr-line-strong)] shadow-[inset_0_0_0_0.16rem_rgba(255,255,255,0.45)]" style={{ backgroundColor: isHex ? normalizedValue : 'transparent' }} aria-label={isHex ? `${normalizedValue} 색상 미리보기` : '색상 미리보기'} /></div></label>;
}

function InsaneImportedValues({ value }: { value: InsaneCharacterData | undefined }) {
  if (!value?.abilities.length) return null;
  return <section className="rounded-[0.45rem] border border-dashed border-[var(--atr-line)] p-[0.7rem]"><p className="pc-field-label">어빌리티</p><p className="afterroll-meta mt-[0.3rem] text-[0.72rem] leading-[1.6] text-[var(--atr-muted)]">{value.abilities.join(' · ')}</p></section>;
}

export default function CharacterUploadButton() {
  const { isAdmin } = useAuth();
  const [open, setOpen] = useState(false);
  const [portraitCategories, setPortraitCategories] = useState<PortraitCategoryDraft[]>(createPortraitCategoryDrafts);
  const file = portraitCategories[0]?.expressions[0]?.file ?? null;
  const [crop, setCrop] = useState(DEFAULT_CROP);
  const [profile, setProfile] = useState<Profile>(EMPTY);
  const [rule, setRule] = useState('');
  const [rules, setRules] = useState<string[]>([]);
  const [coc, setCoc] = useState<CocCharacterData | undefined>();
  const [shinobigami, setShinobigami] = useState<ShinobigamiCharacterData | undefined>();
  const [insane, setInsane] = useState<InsaneCharacterData | undefined>();
  const [links, setLinks] = useState<CharacterLink[]>([]);
  const [copyrightName, setCopyrightName] = useState('');
  const [copyrightUrl, setCopyrightUrl] = useState('');
  const [privateLinks, setPrivateLinks] = useState<CharacterLink[]>([]);
  const [stickerFiles, setStickerFiles] = useState<File[]>([]);
  const [stickerSizes, setStickerSizes] = useState<number[]>([]);
  const [stickerPreviews, setStickerPreviews] = useState<string[]>([]);
  const stickerInput = useRef<HTMLInputElement>(null);
  const [sessionKeys, setSessionKeys] = useState<string[]>([]);
  const [token, setToken] = useState("");
  const [status, setStatus] = useState("");
  const [saving, setSaving] = useState(false);
  const set = (key: keyof Profile) => (value: string) =>
    setProfile((current) => ({ ...current, [key]: value }));
  const resetForm = () => {
    setPortraitCategories(createPortraitCategoryDrafts());
    setCrop(DEFAULT_CROP);
    setProfile(EMPTY);
    setRule('');
    setCoc(undefined);
    setShinobigami(undefined);
    setInsane(undefined);
    setLinks([]);
    setCopyrightName('');
    setCopyrightUrl('');
    setPrivateLinks([]);
    setStickerFiles([]);
    setStickerSizes([]);
    setSessionKeys([]);
    setToken('');
    setStatus('');
    if (stickerInput.current) stickerInput.current.value = '';
  };
  useEffect(() => subscribeToPlaysOptions((options) => setRules(options.rules)), []);
  useEffect(() => {
    const urls = stickerFiles.map((file) => URL.createObjectURL(file));
    setStickerPreviews(urls);
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, [stickerFiles]);
  const importCocofolia = async () => {
    try {
      const imported = parseCocofoliaCharacter(await navigator.clipboard.readText(), rule);
      if (!imported) {
        const message = '클립보드에 선택한 룰의 코코포리아 캐릭터 API가 없습니다.';
        setStatus(message);
        window.alert(message);
        return;
      }
      setProfile((current) => ({ ...current, name: imported.name || current.name, catchphrase: imported.catchphrase || current.catchphrase, color: imported.color || current.color, age: imported.age || current.age, gender: imported.gender || current.gender, heightWeight: imported.heightWeight || current.heightWeight, occupation: imported.occupation || current.occupation, personality: imported.setting || current.personality }));
      setCoc(imported.coc);
      setShinobigami(imported.shinobigami);
      setInsane(imported.insane);
      setStatus('코코포리아 API에서 필요한 항목을 불러왔습니다.');
    } catch {
      setStatus('클립보드를 읽을 수 없습니다. 브라우저 권한을 확인해 주세요.');
    }
  };
  const addStickers = (event: ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(event.target.files ?? []);
    if (selectedFiles.length) {
      setStickerFiles((current) => [...current, ...selectedFiles]);
      setStickerSizes((current) => [...current, ...selectedFiles.map(() => DEFAULT_STICKER_SIZE)]);
    }
    event.target.value = '';
  };
  if (!isAdmin) return null;
  async function submit() {
    if (!file || !profile.name.trim() || !token.trim()) return;
    setSaving(true);
    setStatus("원본·외형·기록을 저장소에 올리는 중…");
    try {
      const id = `${
        profile.name
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, "-")
          .replace(/^-|-$/g, "") || "character"
      }-${Date.now()}`;
      const now = new Date().toISOString();
      const portraitPaths = characterImagePaths(id, file.name);
      const portraits = await preparePortraitThumbnails(id, preparePortraitCategories(id, portraitCategories, portraitPaths.original), portraitCategories, crop, { primaryFile: file });
      const character: Character = {
        id,
        ...profile,
        rule,
        coc,
        shinobigami,
        insane,
        copyright: copyrightName.trim()
          ? { name: copyrightName.trim(), ...(copyrightUrl.trim() ? { url: copyrightUrl.trim() } : {}) }
          : undefined,
        linkItems: links.filter((link) => link.name.trim() && link.url.trim()),
        stickers: characterStickerPaths(id, stickerFiles).map((sticker, index) => ({ ...sticker, size: stickerSizes[index] ?? DEFAULT_STICKER_SIZE })),
        links: {},
        portrait: { ...portraitPaths, crop },
        portraitCategories: portraits.categories,
        sessionKeys,
        createdAt: now,
        updatedAt: now,
      };
      await uploadCharacter(
        token.trim(),
        character,
        file,
        await cropPortrait(file, crop),
        stickerFiles,
        portraits.assets,
      );
      await savePrivateCharacterLinks(id, privateLinks);
      setStatus("올리기가 완료됐습니다. 배포가 시작됩니다.");
    } catch (error) {
      setStatus(
        error instanceof Error
          ? error.message
          : "업로드 중 오류가 발생했습니다.",
      );
    } finally {
      setSaving(false);
    }
  }
  return (
    <>
      <button
        type="button"
        className="pc-primary-button"
        onClick={() => setOpen(true)}
      >
        + 캐릭터 등록
      </button>
      {open &&
        createPortal(
          <AnimatePresence>
            <motion.div layoutRoot layoutScroll className="fixed inset-0 z-[100] overflow-y-auto bg-[rgba(76,51,61,0.34)] p-[0.7rem] backdrop-blur-[0.25rem]">
              <motion.section
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 18 }}
                className="pc-composer mx-auto my-[1rem] w-full max-w-[38rem] overflow-hidden"
              >
                <header className="flex items-center justify-between border-b border-[var(--atr-line)] px-[1.1rem] py-[0.9rem]">
                  <p className="afterroll-title text-[1.35rem] text-[var(--atr-text)]">
                    새 캐릭터 등록
                  </p>
                  <button
                    type="button"
                    className="afterroll-meta text-[0.8rem] text-[var(--atr-muted)]"
                    onClick={() => setOpen(false)}
                  >
                    닫기
                  </button>
                </header>
                <div className="space-y-[1rem] px-[1.1rem] py-[1rem]">
                  <PortraitCategoriesEditor
                    value={portraitCategories}
                    onChange={(next) => {
                      if ((next[0]?.expressions[0]?.file ?? null) !== file) setCrop(DEFAULT_CROP);
                      setPortraitCategories(next);
                    }}
                    primaryPreview={file && <CropPreview file={file} crop={crop} onCropChange={setCrop} />}
                  />
                  <section>
                    <label htmlFor="character-rule" className="pc-field-label">룰</label>
                    <select id="character-rule" value={rule} onChange={(event) => { setRule(event.target.value); setCoc(undefined); setShinobigami(undefined); setInsane(undefined); setStatus(''); }} className="pc-field mt-[0.35rem] max-w-[16rem] rounded-full py-[0.42rem]">
                      <option value="">룰 선택</option>
                      {rules.map((option) => <option key={option} value={option}>{option}</option>)}
                    </select>
                    {(isCocRule(rule) || isShinobigamiRule(rule) || isInsaneRule(rule)) && <div className="mt-[0.45rem] flex flex-wrap items-center gap-[0.55rem]"><button type="button" className="pc-link" onClick={() => void importCocofolia()}>코코포리아 API 붙여넣기</button><p className="afterroll-meta text-[0.68rem] text-[var(--atr-soft)]">클립보드의 캐릭터 API에서 이 룰에 필요한 항목만 채웁니다.</p></div>}
                  </section>
                  <section>
                    <p className="pc-field-label mb-[0.45rem]">기본 프로필</p>
                    <div className="grid gap-[0.75rem] sm:grid-cols-2">
                    <Field
                      label="이름 *"
                      value={profile.name}
                      onChange={set("name")}
                      placeholder="예: 키요"
                    />
                    <Field label="별칭" value={profile.alias} onChange={set("alias")} placeholder="예: 레이" />
                    <Field
                      label="나이"
                      value={profile.age}
                      onChange={set("age")}
                      placeholder="예: 20"
                    />
                    <Field
                      label="성별"
                      value={profile.gender}
                      onChange={set("gender")}
                      placeholder="예: 여성"
                    />
                    <Field label="키 / 몸무게" value={profile.heightWeight} onChange={set("heightWeight")} placeholder="예: 166cm/55kg" />
                    <Field label="직업" value={profile.occupation} onChange={set("occupation")} placeholder="예: 경찰보조 안드로이드" />
                    <Field label="한마디" value={profile.catchphrase} onChange={set("catchphrase")} placeholder="예: 무언가로 불리고 싶거든요," />
                    <ColorField value={profile.color} onChange={set("color")} />
                    <label className="sm:col-span-2">
                      <span className="pc-field-label">{isCocRule(rule) || isShinobigamiRule(rule) ? '설정' : '성격'}</span>
                      <textarea className="pc-field min-h-[5rem] resize-y" value={profile.personality} onChange={(event) => set("personality")(event.target.value)} />
                    </label>
                    <Field label="저작권" value={copyrightName} onChange={setCopyrightName} placeholder="예: 홍길동" />
                    <Field label="저작권 링크" value={copyrightUrl} onChange={setCopyrightUrl} placeholder="선택 · https://..." />
                    </div>
                  </section>
                  {isCocRule(rule) && <CocCharacteristics characteristics={coc?.characteristics ?? []} />}
                  {isShinobigamiRule(rule) && <ShinobigamiImportedValues value={shinobigami} />}
                  {isInsaneRule(rule) && <InsaneImportedValues value={insane} />}
                  <section>
                    <div className="mb-[0.45rem] flex items-center justify-between gap-[0.75rem]">
                      <div>
                        <p className="pc-field-label mb-0">스티커</p>
                        <p className="afterroll-meta mt-[0.15rem] text-[0.68rem] text-[var(--atr-soft)]">상세 카드의 가장자리에 붙습니다.</p>
                      </div>
                      <button type="button" className="pc-link" onClick={() => stickerInput.current?.click()}>
                        + 스티커 추가
                      </button>
                      <input ref={stickerInput} type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/svg+xml" multiple className="sr-only" onChange={addStickers} />
                    </div>
                    {stickerFiles.length > 0 && <ul className="space-y-[0.5rem]" aria-label="추가할 스티커">
                      {stickerFiles.map((sticker, index) => <li key={`${sticker.name}-${index}`} className="border-b border-dashed border-[var(--atr-line)] pb-[0.45rem] afterroll-meta text-[0.72rem] text-[var(--atr-muted)]"><div className="flex items-center justify-between gap-[0.75rem]"><span className="truncate">{sticker.name}</span><button type="button" className="pc-link shrink-0" onClick={() => { setStickerFiles((current) => current.filter((_, itemIndex) => itemIndex !== index)); setStickerSizes((current) => current.filter((_, itemIndex) => itemIndex !== index)); }}>제거</button></div><label className="mt-[0.3rem] flex items-center gap-[0.5rem]"><span className="shrink-0 text-[var(--atr-soft)]">크기 {Math.round((stickerSizes[index] ?? DEFAULT_STICKER_SIZE) * 100)}%</span><input className="w-full accent-[var(--atr-accent)]" type="range" min={STICKER_SIZE_MIN} max={STICKER_SIZE_MAX} step={STICKER_SIZE_STEP} value={stickerSizes[index] ?? DEFAULT_STICKER_SIZE} onChange={(event) => setStickerSizes((current) => current.map((size, itemIndex) => itemIndex === index ? Number(event.target.value) : size))} aria-label={`${sticker.name} 스티커 크기`} /></label></li>)}
                    </ul>}
                    {stickerPreviews.length > 0 && <StickerPreview stickers={stickerPreviews.map((src, index) => ({ src, size: stickerSizes[index] ?? DEFAULT_STICKER_SIZE }))} />}
                  </section>
                  <section>
                    <div className="mb-[0.45rem] flex items-center justify-between gap-[0.75rem]">
                      <p className="pc-field-label mb-0">링크</p>
                      <button type="button" className="pc-link" onClick={() => setLinks((current) => [...current, { name: "", url: "" }])}>+ 링크 추가</button>
                    </div>
                    <div className="space-y-[0.5rem]">
                      {links.map((link, index) => <div key={index} className="grid gap-[0.5rem] sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto]">
                        <input className="pc-field" value={link.name} onChange={(event) => setLinks((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, name: event.target.value } : item))} placeholder="이름" aria-label={`링크 ${index + 1} 이름`} />
                        <input className="pc-field" type="url" value={link.url} onChange={(event) => setLinks((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, url: event.target.value } : item))} placeholder="https://..." aria-label={`링크 ${index + 1} 주소`} />
                        <button type="button" className="pc-link justify-self-end sm:self-center" onClick={() => setLinks((current) => current.filter((_, itemIndex) => itemIndex !== index))} aria-label={`링크 ${index + 1} 삭제`}>삭제</button>
                      </div>)}
                    </div>
                  </section>
                  <section>
                    <div className="mb-[0.45rem] flex items-center justify-between gap-[0.75rem]">
                      <div>
                        <p className="pc-field-label mb-0">비공개 링크</p>
                        <p className="afterroll-meta mt-[0.15rem] text-[0.68rem] text-[var(--atr-soft)]">관리자 로그인 시에만 표시됩니다.</p>
                      </div>
                      <button type="button" className="pc-link" onClick={() => setPrivateLinks((current) => [...current, { name: "", url: "" }])}>+ 링크 추가</button>
                    </div>
                    <div className="space-y-[0.5rem]">
                      {privateLinks.map((link, index) => <div key={index} className="grid gap-[0.5rem] sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto]">
                        <input className="pc-field" value={link.name} onChange={(event) => setPrivateLinks((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, name: event.target.value } : item))} placeholder="이름" aria-label={`비공개 링크 ${index + 1} 이름`} />
                        <input className="pc-field" type="url" value={link.url} onChange={(event) => setPrivateLinks((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, url: event.target.value } : item))} placeholder="https://..." aria-label={`비공개 링크 ${index + 1} 주소`} />
                        <button type="button" className="pc-link justify-self-end sm:self-center" onClick={() => setPrivateLinks((current) => current.filter((_, itemIndex) => itemIndex !== index))} aria-label={`비공개 링크 ${index + 1} 삭제`}>삭제</button>
                      </div>)}
                    </div>
                  </section>
                  <CharacterSessionSelector value={sessionKeys} onChange={setSessionKeys} />
                  <label>
                    <span className="pc-field-label">GitHub access token</span>
                    <input
                      className="pc-field"
                      type="password"
                      value={token}
                      onChange={(event) => setToken(event.target.value)}
                      autoComplete="off"
                      placeholder="fine-grained token (Contents: Read and write)"
                    />
                  </label>
                  {status && (
                    <p className="afterroll-meta text-[0.72rem] text-[var(--atr-muted)]">
                      {status}
                    </p>
                  )}
                  <div className="flex justify-end gap-[0.45rem]">
                    <button
                      type="button"
                      className="pc-text-button"
                      disabled={saving}
                      onClick={resetForm}
                    >
                      초기화
                    </button>
                    <button
                      type="button"
                      disabled={
                        !file || !profile.name.trim() || !token.trim() || saving
                      }
                      className="pc-primary-button"
                      onClick={() => void submit()}
                    >
                      {saving ? "올리는 중…" : "올리기"}
                    </button>
                  </div>
                </div>
              </motion.section>
            </motion.div>
          </AnimatePresence>,
          document.body,
        )}
    </>
  );
}
