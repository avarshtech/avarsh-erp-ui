/**
 * Carton sticker runs REST client (/api/v1/export-docs/sticker-runs): the server checks, numbers and
 * records the runs, and hands the web app the cartons and the context it renders them in (Export Docs
 * Phase 3). Groundwork for the switch: until then no screen imports it, and the runs stay the web
 * app's documents.
 *
 * - One function per endpoint. A request carries the API's fields only. Making a run carries the
 *   version of the packing list the screen read; the server decides whether the run is a reprint, and
 *   takes the answers' labels from the layout and the exporter from the company profile.
 * - A run comes back as the web app's readers hold one (`fromApi`): its time stamped as the web app
 *   stamped its own ("2026-12-02 10:05"), its printed ranges also as `prints` with when and by whom,
 *   its scope as `scope`, and its layout's revision as `templateVersion`.
 * - `e.message` is the backend's text and `e.code` its error code, as the other export clients map them.
 * - `silent` keeps the global error toast off for a caller that shows the refusal, or degrades, itself.
 */
import axiosInstance from '../core/axiosInstance';

const BASE = '/export-docs/sticker-runs';

/** The most cartons one page of `/cartons` holds: the server's cap. */
export const CARTON_PAGE_MAX = 1000;

/** Screens read `e.message` and branch on `e.code`; axiosInstance puts the backend's text on `errorMessage`. */
const call = (request) => request.then((res) => res.data).catch((e) => {
  e.message = e.errorMessage || e.message;
  if (e.response?.data?.error) e.code = e.response.data.error;
  throw e;
});

/** Request options: `silent` for a caller that handles a refusal itself, `timeout` for one that must not hang. */
const quiet = ({ silent = false, timeout } = {}) => ({ silent, ...(timeout ? { timeout } : {}) });

/** "2026-12-02T10:05:12.345" -> "2026-12-02 10:05"; anything else as it is. */
const stamp = (v) => {
  const m = typeof v === 'string' ? /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(v) : null;
  return m ? `${m[1]} ${m[2]}` : v;
};

const textOrNull = (v) => (typeof v === 'string' ? v.trim() || null : v ?? null);

/**
 * A run as the web app's readers hold one: the server's fields, its time stamped, and the names the
 * readers already use. `prints` are its printed ranges with when and by whom (the carton lookup's),
 * `scope` is `{ mode, from, to, group }`, and `templateVersion` the layout's revision.
 */
export const fromApi = (run) => {
  if (!run || typeof run !== 'object') return run;
  const generatedAt = stamp(run.generatedAt);
  return {
    ...run,
    generatedAt,
    prints: (run.ranges || []).map((r) => ({
      from: r.from, to: r.to, reprint: r.reprint, at: generatedAt, by: run.generatedBy ?? null,
    })),
    scope: {
      mode: run.scopeMode, from: run.scopeFrom ?? null, to: run.scopeTo ?? null, group: run.numberGroup ?? null,
    },
    templateVersion: run.templateRevision ?? null,
  };
};

const given = (v) => v != null && v !== '';

/** The scope as the API reads it: ALL, or a RANGE From–To; the numbering group under a restart rule. */
const scopeParams = (scope = {}) => {
  const range = scope?.mode === 'RANGE';
  return {
    mode: scope?.mode || 'ALL',
    ...(range && given(scope.from) ? { from: scope.from } : {}),
    ...(range && given(scope.to) ? { to: scope.to } : {}),
    ...(given(scope?.group) ? { group: scope.group } : {}),
  };
};

// ── Reads ─────────────────────────────────────────────────────────────────────

/**
 * Runs, newest first: those of a list's number (a list's id stands for every revision of it) and
 * numbering group, of a shipment, or printed with a template. Only the filters given are sent.
 */
export const searchApiStickerRuns = async (p = {}, options) => {
  const page = await call(axiosInstance.get(`${BASE}/search`, {
    params: {
      ...(p.plId != null ? { plId: p.plId } : {}),
      ...(p.plNo ? { plNo: p.plNo } : {}),
      ...(given(p.group) ? { group: p.group } : {}),
      ...(p.shipmentId != null ? { shipmentId: p.shipmentId } : {}),
      ...(p.templateId != null ? { templateId: p.templateId } : {}),
      ...(p.branchId != null ? { branchId: p.branchId } : {}),
      page: p.page ?? 0,
      size: p.size ?? 20,
    },
    ...quiet(options),
  }));
  return { ...page, content: (page.content || []).map(fromApi) };
};

