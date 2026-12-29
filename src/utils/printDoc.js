/**
 * Shared document-printing helpers.
 *
 * Extracted from sampleInvoicePdfGenerator.js so the export documents and the
 * sample invoice share one escaping routine, one bordered-cell helper and one
 * print mechanism rather than drifting apart.
 *
 * Deliberately NOT shared: the invoice body. That generator is coupled to the
 * sampling module (SAMPLE_DECLARATION_BAND, INVOICE_TYPES) and the two documents
 * genuinely differ — samples carry no FX, IGST or charges; exports carry no
 * "no commercial value" band.
 *
 * The printed HTML is fully self-contained with inline styles: the print window has
 * none of the app's CSS, and neither does the preview iframe.
 */

/**
 * Escape a value destined for TEXT content. Newlines become <br/>, which is what
 * multi-line address blocks need.
 *
 * On document.write: this is the mechanism all twelve generators in this folder
 * use, and it is safe here because the window is same-origin, opened by the user's
 * own click, and every interpolated value passes through esc() or escAttr() first.
 * Nothing reaches the document unescaped.
 */
export const esc = (v) => String(v ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/\n/g, '<br/>');

/**
 * Escape a value destined for TEXT content, leaving newlines as they are: HTML runs them together
 * as spaces. For the documents (the PO and order prints) whose layout has always shown a multi-line
 * value as one run of text — esc() would break those values onto separate lines.
 */
