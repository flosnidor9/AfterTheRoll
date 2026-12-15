import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { addPortraitImages, movePortraitItem, replacePortraitImage, removePortraitExpression, createDefaultPortraitCategory, createPortraitCategoryDrafts, getPortraitCategories, preparePortraitCategories } from '../src/lib/characterPortraits.ts';
import { getCharacterPalette } from '../src/lib/characterPalette.ts';

const character = {
  id: 'aria', name: 'Aria', portrait: { original: '/original.png', cropped: '/crop.webp' },
  links: {}, sessionKeys: [], updatedAt: '2026-12-15',
  portraitCategories: [
    createDefaultPortraitCategory('/original.png'),
    { id: 'casual', name: 'Casual', expressions: [{ id: 'smile', name: 'Smile', src: '/smile.png' }, { id: 'sad', name: 'Sad', src: '/sad.png' }] },
    { id: 'formal', name: 'Formal', expressions: [{ id: 'neutral', name: 'Neutral', src: '/formal.png' }] },
  ],
};

test('replacing and reordering stored images preserves other images and saves the new order', () => {
  const drafts = createPortraitCategoryDrafts(character);
  const file = new File(['replacement'], 'replacement.png', { type: 'image/png' });
  const replaced = replacePortraitImage(drafts[1], 'sad', file);
  assert.equal(drafts[1].expressions[1].file, undefined, 'the saved character is not mutated');
  assert.equal(replaced.expressions[1].name, 'Sad');
  const reordered = { ...replaced, expressions: movePortraitItem(replaced.expressions, 1, -1) };
  const ordered = movePortraitItem([drafts[0], reordered, drafts[2]], 1, -1);
  const saved = preparePortraitCategories('aria', ordered);
  assert.deepEqual(saved.categories.map((category) => category.id), ['casual', 'default', 'formal']);
  assert.deepEqual(saved.categories[0].expressions.map((expression) => expression.id), ['sad', 'smile']);
  assert.equal(saved.assets[0].file, file);
  assert.notEqual(saved.categories[0].expressions[0].src, '/sad.png');
  assert.equal(saved.categories[0].expressions[1].src, '/smile.png');
  assert.equal(saved.categories[1].expressions[0].src, '/original.png', 'moving the primary never discards its image');
  assert.equal(movePortraitItem(ordered, 0, -1), ordered);
  assert.equal(movePortraitItem(ordered, ordered.length - 1, 1), ordered);
});

test('legacy portraits remain available and empty categories cannot enter the viewer', () => {
  const categories = getPortraitCategories({ ...character, portraitCategories: undefined });
  assert.equal(categories.length, 1);
  assert.equal(categories[0].expressions[0].src, '/original.png');
  assert.equal(getPortraitCategories({ ...character, portraitCategories: [{ id: 'empty', name: 'Empty', expressions: [] }] }).length, 1);
});

test('saving categories retains existing images and packages new files without draft objects', () => {
  const image = new File(['image'], 'happy.PNG', { type: 'image/png' });
  const drafts = [{ ...character.portraitCategories[1], expressions: [...character.portraitCategories[1].expressions, { id: 'new-smile', name: ' Happy ', file: image, src: '' }] }];
  const result = preparePortraitCategories('aria', drafts);
  assert.equal(result.categories[0].expressions[0].src, '/smile.png');
  assert.deepEqual(result.categories[0].expressions[2], { id: 'new-smile', name: 'Happy', src: '/images/characters/aria/portraits/new-smile.png' });
  assert.deepEqual(result.assets, [{ file: image, src: '/images/characters/aria/portraits/new-smile.png' }]);
  assert.equal(drafts[0].expressions[2].src, '');
  assert.throws(() => preparePortraitCategories('aria', [{ id: 'bad', name: '', expressions: [] }]));
  assert.throws(() => preparePortraitCategories('aria', [{ id: 'bad', name: 'Empty', expressions: [] }]));
});

test('registration starts with one default category and saves its first image inside it', () => {
  const drafts = createPortraitCategoryDrafts();
  assert.equal(drafts.length, 1);
  assert.equal(drafts[0].name, '기본');
  assert.equal(drafts[0].expressions[0].name, '기본');
  const original = '/images/characters/aria/original.png';
  const saved = preparePortraitCategories('aria', drafts, original);
  assert.equal(saved.categories.length, 1);
  assert.equal(saved.categories[0].expressions[0].src, original);
  assert.equal(saved.assets.length, 0, 'primary upload already stores this file');
  const categories = getPortraitCategories({ ...character, portraitCategories: saved.categories });
  assert.equal(categories.length, 1, 'no extra original category is prepended');
  assert.throws(() => preparePortraitCategories('aria', drafts), /이미지/);
  assert.throws(() => preparePortraitCategories('aria', []));
  drafts[0].name = 'Renamed';
  assert.equal(createPortraitCategoryDrafts()[0].name, '기본');
});

