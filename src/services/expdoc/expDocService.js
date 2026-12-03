/**
 * Export Documentation API surface — the ONLY file screens import.
 *
 * Everything is the API's: shipments (/api/v1/export-docs/shipments), packing lists, invoices and
 * carton sticker runs (/api/v1/export-docs/packing-lists, /invoices, /sticker-runs, rules and all),
 * the buyer templates for packing lists, invoices and carton stickers (/api/v1/export-docs/templates,
 * via expDocTemplateStore), the audit trail (/api/v1/export-docs/audit), and the export masters
 * (/api/v1/export-docs/documents, via expDocStore). Since Export Docs Phase 6 the server also computes
 * the reports (/export-docs/reports/*), the dashboard card (/dashboard/export-docs), each shipment's
 * document set (/export-docs/shipments/{id}/documents), how many documents use each template
 * (/export-docs/templates/usage) and each shipment's document counts. The notifications are the
 * server's (/api/v1/notifications, NotificationCenter) since Export Docs Phase 5.
 *
 * - A call that reads the masters syncs them first (withDocuments, fresh within 30 s).
 * - The template preview reads the API's shipments from an in-memory mirror (expDocShipmentMirror),
 *   synced before it runs; every shipment the API answers with lands there at once. The server closes
 *   or reopens a shipment as its packing lists and invoices move; their lifecycle actions read the
 *   shipment again after it.
 */
import { USE_MOCK_EXPDOC_DATA } from './expDocEnv';
import * as mockMasters from './expDocMockMasters';
import { decorate } from './expDocMockShipments';
import * as shipmentApi from './shipmentApi';
import * as plApi from './packingListApi';
import * as invoiceApi from './invoiceApi';
import * as stickerApi from './stickerRunApi';
import * as reportsApi from './exportReportsApi';
import { getApiExpDocDashboard } from './expDocDashboardApi';
import { dashboardCard, documentSet } from './expDocReadAdapter';
import { optionOf } from './shipmentAdapter';
import { syncShipmentMirror, mirrorPut, mirrorRemove } from './expDocShipmentMirror';
import { invoiceEdits } from './expDocInvoiceEdits';
import { syncDocuments } from './expDocStore';
import { buyerCodeOf } from './expDocMockData';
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

/** A call that reads the masters reads the API's: they are synced first, fresh within 30 s. */
const withDocuments = (fn) => async (...a) => {
  await syncDocuments();
  return fn(...a);
};

