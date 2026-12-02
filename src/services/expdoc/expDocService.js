/**
 * Export Documentation API surface — the ONLY file screens import.
 *
 * Everything is the API's: shipments (/api/v1/export-docs/shipments), packing lists, invoices and
 * carton sticker runs (/api/v1/export-docs/packing-lists, /invoices, /sticker-runs, rules and all),
 * the buyer templates for packing lists, invoices and carton stickers (/api/v1/export-docs/templates,
 * via expDocTemplateStore), the audit trail (/api/v1/export-docs/audit), and the export masters
 * (/api/v1/export-docs/documents, via expDocStore). The reports, the dashboard, the document set and
 * the notifications still run here, in the expDocMock*.js modules, against what the store and the
 * mirrors hold; the section comments record the endpoint each group would map to when they move.
 *
 * - A call that reads documents syncs the store and the packing-list, invoice and sticker-run
 *   mirrors first (withDocuments, fresh within 30 s).
 * - The modules read the API's shipments, packing lists, invoices and sticker runs from in-memory
 *   mirrors (expDocShipmentMirror, expDocPlMirror, expDocInvoiceMirror, expDocStickerRunMirror),
 *   synced before each call that reads them. The server closes or reopens a shipment as its packing
 *   lists and invoices move; their lifecycle actions read the shipment again after it.
 */
import { USE_MOCK_EXPDOC_DATA } from './expDocEnv';
import * as mockMasters from './expDocMockMasters';
import * as mockShipments from './expDocMockShipments';
import * as shipmentApi from './shipmentApi';
import * as plApi from './packingListApi';
import * as invoiceApi from './invoiceApi';
import * as stickerApi from './stickerRunApi';
import { optionOf } from './shipmentAdapter';
import { syncShipmentMirror, mirrorPut, mirrorRemove } from './expDocShipmentMirror';
import { syncPlMirror, mirrorPutPl, mirrorRemovePl } from './expDocPlMirror';
import { syncInvoiceMirror, mirrorPutInvoice, mirrorRemoveInvoice } from './expDocInvoiceMirror';
import { syncStickerRunMirror, mirrorPutStickerRun } from './expDocStickerRunMirror';
import { invoiceEdits } from './expDocInvoiceEdits';
import { syncDocuments } from './expDocStore';
import { buyerCodeOf } from './expDocMockData';
import {
  syncPackingMirror, putPackingEntry, removePackingEntry as forgetPackingEntry, canReadPacking as packingReadable,
} from './expDocPackingMirror';
import * as mockReports from './expDocMockReports';
import * as mockNotifications from './expDocMockNotifications';
import * as mockDashboard from './expDocMockDashboard';
import * as templateStore from './expDocTemplateStore';
import {
  listTemplateCandidates as candidatesFor, findNewerTemplateRevision as newerRevision,
} from './expDocTemplateBridge';
import { resolveStickerTemplate } from './expDocStickerTemplates';
import { INCOTERMS, INVOICE_STATUS, SHIPMENT_STATUS } from '../../utils/expDocConstants';
import { isSystemTemplateId } from '../../utils/expDocSystemTemplates';

const notReady = () => {
  throw new Error('Export Documentation documents are switched off (USE_MOCK_EXPDOC_DATA)');
};
const guard = (impl) => (USE_MOCK_EXPDOC_DATA ? impl : new Proxy({}, { get: () => notReady }));

const masters = guard(mockMasters);
const reports = guard(mockReports);
const notifications = guard(mockNotifications);
const dashboard = guard(mockDashboard);

/** The masters, the packing lists, the invoices and the sticker runs, fresh within 30 s, or reloaded now (`force`). Never throws. */
const syncReads = ({ force = false } = {}) => Promise.all([
  syncDocuments({ force }), syncPlMirror({ force }), syncInvoiceMirror({ force }), syncStickerRunMirror({ force }),
]);

/** A call that reads documents reads the API's: the store and the mirrors are synced first, fresh within 30 s. */
const withDocuments = (fn) => async (...a) => {
  await syncReads();
  return fn(...a);
};

/**
 * A call that reads shipments reads the API's: the mirror is synced first, fresh
 * within 30 s and holding every shipment this browser's documents name, plus any the
 * call itself names (`idsOf`).
 */
