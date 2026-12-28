/**
 * Cutting room REST client. One function per backend endpoint, named to match
 * the cuttingService surface the screens already call, so cutting a feature over
 * from the mock is a one-line change in cuttingService.js.
 */
import axiosInstance from '../core/axiosInstance';
import { pageOfRows, withEndpointFallback } from '../core/endpointFallback';

const BASE = '/cutting';

/**
 * A register page for useServerList: `page` is 1-based there and 0-based on the API, which sorts newest first.
 * The registers page on the server, so none of them stops at a fixed number of rows.
 */
const pageOf = (path) => async ({ page, size, ...params }) => {
  const { data } = await axiosInstance.get(`${BASE}${path}`, { params: { ...params, page: page - 1, size } });
  return { content: data.content || [], totalElements: data.totalElements ?? 0 };
};

/**
 * Every row of a register, page by page: for a screen whose totals need them all (the re-cut rate), where a
 * fixed-size fetch would quietly stop counting.
 */
const listAll = async (path, params = {}) => {
  const rows = [];
  for (let page = 0; ; page += 1) {
    const { data } = await axiosInstance.get(`${BASE}${path}`, { params: { ...params, page, size: 500 } });
    const content = data.content || [];
    rows.push(...content);
    if (data.last !== false || !content.length) return rows;
  }
};

/** Rows a picker offers before anything is typed (the newest); typing asks the server for older ones. */
export const PICKER_SIZE = 50;

/* ── Lookups ─────────────────────────────────────────────────────────────── */

export const getCutPos = async () => {
  const { data } = await axiosInstance.get(`${BASE}/cut-pos`);
  return data;
};

/** Cut POs whose fabric has a relaxation report — the marker-planning gate. */
export const relaxedCutPos = async () => {
  const { data } = await axiosInstance.get(`${BASE}/cut-pos`, { params: { relaxed: true } });
  return data;
};

/** Rolls received on a Cut PO, each flagged with whether it has relaxed. */
export const getRolls = async (cutPoId) => {
  const { data } = await axiosInstance.get(`${BASE}/cut-pos/${cutPoId}/rolls`);
  return data;
};

/** Rolls inventory issued to this Cut PO that the floor has not received yet. */
export const getPendingRolls = async (cutPoId) => {
  const { data } = await axiosInstance.get(`${BASE}/cut-pos/${cutPoId}/pending-rolls`);
  return data;
};

/** The fabrics a receipt can name: the Cut PO's BOM fabric lines, each with its rolls awaiting receipt. */
export const getCutPoFabrics = async (cutPoId) => {
  const { data } = await axiosInstance.get(`${BASE}/cut-pos/${cutPoId}/fabrics`);
  return data;
};

/* ── FR-01 Fabric receipt ────────────────────────────────────────────────── */

export const pageReceipts = pageOf('/fabric-receipts');

export const listReceipts = async (params = {}) => {
  const { data } = await axiosInstance.get(`${BASE}/fabric-receipts`, { params: { size: 200, ...params } });
  return data.content;
};

export const createReceipt = async (payload) => {
  const { data } = await axiosInstance.post(`${BASE}/fabric-receipts`, payload);
  return data;
};

export const updateReceipt = async (id, payload) => {
  const { data } = await axiosInstance.put(`${BASE}/fabric-receipts/${id}`, payload);
  return data;
};

/* ── FR-02 Fabric relaxation ─────────────────────────────────────────────── */

export const pageRelaxations = pageOf('/fabric-relaxations');

export const listRelaxations = async (params = {}) => {
  const { data } = await axiosInstance.get(`${BASE}/fabric-relaxations`, { params: { size: 200, ...params } });
  return data.content;
};

/** Upsert: the drawer starts a cycle, then records the end time and shrinkage. */
export const saveRelaxation = async (payload) => {
  const { data } = payload.id
    ? await axiosInstance.put(`${BASE}/fabric-relaxations/${payload.id}`, payload)
    : await axiosInstance.post(`${BASE}/fabric-relaxations`, payload);
  return data;
};

/** Issues the shrinkage report, unlocking marker planning for the Cut PO. */
export const generateRelaxationReport = async (id) => {
  const { data } = await axiosInstance.post(`${BASE}/fabric-relaxations/${id}/report`);
  return data;
};

/* ── ENH-01 Marker plan ──────────────────────────────────────────────────── */

export const pageMarkerPlans = pageOf('/marker-plans');

export const listMarkerPlans = async (params = {}) => {
  const { data } = await axiosInstance.get(`${BASE}/marker-plans`, { params: { size: 200, ...params } });
  return data.content;
};

export const getMarkerPlan = async (id) => {
  const { data } = await axiosInstance.get(`${BASE}/marker-plans/${id}`);
  return data;
};

/**
 * Upsert — the planning screen saves the whole plan, markers and all. The save carries no
 * status: a new plan starts as a draft, and a plan moves by its own commands.
 */
