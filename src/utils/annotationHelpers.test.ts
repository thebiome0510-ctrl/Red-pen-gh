import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createManualAnnotation,
  extractPhraseFromWordRange,
  findAnnotationAtCharRange,
  splitLineWithAnnotations,
  tokenizeLineWords,
  updateAnnotationTag,
  upsertLineHighlight,
} from './annotationHelpers';

test('createManualAnnotation creates Error for red pen and Good for green pen, and updateAnnotationTag modifies it', () => {
  const red = createManualAnnotation({
    id: 'a1',
    lineIndex: 0,
    highlightText: 'enables',
    penColor: 'red',
  });
  const green = createManualAnnotation({
    id: 'a2',
    lineIndex: 0,
    highlightText: 'digital skills',
    penColor: 'green',
  });

  assert.equal(red.type, 'error');
  assert.equal(red.marginTag, 'Error');
  assert.equal(green.type, 'credit');
  assert.equal(green.marginTag, 'Good');

  const updated = updateAnnotationTag([red, green], 'a1', 'Concord Error (MA -½)');
  assert.equal(updated[0].marginTag, 'Concord Error (MA -½)');
  assert.equal(updated[1].marginTag, 'Good');
});

test('extractPhraseFromWordRange extracts multi-word phrases both left-to-right and right-to-left', () => {
  const line = 'Firstly, practical digital skills such as web development help youth.';
  // words: 0=Firstly, 1=practical, 2=digital, 3=skills, 4=such, 5=as, 6=web, 7=development
  assert.equal(
    extractPhraseFromWordRange(line, 1, 3),
    'practical digital skills'
  );
  assert.equal(
    extractPhraseFromWordRange(line, 7, 6),
    'web development'
  );
  assert.equal(extractPhraseFromWordRange(line, 2, 2), 'digital');
});

test('tokenizeLineWords preserves character offsets and sequential word indices', () => {
  const line = 'Youth unemployment remains high.';
  const words = tokenizeLineWords(line).filter((t) => !t.isSpace);
  assert.equal(words.length, 4);
  assert.equal(words[1].text, 'unemployment');
  assert.equal(words[1].wordIndex, 1);
  assert.equal(line.slice(words[1].charStart, words[1].charEnd), 'unemployment');
});

test('upsertLineHighlight adds, recolors, toggles off, and cleanly replaces overlapped marks on drag', () => {
  const line = 'Practical digital skills enables young Ghanaians.';
  const singleRed = createManualAnnotation({
    id: 'a1',
    lineIndex: 1,
    highlightText: 'digital',
    penColor: 'red',
  });
  const phraseGreen = createManualAnnotation({
    id: 'a2',
    lineIndex: 1,
    highlightText: 'Practical digital skills',
    penColor: 'green',
  });

  const added = upsertLineHighlight([], singleRed, line);
  assert.equal(added.length, 1);

  // Dragging a wider green phrase over "digital" replaces the overlapped single-word mark cleanly
  const merged = upsertLineHighlight(added, phraseGreen, line);
  assert.equal(merged.length, 1);
  assert.equal(merged[0].highlightText, 'Practical digital skills');
  assert.equal(merged[0].type, 'credit');

  // Re-selecting same phrase with same green pen removes it
  const toggledOff = upsertLineHighlight(merged, phraseGreen, line);
  assert.equal(toggledOff.length, 0);
});

test('splitLineWithAnnotations and findAnnotationAtCharRange handle multiple highlights per line', () => {
  const line = 'Practical digital skills enables young Ghanaians to work remotely.';
  const green = createManualAnnotation({
    id: 'g1',
    lineIndex: 0,
    highlightText: 'digital skills',
    penColor: 'green',
  });
  const red = createManualAnnotation({
    id: 'r1',
    lineIndex: 0,
    highlightText: 'enables young',
    penColor: 'red',
  });

  const segments = splitLineWithAnnotations(line, [red, green]);
  assert.equal(segments.length, 5);
  assert.equal(segments[1].text, 'digital skills');
  assert.equal(segments[1].annotation?.type, 'credit');
  assert.equal(segments[3].text, 'enables young');
  assert.equal(segments[3].annotation?.type, 'error');

  const hit = findAnnotationAtCharRange(line, [red, green], 10, 17);
  assert.equal(hit?.id, 'g1');
});