const withShipments = (fn, idsOf = () => []) => async (...a) => {
  await syncShipmentMirror([...mockShipments.documentShipmentIds(), ...idsOf(...a)]);
  return fn(...a);
};

/**
 * A call that reads cartons reads the REAL Carton Packing entries: the mirror is synced first
 * for the orders `ordersOf` names (fresh within 30 s). After the shipments, which tell it the
 * orders. It never writes.
 */
const withPacking = (fn, ordersOf = () => [], options = {}) => async (...a) => {
  await syncPackingMirror(ordersOf(...a), options);
  return fn(...a);
};

/** What Carton Packing asks of the packing lists: no toast (its screens degrade on their own), and never a long wait. */
const QUIET = { silent: true, timeout: 10000 };

// ── Masters ── GET /export-docs/masters/*
// Incoterms are a fixed list (utils/expDocConstants.js); ports come from the port catalogue
// (services/master/portService.js).
export const listIncoterms = async () => INCOTERMS;
export const listHsCodes = withDocuments((...a) => masters.listHsCodes(...a));
export const getExporterProfileExtra = (...a) => masters.getExporterProfileExtra(...a);
export const getTenantConfig = (...a) => masters.getTenantConfig(...a);
export const getFxRate = withDocuments((...a) => masters.getFxRate(...a));

// ── Shipments ── REAL API /export-docs/shipments
// Every record carries its document counts, and every write lands in the mirror at
// once, so the next document raised sees it.
export const searchShipments = async (params = {}) => {
  const [page] = await Promise.all([shipmentApi.searchApiShipments(params), syncReads()]);
  return { ...page, content: mockShipments.withLocalDocumentsAll(page.content) };
};
/** `silent` for a document's printed header, which shows a dash for a shipment it cannot read. */
export const getShipment = async (id, { silent = false } = {}) => {
  const [shipment] = await Promise.all([shipmentApi.getApiShipment(id, { silent }), syncReads()]);
  return mockShipments.withLocalDocuments(shipment);
};
/** The pickers' shipments: the OPEN ones for a new document, every one for a report filter. */
export const listShipmentOptions = async ({ includeClosed = false } = {}) => {
  const page = await shipmentApi.searchApiShipments({
    status: includeClosed ? undefined : SHIPMENT_STATUS.OPEN, page: 0, size: 200,
  });
  return page.content.map((s) => optionOf({ ...s, buyerCode: buyerCodeOf(s.buyerName) }));
};
export const createShipment = async (shipment) =>
  mockShipments.withLocalDocuments(mirrorPut(await shipmentApi.createApiShipment(shipment)));
export const updateShipment = async (id, shipment) =>
  mockShipments.withLocalDocuments(mirrorPut(await shipmentApi.updateApiShipment(id, shipment)));
/** A closed shipment opened again by hand (decision 7's remedy): the answer lands in the mirror like a save's. */
export const reopenShipment = async (shipment) =>
  mockShipments.withLocalDocuments(mirrorPut(await shipmentApi.reopenApiShipment(shipment.id)));
/** Takes the record (id, version). The API refuses it while packing lists, invoices or sticker runs name it. */
export const deleteShipment = async (shipment) => {
  await shipmentApi.deleteApiShipment(shipment.id, shipment.version);
  mirrorRemove(shipment.id);
};
/** The consignee's orders for the Orders picker: every status but cancelled, at the working branch. */
export const listConsigneeOrders = (buyerId, search, shipmentId) => shipmentApi.listApiOrderOptions(buyerId, search, 50, shipmentId);

// ── Carton packing entry ── the Packing screens use the real API
//    (services/production/packingService.js). These let the Carton Packing screens see the
//    packing lists that hold their entries, and the dashboard see a save at once.
/** Whether this user can read Carton Packing, without which a packing list shows no cartons. */
export const canReadPacking = () => packingReadable();
/** The most entries one question names. */
const ENTRIES_PER_ASK = 200;
/**
 * entry id -> the live packing lists holding it ([{ plId, plNo, status, buyerPoNo }]). Quiet: a
 * refusal rejects without a toast, and the screen shows no lists.
 */
