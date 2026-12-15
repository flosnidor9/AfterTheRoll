import assert from 'node:assert/strict';
import test from 'node:test';
import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import { getCharacterPalette, characterWash } from '../src/lib/characterPalette.ts';
import { addPortraitImages, movePortraitItem, replacePortraitImage, removePortraitExpression, createPortraitCategoryDrafts } from '../src/lib/characterPortraits.ts';

const rgb = (color) => color.match(/[\d.]+/g).slice(0, 3).map(Number);

test('dust and silhouette preserve the character hue at different depths', () => {
  for (const [color, dominant] of [['#2768F5', 2], ['#A14C4C', 0], ['#BFFFCF', 1]]) {
    const palette = getCharacterPalette(color);
    const dust = rgb(palette.dust);
    const silhouette = rgb(palette.silhouette);
    assert.equal(dust.indexOf(Math.max(...dust)), dominant);
    assert.equal(silhouette.indexOf(Math.max(...silhouette)), dominant);
    assert.ok(Math.max(...silhouette) < Math.max(...dust));
    assert.ok(Math.max(...dust) <= 128, 'pale colors remain visible on the light stage');
    assert.ok(Math.min(...rgb(palette.highlight)) > Math.max(...dust));
  }
  assert.deepEqual(getCharacterPalette('#abc'), getCharacterPalette('#aabbcc'));
  assert.deepEqual(getCharacterPalette('invalid'), getCharacterPalette());
  assert.equal(characterWash('#abc', 0.2), 'rgba(170, 187, 204, 0.2)');
});

function nodes(node) {
  if (!node || typeof node !== 'object') return [];
  if (node.type === './PortraitReorderItem') return [node, ...nodes(node.props.children('drag-handle'))];
  return [node, ...[node.props?.children].flat(Infinity).flatMap(nodes)];
}

function componentHarness(filename, options = {}) {
  const states = [];
  let cursor = 0;
  const jsx = (type, props) => ({ type, props });
  const testModule = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(new URL(`../src/components/characters/${filename}.tsx`, import.meta.url), 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true },
  }).outputText;
  vm.runInNewContext(code, {
    module: testModule, exports: testModule.exports, requestAnimationFrame: (callback) => { callback(); return 0; },
    document: { createElement: () => ({ width: 0, height: 0, getContext: () => ({ drawImage() {}, getImageData: () => ({ data: options.alphaData }) }) }) },
    require(name) {
      if (name === 'react') return {
        useRef: (initial = null) => ({ current: initial }), useEffect() {}, useLayoutEffect() {}, useId: () => 'test-character-grid',
        useState(initial) { const index = cursor++; if (!(index in states)) states[index] = index === 0 && filename === 'CharacterPortrait' ? { width: 1000, height: 1000 } : initial; return [states[index], (value) => { states[index] = typeof value === 'function' ? value(states[index]) : value; }]; },
      };
      if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx, Fragment: 'fragment' };
      if (name === 'framer-motion') return { motion: new Proxy({}, { get: (_, key) => `motion.${key}` }), Reorder: { Group: 'reorder-group', Item: 'reorder-item' }, useDragControls: () => ({ start: (event) => options.dragStarts?.push(event) }), useReducedMotion: () => false, AnimatePresence: 'presence', useInView: () => true };
      if (name.endsWith('characterPalette')) return { getCharacterPalette, characterWash };
      if (name.endsWith('characterPortraits')) return { addPortraitImages, movePortraitItem, replacePortraitImage, removePortraitExpression };
      return { __esModule: true, default: name };
    },
  });
  return { states, render(props) { cursor = 0; return testModule.exports.default(props); } };
}

test('dust receives the selected hue and reduced motion stops particle loops', () => {
  const harness = componentHarness('CharacterDust');
  const blue = harness.render({ color: '#2768F5', reducedMotion: false });
  const rose = harness.render({ color: '#A14C4C', reducedMotion: false });
  assert.equal(blue.props.animate['--dust-core'], getCharacterPalette('#2768F5').dust);
  assert.equal(rose.props.animate['--dust-core'], getCharacterPalette('#A14C4C').dust);
  assert.notEqual(blue.props.animate['--dust-core'], rose.props.animate['--dust-core']);
  const still = nodes(harness.render({ color: '#2768F5', reducedMotion: true }));
  assert.ok(still.every((node) => node.props?.transition?.repeat !== Infinity));
});

