/**
 * Make stored rich text — the HTML the Terms & Conditions editor saves — safe to render.
 *
 * The HTML is read by Quill's clipboard, which parses it in an inert DOMParser document (nothing in
 * it runs or loads) and keeps only the formats the editor itself offers. Everything else — scripts,
 * event handlers, iframes, images, links — is dropped; the text inside a script element may survive
 * as plain, escaped text, which is harmless.
 *
 * Quill then writes the content back out the way the editor saves it: react-quill-new stores
 * getSemanticHTML() (real <ul>/<ol> lists, spaces as &nbsp;), so the sanitised HTML is that same
 * output and stored content renders exactly as it did. Its internal markup (root.innerHTML) would turn
 * bullet lists into <ol data-list="bullet">, which prints as 1. 2. 3. outside the editor.
 */

/** The formats RichTextEditor offers; stored HTML is reduced to these. */
export const RICH_TEXT_FORMATS = ['size', 'bold', 'italic', 'underline', 'strike', 'list', 'align', 'indent'];

/** Sanitise with an already-loaded Quill class (synchronous; for components that import Quill). */
export const sanitizeRichTextWith = (Quill, html) => {
  if (!html) return '';
  const quill = new Quill(document.createElement('div'), { formats: RICH_TEXT_FORMATS });
  quill.setContents(quill.clipboard.convert({ html: String(html) }), 'silent');
  return quill.getSemanticHTML();
};

/**
 * CSS for the classes Quill leaves on stored HTML: alignment (ql-align-*), paragraph indent
 * (ql-indent-*) and text size (ql-size-*). quill.snow.css styles them only under .ql-editor, so the
 * read-only viewer and the PO print, which render the HTML outside the editor, need these to show
 * what the author laid out. The values are quill.snow.css's own.
 */
export const richTextClassCss = (scope) => [
  ...['center', 'right', 'justify'].map((a) => `${scope} .ql-align-${a} { text-align: ${a}; }`),
  ...Array.from({ length: 8 }, (_, i) => `${scope} .ql-indent-${i + 1} { padding-left: ${(i + 1) * 3}em; }`),
  `${scope} .ql-size-small { font-size: 0.75em; }`,
  `${scope} .ql-size-large { font-size: 1.5em; }`,
  `${scope} .ql-size-huge { font-size: 2.5em; }`,
].join('\n');

let quillLoad;

/**
 * Sanitise stored rich text, loading Quill on first use so that the print paths calling this keep it
 * out of the main bundle.
 */
export const sanitizeRichText = async (html) => {
  if (!html) return '';
  quillLoad ??= import('react-quill-new').then((m) => m.Quill);
  return sanitizeRichTextWith(await quillLoad, html);
};