export const packingListsOfEntries = async (entryIds = []) => {
  const ids = [...new Set(entryIds.map(Number).filter((id) => Number.isInteger(id) && id > 0))];
  const out = {};
  for (let i = 0; i < ids.length; i += ENTRIES_PER_ASK) {
    Object.assign(out, await plApi.getApiListsOfEntries(ids.slice(i, i + ENTRIES_PER_ASK), QUIET));
  }
  return out;
};
/** A Carton Packing save, seen at once by the dashboard. */
export const afterPackingEntrySaved = (entry) => putPackingEntry(entry);
export const afterPackingEntryDeleted = (entry) => forgetPackingEntry(entry);

// ── Packing lists ── REAL API /export-docs/packing-lists (packingListApi)
//    The server holds the lists and runs their rules. A command on a draft's blocks or plan
//    takes (id, …, version); the header, the warnings, the template and the lifecycle take the
//    list itself and send its version. Every answer lands in the mirror at once (expDocPlMirror),
//    which the invoice, sticker, report and dashboard rules read. The server closes or reopens
//    the shipment itself; a lifecycle action reads it again for the shipment mirror.

/** A list as the workspace reads it: the API's answer, in the mirror; its sticker-run count is the server's. */
const adopt = (pl) => (pl?.id == null ? pl : mirrorPutPl(pl));

/** The shipment read again, as the server may have closed or reopened it. Quiet: the action stands either way. */
const refreshShipment = async (shipmentId) => {
  if (shipmentId == null) return;
  try {
    mirrorPut(await shipmentApi.getApiShipment(shipmentId, { silent: true }));
  } catch {
    // The mirror's next refresh reads it
  }
};

/** A lifecycle action: its answer lands in the mirror, and its shipment is read again. */
const lifecycle = (fn) => async (...a) => {
  const pl = adopt(await fn(...a));
  await refreshShipment(pl?.shipmentId);
  return pl;
};

/** The standard layout is the API's null template; the pickers name it SYSTEM-PACKING_LIST. */
const apiTemplateId = (templateId) => (isSystemTemplateId(templateId) ? null : (templateId ?? null));

/** The register: the API's page, each list with its stored totals and findings. */
export const searchPackingLists = (params = {}) => plApi.searchApiPackingLists(params);
/** One list as the workspace reads it; the masters loaded alongside. */
export const getPackingList = async (id) => {
  const [pl] = await Promise.all([plApi.getApiPackingList(id), syncDocuments()]);
  return adopt(pl);
};
/**
 * `templateId` is the template the user chose (null or a SYSTEM-* id: the standard layout); the
 * server numbers the list (PKL/…), snapshots the template and reads the shipment's orders.
 */
export const createPackingList = async (payload) =>
  adopt(await plApi.createApiPackingList({ ...payload, templateId: apiTemplateId(payload.templateId) }));
/** A draft's header, saved whole: the list's own values with `patch` over them, at the list's version. */
export const updatePackingList = async (pl, patch = {}) =>
  adopt(await plApi.updateApiPlHeader(pl.id, { ...pl, ...patch, version: pl.version }));
/** Reads the cartons and the orders again, so new packing and corrections arrive. */
export const refreshFromPacking = async (pl) => adopt(await plApi.refreshApiPackingList(pl.id, pl.version));
/** A warning acknowledged with a reason; `finding` names it ({ code, targetKey }). */
export const acknowledgeWarning = async (pl, finding, reason) =>
  adopt(await plApi.acknowledgeApiFinding(pl.id, pl.version, finding, reason));
/** Block actions on a draft: take units (entry x PO) on, take one off, move a block, drop an orphan. */
export const bindPackingEntries = async (id, units, version) => adopt(await plApi.bindApiUnits(id, version, units));
export const removePackingEntry = async (id, unit, version) => adopt(await plApi.unbindApiUnit(id, version, unit));
export const moveBlock = async (id, orderId, delta, version) => adopt(await plApi.moveApiBlock(id, version, orderId, delta));
export const dropBlock = async (id, orderId, version) => adopt(await plApi.dropApiBlock(id, version, orderId));
/** The buyer's plan of one order on a draft, and a planned range marked (or no longer) Not shipping. */
export const savePlPlan = async (id, orderId, rows, version) => adopt(await plApi.saveApiPlan(id, version, orderId, rows));
export const markPlanNotShipping = async (id, orderId, planRowId, reason, version) =>
  adopt(await plApi.markApiNotShipping(id, version, orderId, planRowId, reason));
