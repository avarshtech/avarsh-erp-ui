/**
 * API -> screen shape for the two Export Docs answers the screens read whole (Export Docs Phase 6):
 * the dashboard card (GET /dashboard/export-docs) and a shipment's document set
 * (GET /export-docs/shipments/{id}/documents). The reports need none: their rows carry the names
 * the Reports screen reads.
 *
 * - Every row gets the web app's route to what it names: only the web app knows its routes.
 * - The dashboard keeps the shape its tiles and cards read (Dashboard.jsx): the drafts and the
 *   shipments at risk as `quickStats`, and each table's rows (the server sends the first 12) with
 *   its total beside them.
 * - Where the card's contract names a field otherwise than the browser's own card did
 *   (`readinessPct` / `readinessPercent`, `docType` / `kind`, `shipmentId` / `id`), either is read.
 *
 * Pure, with no axios, so the unit spec imports it in Node.
 */
import { fromApi } from './shipmentAdapter';

/** A document's type as the dashboard cards and the document set name it. */
const KIND = {
  PACKING_LIST: 'PACKING_LIST',
  INVOICE: 'EXPORT_INVOICE',
  EXPORT_INVOICE: 'EXPORT_INVOICE',
  STICKER: 'STICKER_RUN',
  STICKER_RUN: 'STICKER_RUN',
};

export const shipmentRoute = (id) => `/export-docs/shipments/edit/${id}`;

/** Where a document opens: its own screen; a sticker run its list's stickers, or the console once the list is gone. */
export const documentRoute = (kind, id, plId = null) => {
  if (kind === 'PACKING_LIST') return `/export-docs/packing-lists/edit/${id}`;
  if (kind === 'EXPORT_INVOICE') return `/export-docs/invoices/edit/${id}`;
  if (kind === 'STICKER_RUN') return plId != null ? `/export-docs/stickers/${plId}` : '/export-docs/stickers';
  return null;
};

/** The dashboard card as its tiles and its two tables read it. */
export const dashboardCard = (card) => {
  const readiness = card?.readiness || {};
  const pending = card?.pending || {};
  const readinessRows = (readiness.rows || []).map((r) => {
    const id = r.shipmentId ?? r.id;
    return {
      ...r, id, readinessPercent: r.readinessPct ?? r.readinessPercent, route: shipmentRoute(id),
    };
  });
  const pendingRows = (pending.rows || []).map((r) => {
    const type = r.docType ?? r.kind;
    const kind = KIND[type] ?? type;
    return { ...r, kind, route: documentRoute(kind, r.id) };
  });
  return {
    quickStats: { inDraft: card?.draftDocuments ?? 0, shipmentsAtRisk: card?.shipmentsAtRisk ?? 0 },
    readiness: readinessRows,
    readinessTotal: readiness.total ?? readinessRows.length,
    pending: pendingRows,
    pendingTotal: pending.total ?? pendingRows.length,
  };
};

/** One group of the set, each document named by its group's kind and given its route. */
const documentsOf = (rows, kind) => (rows || []).map((d) => ({ ...d, kind, route: documentRoute(kind, d.id, d.plId) }));

/**
 * A shipment's document set as its drawer reads it: the shipment in the shape every screen holds
 * one, its packing lists, invoices and sticker runs, their counts, and whether the set is ready.
 */
export const documentSet = (set) => ({
  ...set,
  shipment: fromApi(set?.shipment ?? null),
  packingLists: documentsOf(set?.packingLists, 'PACKING_LIST'),
  invoices: documentsOf(set?.invoices, 'EXPORT_INVOICE'),
  stickerRuns: documentsOf(set?.stickerRuns, 'STICKER_RUN'),
  counts: {
    packingLists: 0, invoices: 0, stickerRuns: 0, ...(set?.counts || {}),
  },
  readyToSend: set?.readyToSend ?? 0,
  notReady: set?.notReady || [],
  complete: Boolean(set?.complete),
});