/** A call that reads shipments reads the API's: the mirror is synced first, fresh within 30 s. */
const withShipments = (fn) => async (...a) => {
  await syncShipmentMirror();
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
// Every record carries its document counts, the server's (packingListCount, invoiceCount), and
// every write lands in the mirror at once. A read syncs the masters alongside.
export const searchShipments = async (params = {}) => {
  const [page] = await Promise.all([shipmentApi.searchApiShipments(params), syncDocuments()]);
  return { ...page, content: page.content.map(decorate) };
};
/** `silent` for a document's printed header, which shows a dash for a shipment it cannot read. */
export const getShipment = async (id, { silent = false } = {}) => {
  const [shipment] = await Promise.all([shipmentApi.getApiShipment(id, { silent }), syncDocuments()]);
  return decorate(shipment);
};
/** The pickers' shipments: the OPEN ones for a new document, every one for a report filter. */
export const listShipmentOptions = async ({ includeClosed = false } = {}) => {
  const page = await shipmentApi.searchApiShipments({
    status: includeClosed ? undefined : SHIPMENT_STATUS.OPEN, page: 0, size: 200,
  });
  return page.content.map((s) => optionOf({ ...s, buyerCode: buyerCodeOf(s.buyerName) }));
};
export const createShipment = async (shipment) => decorate(mirrorPut(await shipmentApi.createApiShipment(shipment)));
export const updateShipment = async (id, shipment) =>
  decorate(mirrorPut(await shipmentApi.updateApiShipment(id, shipment)));
/** A closed shipment opened again by hand (decision 7's remedy): the answer lands in the mirror like a save's. */
export const reopenShipment = async (shipment) => decorate(mirrorPut(await shipmentApi.reopenApiShipment(shipment.id)));
/** Takes the record (id, version). The API refuses it while packing lists, invoices or sticker runs name it. */
export const deleteShipment = async (shipment) => {
  await shipmentApi.deleteApiShipment(shipment.id, shipment.version);
  mirrorRemove(shipment.id);
};
/** The consignee's orders for the Orders picker: every status but cancelled, at the working branch. */
export const listConsigneeOrders = (buyerId, search, shipmentId) => shipmentApi.listApiOrderOptions(buyerId, search, 50, shipmentId);

// ── Carton packing entry ── the Packing screens use the real API
//    (services/production/packingService.js). These let the Carton Packing screens see the
//    packing lists that hold their entries.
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

// ── Packing lists ── REAL API /export-docs/packing-lists (packingListApi)
//    The server holds the lists and runs their rules. A command on a draft's blocks or plan
//    takes (id, …, version); the header, the warnings, the template and the lifecycle take the
//    list itself and send its version. The server closes or reopens the shipment itself; a
//    lifecycle action reads it again for the shipment mirror.

/** The shipment read again, as the server may have closed or reopened it. Quiet: the action stands either way. */
const refreshShipment = async (shipmentId) => {
  if (shipmentId == null) return;
  try {
    mirrorPut(await shipmentApi.getApiShipment(shipmentId, { silent: true }));
  } catch {
    // The mirror's next refresh reads it
  }
};

/** A lifecycle action: its shipment is read again. */
const lifecycle = (fn) => async (...a) => {
  const pl = await fn(...a);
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
  return pl;
};
/**
 * `templateId` is the template the user chose (null or a SYSTEM-* id: the standard layout); the
 * server numbers the list (PKL/…), snapshots the template and reads the shipment's orders.
 */
export const createPackingList = async (payload) =>
  plApi.createApiPackingList({ ...payload, templateId: apiTemplateId(payload.templateId) });
/** A draft's header, saved whole: the list's own values with `patch` over them, at the list's version. */
export const updatePackingList = async (pl, patch = {}) => plApi.updateApiPlHeader(pl.id, { ...pl, ...patch, version: pl.version });
/** Reads the cartons and the orders again, so new packing and corrections arrive. */
export const refreshFromPacking = async (pl) => plApi.refreshApiPackingList(pl.id, pl.version);
/** A warning acknowledged with a reason; `finding` names it ({ code, targetKey }). */
export const acknowledgeWarning = async (pl, finding, reason) => plApi.acknowledgeApiFinding(pl.id, pl.version, finding, reason);
/** Block actions on a draft: take units (entry x PO) on, take one off, move a block, drop an orphan. */
export const bindPackingEntries = async (id, units, version) => plApi.bindApiUnits(id, version, units);
export const removePackingEntry = async (id, unit, version) => plApi.unbindApiUnit(id, version, unit);
export const moveBlock = async (id, orderId, delta, version) => plApi.moveApiBlock(id, version, orderId, delta);
export const dropBlock = async (id, orderId, version) => plApi.dropApiBlock(id, version, orderId);
/** The buyer's plan of one order on a draft, and a planned range marked (or no longer) Not shipping. */
export const savePlPlan = async (id, orderId, rows, version) => plApi.saveApiPlan(id, version, orderId, rows);
export const markPlanNotShipping = async (id, orderId, planRowId, reason, version) =>
  plApi.markApiNotShipping(id, version, orderId, planRowId, reason);
/** For Carton Packing: the draft lists that plan cartons of this order still to pack. Quiet, as its screen degrades. */
export const listOpenPlansForOrder = (orderId) => plApi.getApiOpenPlans(orderId, QUIET);
/** Move a draft to a newer revision of its template, or (with a reason) to another template. */
export const changePlTemplate = async (pl, templateId, reason) =>
  plApi.changeApiPlTemplate(pl.id, pl.version, apiTemplateId(templateId), reason);
/** Finalise a draft: final at once, frozen with its template version. */
export const finalisePackingList = lifecycle((pl) => plApi.finaliseApiPackingList(pl.id, pl.version));
/** Release a final list with the export documents; `detail` says how. */
export const markPackingListExported = lifecycle((pl, { detail } = {}) => plApi.releaseApiPackingList(pl.id, pl.version, detail));
export const cancelPackingList = lifecycle((pl, reason) => plApi.cancelApiPackingList(pl.id, pl.version, reason));
/** A final or released list revised: the answer is the new draft. */
export const revisePackingList = lifecycle((pl, reason) => plApi.reviseApiPackingList(pl.id, pl.version, reason));
export const comparePackingLists = (idA, idB) => plApi.compareApiPackingLists(idA, idB);
/**
 * Takes the record (id, version, revision, shipmentId). A draft revision deleted brings back the
 * revision it superseded, and the shipment follows what remains.
 */
export const deletePackingList = async (record) => {
  await plApi.deleteApiPackingList(record.id, record.version);
  await refreshShipment(record.shipmentId);
};
/** What a new packing list of a shipment could take, order by order and PO by PO. */
export const listBindableForShipment = (shipmentId) => plApi.getApiBindable(shipmentId);

// ── Carton stickers ── REAL API /export-docs/sticker-runs (stickerRunApi)
//    The server checks, numbers (STK/…) and records the runs, and answers with the cartons and the
//    context they print in. The layout is still chosen here, from the buyer's templates by name
//    (expDocStickerTemplates): the standard one is the API's null template.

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
    pl,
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
 * layout it recorded.
 */
export const generateStickerRun = async (plId, {
  version, scope, templateId, paper, faceKeys, printBarcodes, askValues, overrideReason, reprintReason,
} = {}) => stickerApi.createApiStickerRun({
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
}, { silent: true });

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
//    finalise, gapless) and freezes them. Every write takes the invoice and sends its version.
//    The server closes or reopens the shipment itself; a lifecycle action reads it again for the
//    shipment mirror.

/** A lifecycle action: its shipment is read again. */
const invoiceLifecycle = (fn) => async (...a) => {
  const inv = await fn(...a);
  await refreshShipment(inv?.shipmentId);
  return inv;
};

/** The register: the API's page, each invoice with its stored totals. */
export const searchInvoices = (params = {}) => invoiceApi.searchApiInvoices(params);
/** One invoice as the form reads it: lines, findings, its packing lists and their staleness. */
export const getInvoice = async (id) => invoiceApi.getApiInvoice(id);
/** The final packing lists a new invoice could take, each saying whether it may. */
export const listInvoiceablePls = (params = {}) => invoiceApi.getApiInvoiceablePls(params);
/**
 * `templateId` is the template the user chose (null or a SYSTEM-* id: the standard layout); the
 * server reads the orders' currency and terms and the customs rate, and builds the lines.
 */
export const createInvoice = async (payload) =>
  invoiceApi.createApiInvoice({ ...payload, templateId: apiTemplateId(payload.templateId) });
/** Move a draft to a newer revision of its template, or (with a reason) to another template: the lines are rebuilt. */
export const changeInvoiceTemplate = async (inv, templateId, reason) =>
  invoiceApi.changeApiInvoiceTemplate(inv.id, inv.version, apiTemplateId(templateId), reason);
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
    if (header) current = await invoiceApi.updateApiInvoiceHeader(inv.id, { ...inv, ...draft, version: inv.version });
    if (rates.length) current = await invoiceApi.overrideApiRates(inv.id, current.version, rates, rateReason);
    if (hsCodes.length) current = await invoiceApi.setApiHsCodes(inv.id, current.version, hsCodes);
  } catch (e) {
    if (current !== inv) e.invoice = current;
    throw e;
  }
  return current;
};
/** What a draft's edits change (the header, the rates, the HS codes): the form asks for a reason when rates changed. */
export { invoiceEdits } from './expDocInvoiceEdits';
/** The exchange rate set by hand with a reason, or (`fxRate` null) back to the customs rate in force. */
export const overrideInvoiceFx = async (inv, fxRate, reason) => invoiceApi.overrideApiFx(inv.id, inv.version, fxRate, reason);
/** The lines built again from the packing lists; at another grain (`grain`) with a reason. Rate overrides are kept. */
export const regenerateInvoiceLines = async (inv, { grain, reason } = {}) =>
  invoiceApi.regenerateApiInvoice(inv.id, inv.version, { grain, reason });