/** How many runs printed with each template, by template id (`{ 31: 4 }`); the standard layout's are not counted. */
export const getApiStickerTemplateUsage = (options) =>
  call(axiosInstance.get(`${BASE}/template-usage`, quiet(options)));

/** One run as recorded, with the layout it printed with (`templateSnapshot`). */
export const getApiStickerRun = async (id) => fromApi(await call(axiosInstance.get(`${BASE}/${id}`)));

/**
 * Whether a packing list's stickers can be printed as asked, and why not: the list's status and
 * version, the groups, the layout, the cartons, faces and labels, a first batch for a job too large
 * for the browser, the blocked cartons, the cartons without an EAN, numbers on two rows, the cartons
 * changed since printed, what was printed before, the rights the run needs and why it cannot print.
 *
 * `templateId` absent is the standard layout. `faceKeys` absent is every face, an empty list none.
 * `printBarcodes` absent leaves the switch to the list: on unless a carton in scope lacks an EAN.
 */
export const getApiStickerPreflight = (plId, {
  scope, templateId, faceKeys, printBarcodes,
} = {}, options) => call(axiosInstance.get(`${BASE}/preflight`, {
  params: {
    plId,
    ...scopeParams(scope),
    ...(templateId != null ? { templateId } : {}),
    // No face at all is an empty value, which the server reads as none (and refuses to print)
    ...(Array.isArray(faceKeys) ? { faceKeys: faceKeys.length ? faceKeys : '' } : {}),
    ...(printBarcodes != null ? { printBarcodes } : {}),
  },
  // The faces as the server binds a list: faceKeys=MAIN&faceKeys=SIDE
  paramsSerializer: { indexes: null },
  ...quiet(options),
}));

/**
 * A page of the cartons a run prints, as the layouts read them (each with its order's season), and
 * the context their labels are rendered in: `context.pl`, `shipment`, `buyer`, `exporter`, and
 * `styles` by style number. At most CARTON_PAGE_MAX a page.
 */
export const getApiStickerCartons = (plId, { scope, page = 0, size = 8 } = {}, options) =>
  call(axiosInstance.get(`${BASE}/cartons`, {
    params: {
      plId, ...scopeParams(scope), page, size,
    },
    ...quiet(options),
  }));

/**
 * Every carton a run prints, in carton order, and the context of the first page: what the print
 * renders. The first page says how many there are; the rest are read together.
 */
export const getAllApiStickerCartons = async (plId, { scope } = {}, options) => {
  const first = await getApiStickerCartons(plId, { scope, page: 0, size: CARTON_PAGE_MAX }, options);
  const pages = Math.ceil((first.total || 0) / CARTON_PAGE_MAX);
  const rest = await Promise.all(Array.from({ length: Math.max(0, pages - 1) }, (_, i) => getApiStickerCartons(
    plId, { scope, page: i + 1, size: CARTON_PAGE_MAX }, options,
  )));
  return {
    cartons: [first, ...rest].flatMap((p) => p.cartons || []),
    total: first.total,
    context: first.context,
  };
};

// ── Making a run ──────────────────────────────────────────────────────────────

/**
 * A run made and recorded: the packing list at the version the screen read (`plVersion`), the layout
 * (`templateId` absent: the standard one), the scope, the paper (absent: the layout's), the faces
 * (absent: every face), the barcode switch (absent: the list's default), the answers by question key,
 * and the reasons a draft (override) and a reprint each need. The answer is the run, with its layout.
 */
export const createApiStickerRun = async (p, options) => fromApi(await call(axiosInstance.post(BASE, {
  plId: p.plId,
  plVersion: p.plVersion,
  templateId: p.templateId ?? null,
  group: given(p.scope?.group) ? p.scope.group : null,
  mode: p.scope?.mode || 'ALL',
  from: p.scope?.mode === 'RANGE' && given(p.scope.from) ? p.scope.from : null,
  to: p.scope?.mode === 'RANGE' && given(p.scope.to) ? p.scope.to : null,
  paper: textOrNull(p.paper),
  faceKeys: p.faceKeys ?? null,
  askValues: p.askValues ?? {},
  printBarcodes: p.printBarcodes ?? null,
  overrideReason: textOrNull(p.overrideReason),
  reprintReason: textOrNull(p.reprintReason),
}, quiet(options))));