/** For Carton Packing: the draft lists that plan cartons of this order still to pack. Quiet, as its screen degrades. */
export const listOpenPlansForOrder = (orderId) => plApi.getApiOpenPlans(orderId, QUIET);
/** Move a draft to a newer revision of its template, or (with a reason) to another template. */
export const changePlTemplate = async (pl, templateId, reason) =>
  adopt(await plApi.changeApiPlTemplate(pl.id, pl.version, apiTemplateId(templateId), reason));
/** Finalise a draft: final at once, frozen with its template version. */
export const finalisePackingList = lifecycle((pl) => plApi.finaliseApiPackingList(pl.id, pl.version));
/** Release a final list with the export documents; `detail` says how. */
export const markPackingListExported = lifecycle((pl, { detail } = {}) => plApi.releaseApiPackingList(pl.id, pl.version, detail));
export const cancelPackingList = lifecycle((pl, reason) => plApi.cancelApiPackingList(pl.id, pl.version, reason));
const revise = lifecycle((pl, reason) => plApi.reviseApiPackingList(pl.id, pl.version, reason));
/** A final or released list revised: the answer is the new draft; the revision it supersedes is read again. */
export const revisePackingList = async (pl, reason) => {
  const draft = await revise(pl, reason);
  await syncPlMirror({ force: true });
  return draft;
};
export const comparePackingLists = (idA, idB) => plApi.compareApiPackingLists(idA, idB);
/**
 * Takes the record (id, version, revision, shipmentId). A draft revision deleted brings back the
 * revision it superseded, and the shipment follows what remains.
 */
export const deletePackingList = async (record) => {
  await plApi.deleteApiPackingList(record.id, record.version);
  mirrorRemovePl(record.id);
  if (record.revision > 0) await syncPlMirror({ force: true });
  await refreshShipment(record.shipmentId);
};
/** What a new packing list of a shipment could take, order by order and PO by PO. */
export const listBindableForShipment = (shipmentId) => plApi.getApiBindable(shipmentId);

// ── Carton stickers ── REAL API /export-docs/sticker-runs (stickerRunApi)
//    The server checks, numbers (STK/…) and records the runs, and answers with the cartons and the
//    context they print in. The layout is still chosen here, from the buyer's templates by name
//    (expDocStickerTemplates): the standard one is the API's null template. A run the server makes
//    lands in the run mirror at once (expDocStickerRunMirror), which the document set, the reports
//    and the templates' use read.

/** The standard layout is the API's null template; the pickers name it SYSTEM-STICKER. */
const stickerTemplateId = (templateId) => (isSystemTemplateId(templateId) ? null : (templateId ?? null));

/** The most runs a list's history reads: the newest, one page of the server's. */
const HISTORY = 500;

/**
 * Everything the workspace prints from, for one list, scope and layout choice: the list, the runs
 * of its number (every revision and group, newest first, at most HISTORY), the layout picked and the
 * choices, and the server's pre-flight of the layout (the groups, the cartons in scope, N, the EANs,
 * what is printed: that one counts every run).
 */
export const getStickerContext = async (plId, { scope, templateId } = {}) => {
  const [pl, history] = await Promise.all([
    plApi.getApiPackingList(plId), stickerApi.searchApiStickerRuns({ plId, size: HISTORY }),
  ]);
  const runs = history.content || [];
  const { layout, layoutOptions } = await resolveStickerTemplate(
    { buyerName: pl.buyerName, latestTemplateCode: runs[0]?.templateCode ?? null }, templateId,
  );
  const check = await stickerApi.getApiStickerPreflight(plId, { scope, templateId: stickerTemplateId(layout?.id) });
  return {
    pl: adopt(pl),
    layout,
    layoutOptions,
    runs,
    printGroups: check.groups || [],
    printGroup: check.group,
    totalCartonsInShipment: check.cartonTotal,
    selectedCount: check.cartonCount,
    selectedRanges: check.selectedRanges,
    selectedLabel: check.selectedLabel,
    eanMissing: check.eanMissing,
    printedRanges: check.printedRanges,
    printedLabel: check.printedLabel,
  };
};

/**
 * Whether a run of the layout can print as asked, and what it needs: the server's pre-flight with the
 * faces and the barcode switch on screen. `reprintNeeded` is the cartons changed since they were
 * printed (V-14); `blockedReason` the first reason it cannot print. `options.silent` for a screen
 * that shows a failure itself.
 */