test('portrait feet meet the floor despite transparent margins, with an offset shadow', () => {
  const data = new Uint8ClampedArray(128 * 128 * 4);
  for (let y = 16; y < 112; y++) for (let x = 32; x < 96; x++) data[(y * 128 + x) * 4 + 3] = 255;
  const harness = componentHarness('CharacterPortrait', { alphaData: data });
  const props = { character: { id: 'blue', name: 'Blue', color: '#2768F5' }, src: '/blue.png', reducedMotion: false };
  const image = nodes(harness.render(props)).find((node) => node.type === '@/components/ArchiveImage');
  image.props.onLoad({ currentTarget: { naturalWidth: 1000, naturalHeight: 1000 } });
  assert.equal(harness.states[1].contentWidth, 500);
  assert.equal(harness.states[1].contentHeight, 750);
  const silhouette = nodes(harness.render(props)).find((node) => node.props?.style?.maskImage);
  assert.equal(silhouette.props.style.maskImage, 'url("/blue.png")');
  assert.equal(silhouette.props.style.backgroundColor, getCharacterPalette('#2768F5').silhouette);
  assert.equal(silhouette.props.style.maskMode, 'alpha');
  const bounds = silhouette.props.style;
  assert.ok(bounds.left >= 0 && bounds.top >= 0);
  assert.ok(bounds.left + bounds.width < 1000, 'portrait retains horizontal room inside the frame');
  const scale = bounds.height / 1000;
  const visibleBottom = bounds.top + (harness.states[1].top + harness.states[1].contentHeight) * scale;
  assert.ok(Math.abs(visibleBottom - 1000) < 0.001, 'visible feet, rather than the image margin or offset shadow, meet the floor');
  const shadowLayer = nodes(harness.render(props)).find((node) => node.props?.animate?.opacity === 0.72);
  assert.equal(shadowLayer.props.style.x, shadowLayer.props.style.y);
  assert.equal(shadowLayer.props.style.rotate, undefined);
  assert.equal(shadowLayer.props.style.scale, undefined);
});

test('opaque portraits keep their original image without a rectangular silhouette', () => {
  const data = new Uint8ClampedArray(128 * 128 * 4).fill(255);
  const harness = componentHarness('CharacterPortrait', { alphaData: data });
  const props = { character: { id: 'opaque', name: 'Opaque', color: '#A14C4C' }, src: '/opaque.png', reducedMotion: true };
  nodes(harness.render(props)).find((node) => node.type === '@/components/ArchiveImage').props.onLoad({ currentTarget: { naturalWidth: 1000, naturalHeight: 1000 } });
  const tree = nodes(harness.render(props));
  assert.ok(tree.some((node) => node.props?.src === '/opaque.png'));
  assert.equal(tree.some((node) => node.props?.style?.maskImage), false);
});

test('a new portrait appears only after both image and frame measurements are ready', () => {
  const data = new Uint8ClampedArray(128 * 128 * 4).fill(255);
  const harness = componentHarness('CharacterPortrait', { alphaData: data });
  const props = { character: { id: 'loading', name: 'Loading', color: '#2768F5' }, src: '/loading.png', reducedMotion: false };
  const imageLayer = (tree) => nodes(tree).find((node) => node.props?.children?.props?.src === '/loading.png');
  const first = harness.render(props);
  assert.equal(imageLayer(first).props.animate.opacity, 0, 'temporary CSS sizing is never visible');
  harness.states[0] = { width: 0, height: 0 };
  nodes(first).find((node) => node.props?.src === '/loading.png').props.onLoad({ currentTarget: { naturalWidth: 1000, naturalHeight: 1000 } });
  assert.equal(imageLayer(harness.render(props)).props.animate.opacity, 0, 'image load alone must not reveal an unmeasured frame');
  harness.states[0] = { width: 1000, height: 1000 };
  const ready = imageLayer(harness.render(props));
  assert.equal(ready.props.animate.opacity, 1);
  assert.equal(ready.props.style.width, 900);
  assert.equal(ready.props.style.height, 900);
  assert.deepEqual(imageLayer(harness.render(props)).props.style, ready.props.style);
});

