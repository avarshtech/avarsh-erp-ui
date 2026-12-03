/**
 * What the template preview reads synchronously, in one `db` object (`loadDb()`): its sample cartons, seed data that
 * is never saved, and the API's open shipments, mirrored in memory (expDocShipmentMirror) and never written back.
 *
 * Nothing else is kept here:
 * - The packing lists, invoices, sticker runs and Carton Packing entries are read on the server, by every report, card
 *   and count that shows them (Export Docs Phase 6).
 * - The export masters this store once loaded and seeded as the SETTINGS document (HS codes, buyer commercial terms,
 *   the exporter's extras, tenant config) are retired (Export Docs Phase 7). The signatory comes from Company Profile,
 *   HS codes from their master (/api/v1/hs-codes), and the invoice rules from the export settings.
 * - The copies the web app once saved as documents are archived on the server, and are neither read nor written here.
 *
 * Nothing is kept in this browser. The notifications it once kept (localStorage) are the server's since Export Docs
 * Phase 5; their key is removed when this module loads.
 */
import { buildSampleEntries } from './expDocMockData';
import { mirroredShipments } from './expDocShipmentMirror';

/** Where this browser kept its own Export Docs notifications until the server sent them (Phase 5). */
const OLD_NOTIFICATIONS_KEY = 'avarsh.expdoc.notifications.v1';

const clone = (v) => JSON.parse(JSON.stringify(v));

let sampleEntries = null;

/** A fresh copy of everything, so a module can change it freely: nothing of it is written back. */
export const loadDb = () => {
  if (!sampleEntries) sampleEntries = buildSampleEntries();
  return {
    sampleEntries: clone(sampleEntries),
    shipments: mirroredShipments(),
  };
};

try {
  globalThis.localStorage?.removeItem(OLD_NOTIFICATIONS_KEY);
} catch { /* storage unavailable: nothing was kept there either */ }
