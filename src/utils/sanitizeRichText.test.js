// What keeps quill 2.0.3's open advisory out of reach (2026-12-07).
//   npx vitest run src/utils/sanitizeRichText.test.js
//
// GHSA-v3m3-f69x-jf25 (XSS through Quill's HTML export) is in the html() of the formula and video
// blots, which write their values out unescaped. quill 2.0.3 has no fixed release. Every Quill in
// the app is built with formats: RICH_TEXT_FORMATS: the editor, its read-only view and the PO print.
// Quill then registers only its core blots and those formats, so neither blot can exist.
// osv-scanner.toml ignores the advisory on that basis; these tests keep the basis true.
import { afterEach, describe, test, expect, vi } from 'vitest';
import { RICH_TEXT_FORMATS, richTextClassCss, sanitizeRichTextWith } from './sanitizeRichText';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('RICH_TEXT_FORMATS', () => {
  test('never offers the formula or video blots, whose HTML export is the open quill advisory', () => {
    expect(RICH_TEXT_FORMATS).not.toContain('formula');
    expect(RICH_TEXT_FORMATS).not.toContain('video');
  });

  test('is exactly the formats the editor offers: a new format changes what stored HTML can carry', () => {
    expect(RICH_TEXT_FORMATS).toEqual(['size', 'bold', 'italic', 'underline', 'strike', 'list', 'align', 'indent']);
  });
});

describe('sanitizeRichTextWith', () => {
  test('builds its Quill with only formats: RICH_TEXT_FORMATS, which Quill ignores if a registry is passed', () => {
    vi.stubGlobal('document', { createElement: () => ({}) });
    const optionsSeen = [];
    class FakeQuill {
      constructor(container, options) {
        optionsSeen.push(options);
        this.clipboard = { convert: ({ html }) => ({ ops: [{ insert: html }] }) };
      }

      setContents() {}

      getSemanticHTML() {
        return '<p>sanitised</p>';
      }
    }

    expect(sanitizeRichTextWith(FakeQuill, '<p>stored</p>')).toBe('<p>sanitised</p>');
    expect(optionsSeen).toEqual([{ formats: RICH_TEXT_FORMATS }]);
  });
});

describe('richTextClassCss', () => {
  test('styles the classes Quill leaves on stored HTML, under the given container', () => {
    const css = richTextClassCss('.terms-content');
    expect(css).toContain('.terms-content .ql-align-center { text-align: center; }');
    expect(css).toContain('.terms-content .ql-indent-2 { padding-left: 6em; }');
    expect(css).toContain('.terms-content .ql-size-large { font-size: 1.5em; }');
  });
});