test('roster counts characters, expands only on arrow hover and supports a touch or keyboard toggle', () => {
  const characters = Array.from({ length: 9 }, (_, index) => ({ id: `character-${index}`, name: `Character ${index}`, portrait: { cropped: `/character-${index}.png` } }));
  const selected = [];
  const harness = componentHarness('CharacterRoster');
  const props = { characters, activeId: characters[0].id, onSelect: (id) => selected.push(id), reducedMotion: true };
  const region = (tree) => nodes(tree).find((node) => node.props?.role === 'region');
  let tree = harness.render(props);
  assert.ok(nodes(tree).some((node) => Array.isArray(node.props?.children) && node.props.children.join('') === '9명'));
  assert.equal(region(tree), undefined);
  assert.equal(tree.props.onPointerEnter, undefined, 'hovering the roster itself must not expand it');
  const toggle = nodes(tree).find((node) => node.props?.['aria-expanded'] === false);
  assert.equal(nodes(toggle).some((node) => node.props?.children === 'Characters'), false, 'the heading is outside the hover trigger');
  toggle.props.onPointerEnter({ pointerType: 'touch' });
  assert.equal(region(harness.render(props)), undefined, 'touch hover must not expand the grid');
  toggle.props.onPointerEnter({ pointerType: 'mouse' });
  tree = harness.render(props);
  assert.equal(nodes(region(tree)).filter((node) => node.type === 'li').length, 9);
  assert.ok(nodes(tree).some((node) => node.props?.inert === true));
  nodes(region(tree)).find((node) => node.props?.character?.id === characters[1].id).props.onSelect(characters[1].id);
  assert.equal(selected.at(-1), characters[1].id);
  assert.ok(region(harness.render(props)), 'hover remains expanded while choosing a character');
  tree.props.onPointerLeave();
  tree = harness.render(props);
  assert.equal(region(tree), undefined);
  nodes(tree).find((node) => node.props?.['aria-expanded'] === false).props.onClick();
  tree = harness.render(props);
  tree.props.onPointerLeave();
  assert.ok(region(harness.render(props)), 'a tap keeps the full grid open');
  tree.props.onKeyDown({ key: 'Escape', preventDefault() {}, stopPropagation() {} });
  assert.equal(region(harness.render(props)), undefined);
  nodes(harness.render(props)).find((node) => node.props?.['aria-expanded'] === false).props.onClick();
  nodes(region(harness.render(props))).find((node) => node.props?.character?.id === characters[2].id).props.onSelect(characters[2].id);
  assert.equal(selected.at(-1), characters[2].id);
  assert.equal(region(harness.render(props)), undefined, 'a touch selection closes the expanded grid');
});

test('category editor adds multiple photos, replaces each photo, and moves photos', () => {
  const harness = componentHarness('PortraitCategoriesEditor');
  let value = createPortraitCategoryDrafts();
  const props = { value, onChange: (next) => { value = next; }, primaryPreview: null };
  let inputs = nodes(harness.render(props)).filter((node) => node.type === 'input' && node.props.type === 'file');
  assert.equal(inputs.length, 1);
  assert.equal(inputs[0].props.multiple, true);
  const files = [new File(['one'], 'one.png'), new File(['two'], 'two.png')];
  inputs[0].props.onChange({ target: { files, value: 'selected' } });
  assert.equal(value[0].expressions[0].file, files[0]);
  assert.equal(value[0].expressions[1].file, files[1]);
  inputs = nodes(harness.render({ ...props, value })).filter((node) => node.type === 'input' && node.props.type === 'file');
  assert.equal(inputs.filter((node) => node.props.multiple).length, 1);
  assert.equal(inputs.filter((node) => !node.props.multiple).length, 2, 'each photo can be replaced');
  const replacement = new File(['new'], 'replacement.png');
  const target = { files: [replacement], value: 'selected' };
  inputs.find((node) => !node.props.multiple).props.onChange({ target });
  assert.equal(value[0].expressions[0].file, replacement);
  assert.equal(value[0].expressions[1].file, files[1]);
  assert.equal(target.value, '', 'the same file can be selected again');
  let tree = nodes(harness.render({ ...props, value }));
  const photoGroup = tree.filter((node) => node.type === 'reorder-group')[1];
  photoGroup.props.onReorder([...photoGroup.props.values].reverse());
  assert.equal(value[0].expressions[0].file, files[1]);
  assert.equal(value[0].expressions[1].file, replacement);
  assert.equal(tree.some((node) => ['↑', '↓'].includes(node.props?.children)), false);
  value = [...value, { id: 'casual', name: '평상복', expressions: [{ id: 'casual-photo', name: '기본', src: '/casual.png' }] }];
  tree = nodes(harness.render({ ...props, value }));
  tree.find((node) => node.type === 'reorder-group').props.onReorder(['casual', 'default']);
  assert.equal(value[0].id, 'casual');
  assert.equal(value[1].expressions[1].file, replacement);
});