test('editing a legacy portrait places it inside the default category and retains added expressions', () => {
  const drafts = createPortraitCategoryDrafts({ ...character, portraitCategories: undefined });
  assert.equal(drafts.length, 1);
  assert.equal(drafts[0].expressions[0].src, '/original.png');
  const extra = new File(['smile'], 'smile.png', { type: 'image/png' });
  drafts[0].expressions.push({ id: 'extra', name: 'Smile', src: '', file: extra });
  const result = preparePortraitCategories('aria', drafts, '/replacement.png');
  assert.equal(result.categories[0].expressions[0].src, '/replacement.png');
  assert.equal(result.categories[0].expressions[1].src, '/images/characters/aria/portraits/extra.png');
  assert.equal(result.assets.length, 1);
  assert.equal(result.assets[0].file, extra);
});

test('a single stored category is the default without a phantom original option', () => {
  const single = { ...character, portraitCategories: [character.portraitCategories[1]] };
  const categories = getPortraitCategories(single);
  assert.equal(categories.length, 1);
  assert.equal(categories[0].id, 'casual');
  const harness = showcaseHarness([single]);
  const tree = nodes(harness.render());
  assert.equal(tree.find((node) => node.type === './CharacterPortrait').props.src, '/smile.png');
  assert.equal(tree.find((node) => node.props?.title === '카테고리 바꾸기').props.disabled, true);
  assert.equal(tree.find((node) => node.props?.title === '표정 바꾸기').props.disabled, false);
});

test('one multiple-file input fills the default image and adds further expressions', () => {
  const files = ['neutral.png', 'smile.png', 'sad.png'].map((name) => new File([name], name, { type: 'image/png' }));
  let category = addPortraitImages(createDefaultPortraitCategory(), files);
  assert.equal(category.expressions.length, 3);
  assert.equal(category.expressions[0].id, 'default');
  assert.equal(category.expressions[0].file, files[0]);
  assert.equal(category.expressions[1].file, files[1]);
  const saved = preparePortraitCategories('aria', [category], '/images/characters/aria/original.png');
  assert.equal(saved.categories[0].expressions[0].src, '/images/characters/aria/original.png');
  assert.equal(saved.assets.length, 2);
  category = removePortraitExpression(category, category.expressions[0].id, true);
  assert.equal(category.expressions[0].file, files[1], 'the next image becomes the default');
  while (category.expressions.some((expression) => expression.file)) category = removePortraitExpression(category, category.expressions[0].id, true);
  assert.equal(category.expressions.length, 1);
  assert.equal(category.expressions[0].src, '');
  category = addPortraitImages(category, [files[2]]);
  assert.equal(category.expressions.length, 1, 'a replacement fills the empty default rather than adding another input');
  assert.equal(category.expressions[0].file, files[2]);
});

