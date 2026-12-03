/**
 * Customs export rates REST client (/api/v1/export-docs/customs-rates): the CBIC-notified rates an
 * export invoice converts with, kept from the Export Invoices screen under its key.
 */
import axiosInstance from '../core/axiosInstance';

const BASE = '/export-docs/customs-rates';

/** Screens read `e.message`; axiosInstance puts the backend's text on `errorMessage`. */
const call = (request) => request.then((res) => res.data).catch((e) => {
  e.message = e.errorMessage || e.message;
  throw e;
});

export const listCustomsRates = () => call(axiosInstance.get(BASE));

export const createCustomsRate = (rate) => call(axiosInstance.post(BASE, rate));

export const updateCustomsRate = (id, rate) => call(axiosInstance.put(`${BASE}/${id}`, rate));

export const deleteCustomsRate = (id) => call(axiosInstance.delete(`${BASE}/${id}`));
