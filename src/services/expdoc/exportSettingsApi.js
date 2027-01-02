/**
 * Export settings REST client (/api/v1/export-docs/settings): the exporter's statutory references Company
 * Profile has no columns for (AD code, LUT, REX, AEPC, star export house), and the invoice rules (rate
 * deviation %, revision numbering; Export Docs Phase 7). One record, kept from the Export Invoices screen under
 * its key; every export screen reads it for the exporter block it prints.
 */
import axiosInstance from '../core/axiosInstance';

const BASE = '/export-docs/settings';
const TTL_MS = 30 * 1000;

/** Screens read `e.message`; axiosInstance puts the backend's text on `errorMessage`. */
const call = (request) => request.then((res) => res.data).catch((e) => {
  e.message = e.errorMessage || e.message;
  throw e;
});

let cache = { at: 0, value: null, pending: null };

/** The settings as stored now, for the screen that edits them. */
export const getExportSettings = () => call(axiosInstance.get(BASE)).then((value) => {
  cache = { at: Date.now(), value, pending: null };
  return value;
});

/** Saves the references and the invoice rules with the version they were read at; the answer is the saved record. */
export const updateExportSettings = (settings) => call(axiosInstance.put(BASE, settings)).then((value) => {
  cache = { at: Date.now(), value, pending: null };
  return value;
});

/**
 * The settings for an exporter block, fresh within 30 s: every print screen asks, and they rarely change.
 * Never throws: null when they cannot be read, so the block prints the references blank rather than failing.
 */
export const readExportSettings = () => {
  if (cache.value && Date.now() - cache.at < TTL_MS) return Promise.resolve(cache.value);
  if (!cache.pending) {
    cache.pending = axiosInstance.get(BASE, { silent: true, timeout: 10000 })
      .then((res) => {
        cache = { at: Date.now(), value: res.data, pending: null };
        return res.data;
      })
      .catch(() => {
        cache.pending = null;
        return null;
      });
  }
  return cache.pending;
};
