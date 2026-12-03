/**
 * Export Docs reports REST client (/api/v1/export-docs/reports): the server computes the seven reports of
 * the Reports screen from its own tables, under its permissions and branch rules (Export Docs Phase 6).
 * Groundwork for the switch: until then no screen imports it, and the screen reads the browser's reports.
 *
 * - One function per report. A request carries the filters given and the page; each answers a page
 *   (`content`, `totalElements`, `page`, `size`) plus the report's extras (the invoice register's gaps,
 *   template coverage's overrides, the carton master's shipment and range), as the screen reads them.
 * - Date-times come back stamped as the web app shows them ("2026-12-02 10:05").
 * - `e.message` is the backend's text and `e.code` its error code, as the other export clients map them.
 * - `silent` keeps the global error toast off for a caller that degrades on its own (the order screen's
 *   packing card).
 */
import axiosInstance from '../core/axiosInstance';
import { stampLists } from './expDocApiTimes';

const BASE = '/export-docs/reports';

/** The screen's page size when a caller gives none. */
export const REPORT_PAGE_SIZE = 15;

/** Screens read `e.message` and branch on `e.code`; axiosInstance puts the backend's text on `errorMessage`. */
const call = (request) => request.then((res) => res.data).catch((e) => {
  e.message = e.errorMessage || e.message;
  if (e.response?.data?.error) e.code = e.response.data.error;
  throw e;
});

const given = (v) => v != null && v !== '';

/** The filters a report takes, those given only, and the page. */
const paramsOf = (p, filters) => ({
  ...Object.fromEntries(filters.filter((key) => given(p[key])).map((key) => [key, p[key]])),
  page: p.page ?? 0,
  size: p.size ?? REPORT_PAGE_SIZE,
});

const report = (path, filters) => async (p = {}, { silent = false } = {}) =>
  stampLists(await call(axiosInstance.get(`${BASE}/${path}`, { params: paramsOf(p, filters), silent })));

/** Ordered, packed and shipped per order, style, colour and size; `orderNo` covers the whole order. */
export const getApiPackingStatusReport = report('packing-status', ['search', 'orderNo']);

/** Every packing list, invoice and sticker run of the shipments in scope. */
export const getApiDocumentsReport = report('documents', ['search', 'docType', 'shipmentId']);

/** The numbered invoices, with the series' gaps per financial year (`gaps`, `seriesIsGapless`). */
export const getApiInvoiceRegister = report('invoice-register', ['search', 'fy']);

/** Each packing list's lines that are short or in excess of their orders. */
export const getApiVarianceReport = report('variance', ['search', 'outsideToleranceOnly']);

/** One shipment's cartons, one row each, with their sticker print counts. */
export const getApiCartonMaster = report('carton-master', ['shipmentId']);

/** Which buyers have a template of their own for each document type (`overrides` alongside). */
export const getApiTemplateCoverage = report('template-coverage', ['search', 'gapsOnly']);

/** Documents made, runs printed and finalisations per person. */
export const getApiProductivityReport = report('productivity', ['search']);