export const checkStickerGeneration = async (plId, {
  scope, templateId, printBarcodes, faceKeys,
} = {}, options) => {
  const check = await stickerApi.getApiStickerPreflight(plId, {
    scope, templateId: stickerTemplateId(templateId), printBarcodes, faceKeys,
  }, options);
  return {
    version: check.version,
    cartonCount: check.cartonCount,
    labelCount: check.labelCount,
    blocked: check.blocked || [],
    blockedCount: check.blockedCount,
    reprintNeeded: check.stale || [],
    isDraft: check.status === 'DRAFT',
    requiresOverride: (check.needs || []).includes('OVERRIDE'),
    needs: check.needs || [],
    canGenerate: check.canPrint,
    blockedReason: (check.reasons || [])[0] || null,
  };
};

/** One page of the scope's cartons, and the context their labels render in. Cost is the page, not the shipment. */
export const previewCartons = (plId, { scope, page = 0, pageSize = 8 } = {}) =>
  stickerApi.getApiStickerCartons(plId, { scope, page, size: pageSize });

/**
 * A run made on the server, at the list's version the screen read (`version`): numbered (STK/…),
 * checked and recorded. Quiet: the workspace shows a refusal itself. The answer is the run, with the
 * layout it recorded; it lands in the run mirror.
 */
export const generateStickerRun = async (plId, {
  version, scope, templateId, paper, faceKeys, printBarcodes, askValues, overrideReason, reprintReason,
} = {}) => mirrorPutStickerRun(await stickerApi.createApiStickerRun({
  plId,
  plVersion: version,
  templateId: stickerTemplateId(templateId),
  scope,
  paper,
  faceKeys,
  printBarcodes,
  askValues,
  overrideReason,
  reprintReason,
}, { silent: true }));

/** Every carton a recorded run prints, and the context they render in: what its print window shows. Quiet, as the run. */
export const stickerRunCartons = (run) =>
  stickerApi.getAllApiStickerCartons(run.plId, { scope: run.scope }, { silent: true });

/** The runs, newest first: the console's history. */
export const searchStickerRuns = (params = {}) => stickerApi.searchApiStickerRuns(params);

/**
 * When one carton was printed, by which runs, oldest first: the runs of the list's number in the
 * carton's group (under a restart rule a carton number is one group's), the newest HISTORY of them,
 * read off their ranges.
 */
export const cartonPrintHistory = async (plId, cartonNo, group = null) => {
  const n = Number(cartonNo);
  const { content } = await stickerApi.searchApiStickerRuns({ plId, group, size: HISTORY });
  const events = [...(content || [])].reverse().flatMap((run) => run.prints
    .filter((p) => n >= p.from && n <= p.to)
    .map((p) => ({
      runNo: run.runNo,
      at: p.at,
      by: p.by,
      plRevision: run.plRevision,
      templateVersion: run.templateVersion,
      paper: run.paper,
      isReprint: run.isReprint,
      reason: run.reprintReason || run.overrideReason || null,
    })));
  return { cartonNo: n, timesPrinted: events.length, events };
};

// ── Export invoices ── REAL API /export-docs/invoices (invoiceApi)
//    The server holds the invoices and runs their rules: it prices, checks, numbers (EXP/… at
//    finalise, gapless) and freezes them. Every write takes the invoice and sends its version;
//    every answer lands in the mirror at once (expDocInvoiceMirror), which the report, dashboard
//    and shipment rules read. The server closes or reopens the shipment itself; a lifecycle action
//    reads it again for the shipment mirror.

/** An invoice the API answered with, in the mirror. */
const adoptInvoice = (inv) => (inv?.id == null ? inv : mirrorPutInvoice(inv));

/** A lifecycle action: its answer lands in the mirror, and its shipment is read again. */
const invoiceLifecycle = (fn) => async (...a) => {
  const inv = adoptInvoice(await fn(...a));
  await refreshShipment(inv?.shipmentId);
  return inv;
};

/** The register: the API's page, each invoice with its stored totals. */
export const searchInvoices = (params = {}) => invoiceApi.searchApiInvoices(params);
/** One invoice as the form reads it: lines, findings, its packing lists and their staleness. */
export const getInvoice = async (id) => adoptInvoice(await invoiceApi.getApiInvoice(id));
/** The final packing lists a new invoice could take, each saying whether it may. */
export const listInvoiceablePls = (params = {}) => invoiceApi.getApiInvoiceablePls(params);
/**
 * `templateId` is the template the user chose (null or a SYSTEM-* id: the standard layout); the
 * server reads the orders' currency and terms and the customs rate, and builds the lines.
 */
