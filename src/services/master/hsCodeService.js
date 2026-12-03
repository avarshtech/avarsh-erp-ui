/**
 * The HS code master (/api/v1/hs-codes): the 8-digit ITC-HS codes a style and an export invoice line take (Export
 * Docs Phase 7). Pickers read the active codes; the Master Data list also shows retired ones. A code is fixed once
 * added: a wrong one is retired and the right one added. Groundwork for the switch: no screen imports it yet.
 *
 * - `e.message` is the backend's text and `e.code` its error code, as the other clients map them.
 * - `silent` keeps the global error toast off for a caller that degrades on its own (a picker's search).
 */
import axiosInstance from '../core/axiosInstance';

const ENDPOINT = '/hs-codes';

/** Screens read `e.message` and branch on `e.code`; axiosInstance puts the backend's text on `errorMessage`. */
const call = (request) => request.then((res) => res.data).catch((e) => {
  e.message = e.errorMessage || e.message;
  if (e.response?.data?.error) e.code = e.response.data.error;
  throw e;
});

const textOrNull = (v) => {
  const t = typeof v === 'string' ? v.trim() : v;
  return t === '' || t == null ? null : t;
};

/** The codes starting with, or whose description contains, `search`, by code; active ones unless `includeRetired`. */
export const searchHsCodes = ({ search, includeRetired = false } = {}, { silent = false } = {}) =>
  call(axiosInstance.get(ENDPOINT, {
    params: {
      ...(textOrNull(search) ? { search: search.trim() } : {}),
      ...(includeRetired ? { includeRetired: true } : {}),
    },
    silent,
  })).then((rows) => rows || []);

/** Adds an 8-digit code with its description; the answer is the saved code. */
export const createHsCode = ({ code, description } = {}) =>
  call(axiosInstance.post(ENDPOINT, { code: String(code ?? '').trim(), description: textOrNull(description) }));

/** Changes a code's description, or retires (`active: false`) or restores it, at the version it was read. */
export const updateHsCode = (id, { description, active, version } = {}) =>
  call(axiosInstance.put(`${ENDPOINT}/${id}`, { description: textOrNull(description), active, version }));