function showcaseHarness(characters) {
  const states = [];
  const effects = [];
  let mounted = false;
  let cursor = 0;
  const jsx = (type, props) => ({ type, props });
  const react = {
    useState(initial) { const index = cursor++; if (!(index in states)) states[index] = initial; return [states[index], (value) => { states[index] = typeof value === 'function' ? value(states[index]) : value; }]; },
    useEffect(effect) { if (!mounted) effects.push(effect); }, useRef: () => ({ current: null }), useMemo: (fn) => fn(),
  };
  const motion = new Proxy({}, { get: (_, key) => `motion.${key}` });
  const testModule = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(new URL('../src/components/characters/CharacterShowcase.tsx', import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText;
  vm.runInNewContext(code, { module: testModule, exports: testModule.exports, requestAnimationFrame: (callback) => { callback(); return 0; }, cancelAnimationFrame() {}, require(name) {
    if (name === 'react') return react;
    if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx, Fragment: 'fragment' };
    if (name === 'framer-motion') return { motion, AnimatePresence: 'presence', LayoutGroup: 'layout', useReducedMotion: () => true, useMotionValue: () => ({ set() {} }), useSpring: () => 0, useTransform: () => 0 };
    if (name.endsWith('characterPortraits')) return { getPortraitCategories };
    if (name.endsWith('characterPalette')) return { getCharacterPalette };
    if (name.endsWith('shinobigamiMarks')) return { getShinobigamiMark: () => undefined };
    if (name.endsWith('CharacterSelectionBackdrop')) return { __esModule: true, default: name, characterWash: () => 'rgba(181,138,156,0.4)' };
    if (name.endsWith('firebasePlays')) return { subscribeToPlays() {} };
    return { __esModule: true, default: name };
  } });
  return { render() {
    cursor = 0;
    const tree = testModule.exports.default({ characters });
    if (mounted) return tree;
    mounted = true;
    effects.forEach((effect) => effect());
    cursor = 0;
    return testModule.exports.default({ characters });
  } };
}

function nodes(node) {
  if (!node || typeof node !== 'object') return [];
  return [node, ...[node.props?.children].flat(Infinity).flatMap(nodes)];
}

test('icon actions cycle categories and expressions, reset expression, and open the displayed original', () => {
  const harness = showcaseHarness([character]);
  const button = (title) => nodes(harness.render()).find((node) => node.props?.title === title);
  const src = () => nodes(harness.render()).find((node) => node.props?.src && node.props?.character)?.props.src;
  const printSrc = () => nodes(harness.render()).find((node) => node.type === './CharacterPrintBackdrop').props.src;
  const categoryTitle = '\uCE74\uD14C\uACE0\uB9AC \uBC14\uAFB8\uAE30';
  const expressionTitle = '\uD45C\uC815 \uBC14\uAFB8\uAE30';
  assert.equal(src(), '/original.png');
  assert.equal(printSrc(), '/original.png');
  assert.equal(button(expressionTitle).props.disabled, true);
  button(categoryTitle).props.onClick();
  assert.equal(src(), '/smile.png');
  assert.equal(printSrc(), '/smile.png');
  button(expressionTitle).props.onClick();
  assert.equal(src(), '/sad.png');
  assert.equal(printSrc(), '/smile.png', 'expression changes retain the category default for dithering');
  button(expressionTitle).props.onClick();
  assert.equal(src(), '/smile.png');
  button(expressionTitle).props.onClick();
  button(categoryTitle).props.onClick();
  assert.equal(src(), '/formal.png');
  assert.equal(printSrc(), '/formal.png');
  assert.equal(button(expressionTitle).props.disabled, true);
  const zoom = nodes(harness.render()).find((node) => node.props?.className?.includes('cursor-zoom-in'));
  zoom.props.onClick();
  assert.ok(nodes(harness.render()).some((node) => node.props?.src === '/formal.png' && node.props?.sizes === '85vw'));
  button(categoryTitle).props.onClick();
  assert.equal(src(), '/original.png');
  assert.equal(printSrc(), '/original.png');
});

test('selecting a character updates the portrait, visible profile and background together', () => {
  const second = { ...character, id: 'second', name: 'Second', color: '#998899', portrait: { original: '/second.png', cropped: '/second-crop.png' }, portraitCategories: [] };
  const harness = showcaseHarness([character, second]);
  const select = (id) => nodes(harness.render()).find((node) => node.type === './CharacterRoster').props.onSelect(id);
  select(character.id);
  nodes(harness.render()).find((node) => node.props?.title === '\uCE74\uD14C\uACE0\uB9AC \uBC14\uAFB8\uAE30').props.onClick();
  select(second.id);
  const tree = nodes(harness.render());
  assert.equal(tree.find((node) => node.type === './CharacterPortrait').props.src, '/second.png');
  assert.equal(tree.find((node) => node.type === './CharacterPrintBackdrop').props.src, '/second.png');
  assert.equal(tree.find((node) => node.type === './CharacterInformation').props.character.id, second.id);
  assert.equal(tree.find((node) => node.type === './CharacterSelectionBackdrop').props.characterId, second.id);
  assert.equal(tree.find((node) => node.type === './CharacterSelectionBackdrop').props.color, second.color);
  assert.equal(tree.some((node) => node.props?.role === 'dialog'), false);
});

test('enlarged portraits close on letterboxing but keep clicks inside the image', () => {
  for (const { width, height, x, y, closes } of [
    { width: 400, height: 800, x: 100, y: 400, closes: true },
    { width: 800, height: 400, x: 500, y: 40, closes: true },
    { width: 400, height: 800, x: 500, y: 400, closes: false },
  ]) {
    const harness = showcaseHarness([character]);
    nodes(harness.render()).find((node) => node.props?.className?.includes('cursor-zoom-in')).props.onClick();
    const tree = nodes(harness.render());
    const dialog = tree.find((node) => node.props?.role === 'dialog');
    const frame = tree.find((node) => node.props?.className === 'relative h-[85vh] w-[85vw]');
    let stopped = false;
    frame.props.onClick({
      clientX: x, clientY: y, stopPropagation() { stopped = true; },
      currentTarget: { querySelector: () => ({ naturalWidth: width, naturalHeight: height, getBoundingClientRect: () => ({ left: 0, top: 0, width: 1000, height: 800 }) }) },
    });
    if (!stopped) dialog.props.onClick();
    assert.equal(nodes(harness.render()).some((node) => node.props?.role === 'dialog'), !closes);
  }
});