test('expression picker lists every category with the saved square crop and supports hover, tap, selection and Escape', () => {
  const harness = componentHarness('CharacterExpressionPicker');
  const categories = [
    { id: 'default', name: '기본', expressions: [{ id: 'neutral', name: '무표정', src: '/neutral.png', thumbnail: '/neutral-thumb.webp' }, { id: 'smile', name: '웃음', src: '/smile.png' }] },
    { id: 'casual', name: '평상복', expressions: [{ id: 'sad', name: '슬픔', src: '/sad.png' }] },
  ];
  const selections = [];
  const props = { character: { name: 'Aria', portrait: { crop: { x: -0.4, y: -0.8, zoom: 2 } } }, categories, categoryIndex: 0, expressionIndex: 1, reducedMotion: true, onSelect: (...value) => selections.push(value) };
  const panel = (tree) => nodes(tree).find((node) => node.props?.id === 'test-character-grid');
  let tree = harness.render(props);
  tree.props.onPointerEnter({ pointerType: 'touch' });
  assert.equal(panel(harness.render(props)), undefined);
  tree.props.onPointerEnter({ pointerType: 'mouse' });
  tree = harness.render(props);
  const images = nodes(panel(tree)).filter((node) => node.type === '@/components/ArchiveImage');
  assert.deepEqual(images.map((image) => image.props.src), ['/neutral-thumb.webp', '/smile.png', '/sad.png']);
  assert.equal(images[0].props.style, undefined, 'generated thumbnails are not cropped twice');
  for (const image of images.slice(1)) {
    const [x, y] = image.props.style.objectPosition.split(' ').map(parseFloat);
    assert.ok(Math.abs(x - 30) < 0.0001 && Math.abs(y - 10) < 0.0001);
    assert.equal(image.props.style.transform, 'scale(2)');
    assert.equal(image.props.style.transformOrigin, image.props.style.objectPosition);
    assert.ok(image.props.alt.includes('Aria'));
  }
  assert.equal(nodes(tree).find((node) => node.props?.['aria-label'] === '기본 · 웃음').props['aria-pressed'], true);
  nodes(tree).find((node) => node.props?.title === '모든 표정 보기').props.onClick();
  assert.ok(panel(harness.render(props)), 'clicking after hover keeps the list open');
  nodes(tree).find((node) => node.props?.['aria-label'] === '평상복 · 슬픔').props.onClick();
  assert.deepEqual(selections, [[1, 0]]);
  assert.equal(panel(harness.render(props)), undefined);
  nodes(harness.render(props)).find((node) => node.props?.title === '모든 표정 보기').props.onClick();
  assert.ok(panel(harness.render(props)), 'touch and keyboard clicks open the list');
  harness.render(props).props.onKeyDown({ key: 'Escape', preventDefault() {}, stopPropagation() {} });
  assert.equal(panel(harness.render(props)), undefined);
});

test('drag handle starts pointer dragging, isolates nested drags, and supports keyboard ordering', () => {
  const dragStarts = [];
  const moves = [];
  const harness = componentHarness('PortraitReorderItem', { dragStarts });
  const tree = harness.render({ id: 'photo', label: '사진', onMove: (direction) => moves.push(direction), children: (handle) => handle });
  assert.equal(tree.props.dragListener, false, 'inputs and photo replacement do not start a drag');
  const handle = nodes(tree).find((node) => node.type === 'button');
  assert.ok(handle.props.className.includes('touch-none'));
  let stopped = false;
  const event = { pointerType: 'touch', stopPropagation() { stopped = true; } };
  handle.props.onPointerDown(event);
  assert.equal(stopped, true, 'dragging a photo cannot start dragging its category');
  assert.equal(dragStarts[0], event);
  for (const key of ['ArrowUp', 'ArrowDown']) handle.props.onKeyDown({ key, preventDefault() {}, stopPropagation() {} });
  assert.deepEqual(moves, [-1, 1]);
});