export const saveMarkerPlan = async ({ status: _status, ...payload }) => {
  const { data } = payload.id
    ? await axiosInstance.put(`${BASE}/marker-plans/${payload.id}`, payload)
    : await axiosInstance.post(`${BASE}/marker-plans`, payload);
  return data;
};

export const deleteMarkerPlan = async (id) => {
  await axiosInstance.delete(`${BASE}/marker-plans/${id}`);
};

/** Markers planned for a Cut PO — the lay audit and cutting report dropdown. */
export const listMarkersForPo = async (cutPoId) => {
  const { data } = await axiosInstance.get(`${BASE}/cut-pos/${cutPoId}/markers`);
  return data;
};

/** The size-set (pilot) cut gate of a Cut PO: its status, and its version once a decision exists. */
export const getSizeSet = async (cutPoId) => {
  const { data } = await axiosInstance.get(`${BASE}/cut-pos/${cutPoId}/size-set`);
  return data;
};

const SIZE_SET_COMMAND = { APPROVED: 'approve', REJECTED: 'reject' };

/**
 * The size-set (pilot) cut gate that releases a Cut PO for bulk laying: approved or rejected by
 * its own command, sent the version of the gate as it stands now (none before the first
 * decision, when there is no gate row yet).
 */
export const setSizeSetStatus = async (cutPoId, status, remarks) => {
  const command = SIZE_SET_COMMAND[status];
  if (!command) throw new Error(`The size-set cut is approved or rejected, not set to ${status}`);
  const { version } = await getSizeSet(cutPoId);
  const { data } = await axiosInstance.post(`${BASE}/cut-pos/${cutPoId}/size-set/${command}`, { version, remarks });
  return data;
};

/* ── FR-03 Lay audit ─────────────────────────────────────────────────────── */

export const pageLayAudits = pageOf('/lay-audits');

export const listLayAudits = async (params = {}) => {
  const { data } = await axiosInstance.get(`${BASE}/lay-audits`, { params: { size: 200, ...params } });
  return data.content;
};

export const getLayAudit = async (id) => {
  const { data } = await axiosInstance.get(`${BASE}/lay-audits/${id}`);
  return data;
};

/** The save carries no status: a new lay starts as audited, and a lay moves by its own commands. */
export const saveLayAudit = async ({ status: _status, ...payload }) => {
  const { data } = payload.id
    ? await axiosInstance.put(`${BASE}/lay-audits/${payload.id}`, payload)
    : await axiosInstance.post(`${BASE}/lay-audits`, payload);
  return data;
};

/** Lay numbers run per marker, so the next one is asked for per marker. */
export const nextLayNo = async (markerId) => {
  const { data } = await axiosInstance.get(`${BASE}/lay-audits/next-lay-no`, { params: { markerId } });
  return data.layNo;
};

/* ── FR-04 TMB check ─────────────────────────────────────────────────────── */

export const pageTmbChecks = pageOf('/tmb-checks');

export const listTmbChecks = async (params = {}) => {
  const { data } = await axiosInstance.get(`${BASE}/tmb-checks`, { params: { size: 200, ...params } });
  return data.content;
};

export const getTmbCheck = async (id) => {
  const { data } = await axiosInstance.get(`${BASE}/tmb-checks/${id}`);
  return data;
};

export const saveTmbCheck = async (payload) => {
  const { data } = payload.id
    ? await axiosInstance.put(`${BASE}/tmb-checks/${payload.id}`, payload)
    : await axiosInstance.post(`${BASE}/tmb-checks`, payload);
  return data;
};

/* ── FR-05 Cutting report ────────────────────────────────────────────────── */

export const getCuttingReport = async (cutPoId) => {
  const { data } = await axiosInstance.get(`${BASE}/report/${cutPoId}`);
  return data;
};

/** Size quantities come from the marker's ratio — the client sends only plies. */
export const addReportLay = async (payload) => {
  const { data } = await axiosInstance.post(`${BASE}/report/lays`, payload);
  return data;
};

export const deleteReportLay = async (id) => {
  await axiosInstance.delete(`${BASE}/report/lays/${id}`);
};

/* ── FR-06/07 Bundling and issue to sewing ───────────────────────────────── */

export const listBundlings = async (params = {}) => {
  const { data } = await axiosInstance.get(`${BASE}/bundlings`, { params: { size: 200, ...params } });
  return data.content;
};

export const listBundles = async (cutPoId, unissued = false) => {
  const { data } = await axiosInstance.get(`${BASE}/bundles`, { params: { cuttingPoId: cutPoId, unissued } });
  return data;
};

/**
 * Pages of every bundle for one Bundling tab's useServerList (U271), in the full list's order (Cut PO, bundle no.).
 * `page` asks the server for one page. Against an API without /bundles/search it reads the full list once and pages
 * it here, as the tab did: it stops asking for the search, and a page change reuses the list. `forget()` makes the
 * next page read the list again, for a reload after bundles were generated, issued or deleted.
 */