export const createInvoice = async (payload) =>
  adoptInvoice(await invoiceApi.createApiInvoice({ ...payload, templateId: apiTemplateId(payload.templateId) }));
/** Move a draft to a newer revision of its template, or (with a reason) to another template: the lines are rebuilt. */
export const changeInvoiceTemplate = async (inv, templateId, reason) =>
  adoptInvoice(await invoiceApi.changeApiInvoiceTemplate(inv.id, inv.version, apiTemplateId(templateId), reason));
/**
 * A draft's edits saved (expDocInvoiceEdits): the header whole, then the changed rates with
 * `rateReason`, then the changed HS codes, each at the version the step before answered with.
 * When a later step is refused, what the earlier ones saved stays saved: the error carries the
 * invoice as it now stands (`e.invoice`), so the form keeps the edits still to send.
 */
export const updateInvoice = async (inv, draft = {}, { rateReason } = {}) => {
  const { header, rates, hsCodes } = invoiceEdits(inv, draft);
  if (rates.length && !rateReason) throw new Error('Give a reason for the rates you changed.');
  let current = inv;
  try {
    if (header) current = adoptInvoice(await invoiceApi.updateApiInvoiceHeader(inv.id, { ...inv, ...draft, version: inv.version }));
    if (rates.length) current = adoptInvoice(await invoiceApi.overrideApiRates(inv.id, current.version, rates, rateReason));
    if (hsCodes.length) current = adoptInvoice(await invoiceApi.setApiHsCodes(inv.id, current.version, hsCodes));
  } catch (e) {
    if (current !== inv) e.invoice = current;
    throw e;
  }
  return current;
};
/** What a draft's edits change (the header, the rates, the HS codes): the form asks for a reason when rates changed. */
export { invoiceEdits } from './expDocInvoiceEdits';
/** The exchange rate set by hand with a reason, or (`fxRate` null) back to the customs rate in force. */
export const overrideInvoiceFx = async (inv, fxRate, reason) =>
  adoptInvoice(await invoiceApi.overrideApiFx(inv.id, inv.version, fxRate, reason));
/** The lines built again from the packing lists; at another grain (`grain`) with a reason. Rate overrides are kept. */
export const regenerateInvoiceLines = async (inv, { grain, reason } = {}) =>
  adoptInvoice(await invoiceApi.regenerateApiInvoice(inv.id, inv.version, { grain, reason }));
/** A warning acknowledged with a reason; `finding` names it ({ code, targetKey }). */
export const acknowledgeInvoiceWarning = async (inv, finding, reason) =>
  adoptInvoice(await invoiceApi.acknowledgeApiInvoiceFinding(inv.id, inv.version, finding, reason));
/** Finalise a draft (numbered and final at once), or cancel a final or released invoice with a reason (it keeps its number). */
export const changeInvoiceStatus = invoiceLifecycle((inv, next, { reason } = {}) => {
  if (next === INVOICE_STATUS.FINAL) return invoiceApi.finaliseApiInvoice(inv.id, inv.version);
  if (next === INVOICE_STATUS.CANCELLED) return invoiceApi.cancelApiInvoice(inv.id, inv.version, reason);
  throw new Error(`An invoice is not moved to ${next} directly.`);
});
/** Release a final invoice with the export documents; `detail` says how. */
export const markInvoiceExported = invoiceLifecycle((inv, { detail } = {}) =>
  invoiceApi.releaseApiInvoice(inv.id, inv.version, detail));
const reviseOnServer = invoiceLifecycle((inv, reason) => invoiceApi.reviseApiInvoice(inv.id, inv.version, reason));
/** A final or released invoice revised: the answer is the new draft; the invoice it supersedes is read again. */
export const reviseInvoice = async (inv, reason) => {
  const draft = await reviseOnServer(inv, reason);
  await syncInvoiceMirror({ force: true });
  return draft;
};
/**
 * Takes the record (id, version, revision, shipmentId). A draft revision deleted brings back the
 * invoice it superseded, and the shipment follows what remains.
 */
export const deleteInvoice = async (record) => {
  await invoiceApi.deleteApiInvoice(record.id, record.version);
  mirrorRemoveInvoice(record.id);
  if (record.revision > 0) await syncInvoiceMirror({ force: true });
  await refreshShipment(record.shipmentId);
};

