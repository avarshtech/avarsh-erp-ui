import { documentShell, esc, escAttr, pageCss } from './printDoc';
import { qrSvg } from './qrSvg';
import { TICKET_STOCK, bundleTicket } from './cuttingPrintRows';

/**
 * The ticket tied to a bundle of cut panels (ENH-05): one 70 x 40 mm label (TICKET_STOCK), the stock the asset
 * labels use, one per page as a thermal label printer wants. The bundle number is the largest thing on it — it is
 * what a sewing operator reads and calls out — beside a QR of BundleID|StyleNo|Size|Color|Qty|CutDate|CutPONo and
 * the facts the bundle carries. Everything printed comes from the bundle and its Cut PO, escaped.
 */
const css = `
  ${pageCss({ widthMm: TICKET_STOCK.widthMm, heightMm: TICKET_STOCK.heightMm })}
  body { font-family: Arial, Helvetica, sans-serif; color: #000; }
  .label { display: flex; align-items: stretch; gap: 2mm; padding: 2mm; height: 100%; width: 100%; }
  .text { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; justify-content: center; }
  .bundle { font-size: 22pt; font-weight: 800; line-height: 1; letter-spacing: -0.3px; }
  .facts { margin-top: 1mm; font-size: 7pt; line-height: 1.25; }
  .facts b { font-weight: 700; }
  .qr { flex: 0 0 auto; display: flex; align-items: center; justify-content: center; }
  .qr svg { width: 24mm; height: 24mm; display: block; }
`;

/** The ticket's HTML, ready for a print window. */
export const bundleTicketHtml = (bundle, po) => {
  const ticket = bundleTicket(bundle, po);
  const facts = ticket.facts.filter(([, v]) => v)
    .map(([k, v]) => `<div><b>${esc(k)}:</b> ${esc(v)}</div>`).join('');
  return documentShell({
    title: `Bundle_Ticket_${String(po?.cutPoNo || '').replace(/[^\w-]+/g, '-')}_${ticket.label}`,
    bodyCss: css,
    body: `<div class="sheet"><div class="label">
      <div class="text"><div class="bundle">${esc(ticket.label)}</div><div class="facts">${facts}</div></div>
      <div class="qr" title="${escAttr(ticket.qr)}">${qrSvg(ticket.qr, { sizePx: 190 })}</div>
    </div></div>`,
  });
};