export const bundlePager = () => {
  let searchMissing = false;
  let fullList = null;
  const fromFullList = async (page, size) => {
    if (!fullList) fullList = await listBundles();
    return pageOfRows(fullList, page, size);
  };
  const page = ({ page: p, size }) => (searchMissing ? fromFullList(p, size) : withEndpointFallback(
    async (config) => {
      const { data } = await axiosInstance.get(`${BASE}/bundles/search`, { params: { page: p - 1, size }, ...config });
      return { content: data.content || [], totalElements: data.totalElements ?? 0 };
    },
    () => { searchMissing = true; return fromFullList(p, size); },
    'search',
  ));
  return { page, forget: () => { fullList = null; } };
};

/** What a run would produce at this bundle size, before committing to it. */
export const previewBundling = async (cutPoId, bundleSize) => {
  const { data } = await axiosInstance.get(`${BASE}/bundlings/preview`, {
    params: { cuttingPoId: cutPoId, bundleSize },
  });
  return data;
};

export const generateBundles = async (payload) => {
  const { data } = await axiosInstance.post(`${BASE}/bundlings`, payload);
  return data;
};

export const pageBundleIssues = pageOf('/bundle-issues');

export const listBundleIssues = async (params = {}) => {
  const { data } = await axiosInstance.get(`${BASE}/bundle-issues`, { params: { size: 200, ...params } });
  return data.content;
};

export const issueBundles = async (payload) => {
  const { data } = await axiosInstance.post(`${BASE}/bundle-issues`, payload);
  return data;
};

/* ── FR-08/09/10 External process ────────────────────────────────────────── */

export const pagePanelIssues = pageOf('/panel-issues');

export const listPanelIssues = async (params = {}) => {
  const { data } = await axiosInstance.get(`${BASE}/panel-issues`, { params: { size: 200, ...params } });
  return data.content;
};

export const savePanelIssue = async (payload) => {
  const { data } = payload.id
    ? await axiosInstance.put(`${BASE}/panel-issues/${payload.id}`, payload)
    : await axiosInstance.post(`${BASE}/panel-issues`, payload);
  return data;
};

/** The approved Cut Panel POs an in-house Cut PO may send panels out against, with what each line has left to send. */
export const listIssuableCutPanelPos = async (cuttingPoId) => {
  const { data } = await axiosInstance.get(`${BASE}/panel-issues/job-work-pos`, { params: { cuttingPoId } });
  return data || [];
};

export const pageProcessReturns = pageOf('/process-returns');

export const listProcessReturns = async (params = {}) => {
  const { data } = await axiosInstance.get(`${BASE}/process-returns`, { params: { size: 200, ...params } });
  return data.content;
};

export const saveProcessReturn = async (payload) => {
  const { data } = await axiosInstance.post(`${BASE}/process-returns`, payload);
  return data;
};

export const pagePanelChecks = pageOf('/panel-checks');

export const getPanelCheck = async (id) => {
  const { data } = await axiosInstance.get(`${BASE}/panel-checks/${id}`);
  return data;
};

export const listPanelChecks = async (params = {}) => {
  const { data } = await axiosInstance.get(`${BASE}/panel-checks`, { params: { size: 200, ...params } });
  return data.content;
};

export const savePanelCheck = async (payload) => {
  const { data } = payload.id
    ? await axiosInstance.put(`${BASE}/panel-checks/${payload.id}`, payload)
    : await axiosInstance.post(`${BASE}/panel-checks`, payload);
  return data;
};

/* ── FR-11 Re-cut register ───────────────────────────────────────────────── */

/** The whole re-cut register: its re-cut rate is over every entry, so it is read to the end, page by page. */
export const listReCutEntries = (params = {}) => listAll('/recut-entries', params);

export const addReCutEntry = async (payload) => {
  const { data } = await axiosInstance.post(`${BASE}/recut-entries`, payload);
  return data;
};

/* ── ENH-03 Reconciliation ───────────────────────────────────────────────── */

export const getReconciliation = async (cutPoId) => {
  const { data } = await axiosInstance.get(`${BASE}/reconciliation/${cutPoId}`);
  return data;
};

export const saveEndBit = async (cutPoId, rollNo, patch) => {
  const { data } = await axiosInstance.put(`${BASE}/reconciliation/${cutPoId}/end-bits`, { rollNo, ...patch });
  return data;
};

/**
 * Returns unused rolls and reusable end-bits to inventory under one note; the
 * quantities are credited back to their fabric stock rows.
 */
export const returnToInventory = async (cutPoId, rollNos) => {
  const list = Array.isArray(rollNos) ? rollNos : [rollNos];
  await axiosInstance.post(`${BASE}/reconciliation/${cutPoId}/returns`, { rollNos: list });
  return getReconciliation(cutPoId);
};

/* ── ENH-04 Dashboard ────────────────────────────────────────────────────── */

export const getDashboard = async () => {
  const { data } = await axiosInstance.get(`${BASE}/dashboard`);
  return data;
};
