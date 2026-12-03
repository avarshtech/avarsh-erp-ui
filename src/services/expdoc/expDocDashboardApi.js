/**
 * The Export Docs dashboard card's REST client (/api/v1/dashboard/export-docs): the drafts, the shipments
 * at risk, shipment readiness and the documents waiting on someone, computed on the server (Export Docs
 * Phase 6). Groundwork for the switch: until then no screen imports it, and the card reads the browser's.
 *
 * - Date-times come back stamped as the web app shows them ("2026-12-02 10:05").
 * - `e.message` is the backend's text and `e.code` its error code, as the other export clients map them.
 * - `silent` keeps the global error toast off: a card that cannot load should not toast on the dashboard.
 */
import axiosInstance from '../core/axiosInstance';
import { stampTimes } from './expDocApiTimes';

const PATH = '/dashboard/export-docs';

/** Screens read `e.message` and branch on `e.code`; axiosInstance puts the backend's text on `errorMessage`. */
const call = (request) => request.then((res) => res.data).catch((e) => {
  e.message = e.errorMessage || e.message;
  if (e.response?.data?.error) e.code = e.response.data.error;
  throw e;
});

/** One block of the card (readiness or pending): its rows stamped, its total as it is. */
const block = (b) => ({ ...(b || {}), rows: (b?.rows || []).map(stampTimes) });

export const getApiExpDocDashboard = async ({ silent = false } = {}) => {
  const card = (await call(axiosInstance.get(PATH, { silent }))) || {};
  return { ...card, readiness: block(card.readiness), pending: block(card.pending) };
};
