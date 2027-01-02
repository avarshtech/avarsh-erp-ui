/**
 * The rows and totals of the cutting room's printed documents: the delivery challan for panels sent to a job
 * worker, the receipt for panels back from him, the bundle issue note to sewing and the bundle ticket.
 *
 * Plain data in, plain data out — no markup — so what each document lists and adds up is tested on its own;
 * utils/cuttingRoomPrints.js and utils/bundleTicketPrint.js lay it out. A value the record does not carry is
 * left empty: these documents leave a missing field blank rather than guess it.
 */

const qtyOf = (v) => Number(v) || 0;
const textOf = (v) => (v == null ? '' : String(v));

/** The delivery challan's lines: each panel line sent, in pieces, in the order the issue lists them. */
export const panelChallanRows = (issue) => {
  const rows = (issue?.lines || [])
    .filter((l) => qtyOf(l.issueQty) > 0)
    .map((l, i) => ({
      no: i + 1, colour: textOf(l.color), panel: textOf(l.panel), size: textOf(l.size), qty: qtyOf(l.issueQty), unit: 'Pcs',
    }));
  return {
    rows,
    hasColour: rows.some((r) => r.colour),
    totalQty: rows.reduce((s, r) => s + r.qty, 0),
  };
};

/**
 * The receipt's lines: what was with the job worker, what came back good and rejected, and what is still short
 * with its reason. The saved return carries no colour, so `colourOf(panelIssueLineId)` supplies the one the screen
 * showed; `reasonLabel(code)` turns a shortfall code into its name. The server's shortfall wins; without it the
 * shortfall is what was out less what came back.
 */
export const processReceiptRows = (ret, { colourOf = () => '', reasonLabel = (c) => c } = {}) => {
  const rows = (ret?.lines || []).map((l, i) => {
    const withVendor = qtyOf(l.issuedQty);
    const good = qtyOf(l.returnQty);
    const rejected = qtyOf(l.rejectedQty);
    const short = l.shortfallQty != null ? qtyOf(l.shortfallQty) : Math.max(0, withVendor - good - rejected);
    return {
      no: i + 1,
      colour: textOf(colourOf(l.panelIssueLineId)),
      panel: textOf(l.panel),
      size: textOf(l.size),
      withVendor,
      good,
      rejected,
      short,
      reason: l.shortfallReason ? textOf(reasonLabel(l.shortfallReason) || l.shortfallReason) : '',
      remarks: textOf(l.remarks),
    };
  });
  const sum = (k) => rows.reduce((s, r) => s + r[k], 0);
  return {
    rows,
    hasColour: rows.some((r) => r.colour),
    totals: { withVendor: sum('withVendor'), good: sum('good'), rejected: sum('rejected'), short: sum('short') },
  };
};

/**
 * The bundle issue note's lines, in bundle order, and the pieces per size in the order the sizes first appear
 * (bundles are cut size by size, so that is the size run).
 */
export const bundleIssueNoteRows = (bundles) => {
  const sorted = [...(bundles || [])].sort((a, b) => qtyOf(a.bundleNo) - qtyOf(b.bundleNo));
  const rows = sorted.map((b, i) => ({
    no: i + 1, bundle: b.bundleNo != null ? `B-${b.bundleNo}` : '', size: textOf(b.size), qty: qtyOf(b.qty), range: textOf(b.range),
  }));
  const bySize = [];
  rows.forEach((r) => {
    const found = bySize.find((s) => s.size === r.size);
    if (found) { found.bundles += 1; found.qty += r.qty; } else bySize.push({ size: r.size, bundles: 1, qty: r.qty });
  });
  return { rows, bySize, totalBundles: rows.length, totalPcs: rows.reduce((s, r) => s + r.qty, 0) };
};

/** The bundle ticket's label stock: 70 x 40 mm, the stock the asset labels use, one label per page. */
export const TICKET_STOCK = { label: '70 x 40 mm', widthMm: 70, heightMm: 40 };

/**
 * A bundle ticket: the bundle number printed large, the facts a sewing operator reads, and the QR payload
 * BundleID|StyleNo|Size|Color|Qty|CutDate|CutPONo. The bundle record carries no cut date, so that field stays
 * empty (in place, so a reader splitting on | still finds the Cut PO last) rather than taking today's date.
 */
export const bundleTicket = (bundle, po) => {
  const b = bundle || {};
  return {
    label: b.bundleNo != null ? `B-${b.bundleNo}` : '',
    qr: [b.id, po?.styleNo, b.size, po?.color, b.qty, '', po?.cutPoNo].map(textOf).join('|'),
    facts: [
      ['Style', textOf(po?.styleNo)],
      ['Colour', textOf(po?.color)],
      ['Size', textOf(b.size)],
      ['Pieces', textOf(b.qty)],
      ['Serials', textOf(b.range)],
      ['Cut PO', textOf(po?.cutPoNo)],
    ],
  };
};