export const escInline = (v) => String(v ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;');

/**
 * Escape a value destined for an ATTRIBUTE.
 *
 * esc() is not safe here on two counts: it leaves quotes intact, so a value could
 * break out of the attribute, and it injects <br/> tags that would appear literally.
 * Use this for anything interpolated inside quotes — titles, alt text, data
 * attributes.
 */
export const escAttr = (v) => String(v ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

/** A labelled cell in the bordered header grid used by Indian export documents. */
export const cell = (label, value, opts = {}) => `
  <td colspan="${opts.colspan || 1}" style="border:1px solid #333;padding:4px 6px;vertical-align:top;${opts.style || ''}">
    <div style="font-size:8px;color:#555;font-style:italic;">${esc(label)}</div>
    <div style="font-size:10px;font-weight:${opts.bold ? 700 : 400};white-space:pre-wrap;">${esc(value) || '&mdash;'}</div>
  </td>`;

/**
 * Open a document in a fresh same-origin window and print it.
 *
 * Returns false when the browser blocked the pop-up, so the caller can say so
 * rather than appearing to do nothing.
 */
export const openPrintWindow = (html, { delayMs = 400 } = {}) => {
  const printWindow = window.open('', '_blank');
  if (!printWindow) return false;
  printWindow.document.write(html);
  printWindow.document.close();
  printWindow.onload = () => setTimeout(() => printWindow.print(), delayMs);
  return true;
};

/** How many times a rewritten window is looked at for completion, `delayMs` apart, before it is left to its load. */
const PRINT_WAIT_TRIES = 50;

/** How long a print frame stays in the page when the browser never says the dialog closed. */
const PRINT_FRAME_LIFETIME_MS = 60_000;

/**
 * Print a document through an off-screen frame of this page: no new window, so it prints even where the
 * browser blocks pop-ups, and it needs no click of its own (a record saved first can still print its note).
 * The frame is removed once the print dialog closes, or after a minute. False when no frame could be made.
 */
export const printInFrame = (html, { delayMs = 400 } = {}) => {
  const frame = document.createElement('iframe');
  frame.setAttribute('aria-hidden', 'true');
  frame.setAttribute('tabindex', '-1');
  frame.title = 'Print';
  // Not display:none or visibility:hidden: some browsers then print an empty page
  frame.style.cssText = 'position:fixed;left:-10000px;top:0;width:0;height:0;border:0';
  document.body.appendChild(frame);
  const win = frame.contentWindow;
  if (!win) {
    frame.remove();
    return false;
  }
  const remove = () => { if (frame.isConnected) frame.remove(); };
  win.document.open();
  win.document.write(html);
  win.document.close();
  let printed = false;
  const once = () => {
    if (printed || !frame.isConnected) return;
    printed = true;
    win.addEventListener('afterprint', () => setTimeout(remove, 0));
    setTimeout(remove, PRINT_FRAME_LIFETIME_MS);
    win.focus();
    win.print();
  };
  const whenComplete = (tries) => {
    if (printed) return;
    if (win.document.readyState === 'complete' || tries <= 0) setTimeout(once, delayMs);
    else setTimeout(() => whenComplete(tries - 1), delayMs);
  };
  whenComplete(PRINT_WAIT_TRIES);
  return true;
};

/**
 * A print window opened before its document exists: a browser lets a click open a window, not the
 * promise that settles after it, so a document the server must record first opens its window inside
 * the click. It says `waiting` until `print(html)` writes the document and prints it, or `close()`
 * closes it (the server refused). Null when the browser blocked it: the caller prints another way
 * (printInFrame) or, where the window is the point of the click, records nothing.
 *
 * Blocked is not only a null window.open(): a pop-up blocking extension may make it throw, or hand back a window
 * that is already closed or cannot be written. None of those may break the click, which has a record to save.
 *
 * `print` answers false, and writes nothing, when the user closed the window meanwhile. A rewritten
 * window prints once it has loaded and the delay has passed, and only once.
 */
export const openPendingPrintWindow = ({ waiting = 'Preparing the document…', delayMs = 400 } = {}) => {
  let printWindow = null;
  try {
    printWindow = window.open('', '_blank');
    if (!printWindow || printWindow.closed) return null;
    printWindow.document.write(`<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(waiting)}</title></head>`
      + `<body style="font:14px/1.5 sans-serif;margin:24px;color:#555">${esc(waiting)}</body></html>`);
    printWindow.document.close();
  } catch {
    printWindow?.close?.();
    return null;
  }
  return {
    print: (html) => {
      if (printWindow.closed) return false;
      let printed = false;
      const once = () => {
        if (printed || printWindow.closed) return;
        printed = true;
        printWindow.print();
      };
      printWindow.document.open();
      printWindow.document.write(html);
      printWindow.document.close();
      // Set after open(), which erases a window's handlers
      printWindow.onload = () => setTimeout(once, delayMs);
      // A rewritten window may fire no second load: it prints once complete anyway, looked at for a while
      const whenComplete = (tries) => {
        if (printed || printWindow.closed) return;
        if (printWindow.document.readyState === 'complete') setTimeout(once, delayMs);
        else if (tries > 0) setTimeout(() => whenComplete(tries - 1), delayMs);
      };
      setTimeout(() => whenComplete(PRINT_WAIT_TRIES), delayMs);
      return true;
    },
    close: () => { if (!printWindow.closed) printWindow.close(); },
  };
};

/**
 * `@page` rules plus a label-sheet grid.
 *
 * Chrome and Edge honour `@page { size }`; Firefox is partial and Safari largely
 * ignores it, which is why anything printed to a non-A4 stock also tells the user
 * to set the paper in the print dialog.
 */
export const pageCss = ({ widthMm, heightMm, marginMm = 0, cols = 1, rows = 1 }) => `
  @page { size: ${widthMm}mm ${heightMm}mm; margin: ${marginMm}mm; }
  * { -webkit-print-color-adjust: exact; print-color-adjust: exact; box-sizing: border-box; }
  html, body { margin: 0; padding: 0; }
  .sheet {
    width: ${widthMm}mm; height: ${heightMm}mm;
    page-break-after: always; break-after: page;
    display: grid;
    grid-template-columns: repeat(${cols}, 1fr);
    grid-template-rows: repeat(${rows}, 1fr);
  }
  .sheet:last-child { page-break-after: auto; break-after: auto; }
  .label { break-inside: avoid; page-break-inside: avoid; overflow: hidden; }
`;

/**
 * A diagonal DRAFT band, the print-side counterpart of the DraftWatermark
 * component. Applied to anything generated before approval (PRD §18).
 */
export const watermarkCss = (text) => `
  body::before {
    content: '${String(text).replace(/'/g, '')}';
    position: fixed;
    top: 42%; left: 50%;
    transform: translate(-50%, -50%) rotate(-32deg);
    font-size: ${String(text).length > 9 ? 84 : 120}px; font-weight: 800; letter-spacing: 12px;
    color: rgba(120, 120, 120, 0.16);
    z-index: 9999; pointer-events: none;
  }
`;

export const draftWatermarkCss = watermarkCss('DRAFT');

/**
 * Standard document chrome. `bodyCss` is per-document; nothing is inherited.
 *
 * `watermark` names the band explicitly. A cancelled or superseded document must not
 * print as a clean original, and stamping it "DRAFT" would be its own lie — so the
 * band says what the document actually is.
 */
export const documentShell = ({ title, bodyCss = '', draft = false, watermark, body }) => `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${esc(title)}</title>
  <style>
    ${bodyCss}
    ${watermark ? watermarkCss(watermark) : (draft ? draftWatermarkCss : '')}
  </style>
</head>
<body>${body}</body>
</html>`;

/**
 * File name for a generated document: {DocType}_{Buyer}_{No}_{Version}.{ext}
 * (PRD §18). Used as the print window's title, which is what browsers offer as
 * the default "Save as PDF" name.
 */
export const documentFileName = ({ docType, buyer, docNo, version, ext = 'pdf' }) => {
  const clean = (v) => String(v ?? '').replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '');
  return [clean(docType), clean(buyer), clean(docNo), version != null ? `v${version}` : null]
    .filter(Boolean)
    .join('_') + `.${ext}`;
};