/** A warning acknowledged with a reason; `finding` names it ({ code, targetKey }). */
export const acknowledgeInvoiceWarning = async (inv, finding, reason) =>
  invoiceApi.acknowledgeApiInvoiceFinding(inv.id, inv.version, finding, reason);
/** Finalise a draft (numbered and final at once), or cancel a final or released invoice with a reason (it keeps its number). */
export const changeInvoiceStatus = invoiceLifecycle((inv, next, { reason } = {}) => {
  if (next === INVOICE_STATUS.FINAL) return invoiceApi.finaliseApiInvoice(inv.id, inv.version);
  if (next === INVOICE_STATUS.CANCELLED) return invoiceApi.cancelApiInvoice(inv.id, inv.version, reason);
  throw new Error(`An invoice is not moved to ${next} directly.`);
});
/** Release a final invoice with the export documents; `detail` says how. */
export const markInvoiceExported = invoiceLifecycle((inv, { detail } = {}) =>
  invoiceApi.releaseApiInvoice(inv.id, inv.version, detail));
/** A final or released invoice revised: the answer is the new draft. */
export const reviseInvoice = invoiceLifecycle((inv, reason) => invoiceApi.reviseApiInvoice(inv.id, inv.version, reason));
/**
 * Takes the record (id, version, revision, shipmentId). A draft revision deleted brings back the
 * invoice it superseded, and the shipment follows what remains.
 */