// ── Buyer document templates ── REAL API /export-docs/templates (packing list,
//    invoice and carton sticker). Writes take the template object. A template shows how
//    many documents use it, so the documents are synced first.
export const listAllTemplates = withDocuments((...a) => templateStore.listAllTemplates(...a));
export const getTemplate = withDocuments((...a) => templateStore.getTemplate(...a));
export const createTemplate = withDocuments((...a) => templateStore.createTemplate(...a));
export const saveUploadedTemplates = withDocuments((...a) => templateStore.saveUploadedTemplates(...a));
export const cloneTemplate = withDocuments((...a) => templateStore.cloneTemplate(...a));
export const newTemplateVersion = withDocuments((...a) => templateStore.newTemplateVersion(...a));
export const updateTemplate = withDocuments((...a) => templateStore.updateTemplate(...a));
export const publishTemplate = withDocuments((...a) => templateStore.publishTemplate(...a));
export const retireTemplate = withDocuments((...a) => templateStore.retireTemplate(...a));
export const deleteTemplate = (...a) => templateStore.deleteTemplate(...a);
export const compareTemplates = (...a) => templateStore.compareTemplates(...a);
export const getTemplateSample = withShipments((...a) => templateStore.getTemplateSample(...a));
export const listTemplateCandidates = (...a) => candidatesFor(...a);
export const findNewerTemplateRevision = (...a) => newerRevision(...a);
export {
  extractTemplate, templateAiErrorMessage, isAiNotConfigured, isNotATemplateDocument,
} from './exportTemplateAiApi';

// ── Reports ── /export-docs/reports; the audit trail is the REAL API's /export-docs/audit,
//    the server's lines merged with the ones this browser still writes for sticker runs
export const packingStatusReport = withDocuments(withShipments((...a) => reports.packingStatusReport(...a)));
export const shipmentRegisterReport = withDocuments(withShipments((...a) => reports.shipmentRegisterReport(...a)));
export const invoiceRegisterReport = withDocuments(withShipments((...a) => reports.invoiceRegisterReport(...a)));
export const varianceReport = withDocuments(withShipments((...a) => reports.varianceReport(...a)));
export const cartonMasterReport = withDocuments(withShipments((...a) => reports.cartonMasterReport(...a)));
export const templateCoverageReport = withDocuments(async (params = {}) => reports.templateCoverageReport({
  ...params, apiTemplates: await templateStore.apiTemplateSummaries(),
}));
export const productivityReport = withDocuments(withShipments((...a) => reports.productivityReport(...a)));
export const searchAudit = (params = {}) => plApi.searchApiExportAudit(params);

// ── Dashboard (§11.1 "Receives back") ── GET /export-docs/dashboard
export const getExpDocDashboard = withDocuments(withShipments(withPacking(
  (...a) => dashboard.getExpDocDashboard(...a), () => mockShipments.openShipmentOrderIds(),
)));

// ── Document set (§18) ── GET /export-docs/shipments/{id}/documents
export const getShipmentDocumentSet = withDocuments(withShipments(
  (...a) => mockShipments.getShipmentDocumentSet(...a), (shipmentId) => [shipmentId],
));

/*
 * Notifications (§23) — GET/PATCH/DELETE /notifications, filtered by module.
 *
 * The ERP already has a real notification API; these exist because it has no
 * Export Documentation topics yet. `NotificationCenter` merges what this returns
 * with the API's rows, so the cutover is deleting this block, not rewriting a screen.
 * Listing them raises the ETD reminders, which read the shipments.
 */
export const listExpDocNotifications = withDocuments(withShipments((...a) => notifications.listNotifications(...a)));
export const expDocUnreadCount = withDocuments(withShipments((...a) => notifications.unreadCount(...a)));
export const markExpDocNotificationRead = (...a) => notifications.markRead(...a);
export const markExpDocNotificationUnread = (...a) => notifications.markUnread(...a);
export const markAllExpDocNotificationsRead = (...a) => notifications.markAllRead(...a);
export const deleteExpDocNotification = (...a) => notifications.removeNotification(...a);
export const deleteReadExpDocNotifications = (...a) => notifications.removeReadNotifications(...a);
export { EXPDOC_NOTIFICATION } from './expDocMockNotifications';
