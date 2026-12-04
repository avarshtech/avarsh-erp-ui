/**
 * Export shipments REST client (/api/v1/export-docs/shipments). Every record comes back
 * through the adapter. `silent` keeps the global error toast off for a caller that
 * degrades on its own: the template preview's read of the open shipments, a document's
 * printed header.
 */
import axiosInstance from '../core/axiosInstance';
import { fromApi, toApi, toSearchParams } from './shipmentAdapter';
import { stampTimes } from './expDocApiTimes';

const BASE = '/export-docs/shipments';

/** Screens read `e.message`; axiosInstance puts the backend's text on `errorMessage`. */
const call = (request) => request.then((res) => res.data).catch((e) => {
  e.message = e.errorMessage || e.message;
  throw e;
});

/** `timeout` for a caller that must not hang (the template preview): axios otherwise waits a minute. */
export const searchApiShipments = async (params = {}, { silent = false, timeout } = {}) => {
  const page = await call(axiosInstance.get(BASE, { params: toSearchParams(params), silent, ...(timeout ? { timeout } : {}) }));
  return { ...page, content: (page.content || []).map(fromApi) };
};

export const getApiShipment = async (id, { silent = false } = {}) =>
  fromApi(await call(axiosInstance.get(`${BASE}/${id}`, { silent })));

/**
 * The shipment's document set: its packing lists, invoices and sticker runs, their counts and whether the
 * set is ready to send (Export Docs Phase 6). Date-times stamped.
 */
export const getApiShipmentDocuments = async (id, { silent = false } = {}) => {
  const set = (await call(axiosInstance.get(`${BASE}/${id}/documents`, { silent }))) || {};
  const rows = (list) => (list || []).map(stampTimes);
  return { ...set, packingLists: rows(set.packingLists), invoices: rows(set.invoices), stickerRuns: rows(set.stickerRuns) };
};

export const createApiShipment = async (shipment) => fromApi(await call(axiosInstance.post(BASE, toApi(shipment))));

export const updateApiShipment = async (id, shipment) =>
  fromApi(await call(axiosInstance.put(`${BASE}/${id}`, toApi(shipment))));

export const deleteApiShipment = (id, version) =>
  call(axiosInstance.delete(`${BASE}/${id}`, { params: { version } }));

/** A closed shipment back to OPEN, for a correction its released documents do not make (POST …/{id}/reopen). */
export const reopenApiShipment = async (id) => fromApi(await call(axiosInstance.post(`${BASE}/${id}/reopen`)));

/**
 * The consignee's orders a shipment may carry: every status but cancelled, at the working branch. Each buyer PO
 * says what is packed and what other shipments take — `shipmentId`, the shipment being edited, not counting.
 */
export const listApiOrderOptions = (buyerId, search, size = 50, shipmentId = null) =>
  call(axiosInstance.get(`${BASE}/order-options`, {
    params: { buyerId, ...(search ? { search } : {}), size, ...(shipmentId ? { shipmentId } : {}) },
  }));