export const deleteInvoice = async (record) => {
  await invoiceApi.deleteApiInvoice(record.id, record.version);
  await refreshShipment(record.shipmentId);
};

// ── Buyer document templates ── REAL API /export-docs/templates (packing list,
//    invoice and carton sticker). Writes take the template object. A template shows how
//    many documents use it: the server's count, tenant-wide (expDocTemplateStore). The
//    reads that open a template screen, and its preview's sample, still sync the masters
//    first, as before: the preview prints the exporter block they hold.
export const listAllTemplates = withDocuments((...a) => templateStore.listAllTemplates(...a));
export const getTemplate = withDocuments((...a) => templateStore.getTemplate(...a));
export const createTemplate = (...a) => templateStore.createTemplate(...a);
export const saveUploadedTemplates = (...a) => templateStore.saveUploadedTemplates(...a);
export const cloneTemplate = (...a) => templateStore.cloneTemplate(...a);
export const newTemplateVersion = (...a) => templateStore.newTemplateVersion(...a);
export const updateTemplate = (...a) => templateStore.updateTemplate(...a);
export const publishTemplate = (...a) => templateStore.publishTemplate(...a);
export const retireTemplate = (...a) => templateStore.retireTemplate(...a);
export const deleteTemplate = (...a) => templateStore.deleteTemplate(...a);
export const compareTemplates = (...a) => templateStore.compareTemplates(...a);
export const getTemplateSample = withDocuments(withShipments((...a) => templateStore.getTemplateSample(...a)));
export const listTemplateCandidates = (...a) => candidatesFor(...a);
export const findNewerTemplateRevision = (...a) => newerRevision(...a);
export {
  extractTemplate, templateAiErrorMessage, isAiNotConfigured, isNotATemplateDocument,
} from './exportTemplateAiApi';

// ── Reports ── REAL API /export-docs/reports/* (exportReportsApi)
//    The server computes each report from its own tables, under its permissions and branch rules,
//    and searches and pages it; each answers a page and its extras. `options.silent` for a caller
//    that degrades on its own (the order screen's packing card). The audit trail is the REAL API's
//    /export-docs/audit.
export const packingStatusReport = (params, options) => reportsApi.getApiPackingStatusReport(params, options);
export const shipmentRegisterReport = (params, options) => reportsApi.getApiDocumentsReport(params, options);
export const invoiceRegisterReport = (params, options) => reportsApi.getApiInvoiceRegister(params, options);
export const varianceReport = (params, options) => reportsApi.getApiVarianceReport(params, options);
/** One shipment's cartons; with none picked yet there is nothing to list, and nothing is asked. */
export const cartonMasterReport = async (params, options) => {
  const p = params || {};
  if (p.shipmentId == null || p.shipmentId === '') {
    return {
      content: [], totalElements: 0, page: p.page ?? 0, size: p.size ?? reportsApi.REPORT_PAGE_SIZE, shipmentNo: null,
    };
  }
  return reportsApi.getApiCartonMaster(p, options);
};
export const templateCoverageReport = (params, options) => reportsApi.getApiTemplateCoverage(params, options);
export const productivityReport = (params, options) => reportsApi.getApiProductivityReport(params, options);
export const searchAudit = (params = {}) => plApi.searchApiExportAudit(params);

// ── Dashboard (§11.1 "Receives back") ── REAL API GET /dashboard/export-docs
//    The tiles, shipment readiness and the documents waiting on someone, in the shape the
//    dashboard's cards read (expDocReadAdapter). `options.silent` for a card that degrades on its own.
export const getExpDocDashboard = async (options) => dashboardCard(await getApiExpDocDashboard(options));

// ── Document set (§18) ── REAL API GET /export-docs/shipments/{id}/documents
//    Every packing list, invoice and sticker run of the shipment, with its route (expDocReadAdapter).
export const getShipmentDocumentSet = async (shipmentId, options) =>
  documentSet(await shipmentApi.getApiShipmentDocuments(shipmentId, options));
