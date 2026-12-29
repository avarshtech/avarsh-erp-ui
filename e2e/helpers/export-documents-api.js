// Export documents for the export-docs specs: their packing lists and invoices, made and cleared
// through the REST API, and the cleanup of what a spec made.
//
// Packing lists and invoices are the API's own records (/export-docs/packing-lists, /invoices). A
// packing list holds the Carton Packing entries it binds: an entry on a live list cannot be deleted.
// A final or released invoice holds its packing lists: they are neither revised nor cancelled under it,
// so the invoices go first. A shipment with any packing list or invoice (a cancelled one stays on
// record) cannot be deleted. The copies of either the web app once kept as documents are archived.

const PL = '/export-docs/packing-lists';
const INV = '/export-docs/invoices';
const REASON = 'E2E cleanup: the fixture is no longer needed';
const DEAD = ['CANCELLED', 'SUPERSEDED'];
const ISSUED = ['FINAL', 'EXPORTED'];
/** Of the HS code master's seed: T-shirts and shirts, knitted, of cotton. */
const HS_CODE = '61051000';

/** A request that must succeed, its body in the failure. */
const ok = (res, what) => {
  if (res.status >= 300) throw new Error(`${what} failed: ${res.status} ${JSON.stringify(res.data)}`);
  return res.data;
};

/**
 * A packing list raised as the New Packing List dialog raises it, from what the shipment could take: the
 * units of these entries (every free one when `entryIds` is null, as the dialog ticks them), on the standard
 * layout unless `templateId` names a template.
 */
export const raisePackingList = async (api, shipmentId, entryIds = null, { templateId = null } = {}) => {
  const { orders } = ok(await api.get(`${PL}/bindable`, { shipmentId }), 'bindable');
  const units = orders.flatMap((o) => o.pos.flatMap((p) => p.units))
    .filter((u) => (entryIds == null ? u.bindable : entryIds.includes(u.packingEntryId)))
    .map((u) => ({ packingEntryId: u.packingEntryId, poKey: u.poKey ?? null }));
  return ok(await api.post(PL, { shipmentId, templateId, units }), 'create packing list');
};

/** One packing list as the workspace reads it. */
export const getPackingList = async (api, plId) => ok(await api.get(`${PL}/${plId}`), 'read packing list');

/** A POST command on a packing list (`ack`, `finalise`, `release`, `cancel`, …), answered with the list. */
export const packingListCommand = async (api, plId, command, body) =>
  ok(await api.post(`${PL}/${plId}/${command}`, body), `packing list ${command}`);

/** An export invoice made from these packing lists, on the standard layout unless `templateId` names a template. */
export const createInvoice = async (api, plIds, { templateId = null } = {}) =>
  ok(await api.post(INV, { plIds, templateId }), 'create invoice');

/** One invoice as the form reads it. */
export const getInvoice = async (api, id) => ok(await api.get(`${INV}/${id}`), 'read invoice');

/** A POST command on an invoice (`rate-override`, `ack`, `finalise`, `release`, `cancel`, `revise`, …), answered with it. */
export const invoiceCommand = async (api, id, command, body) =>
  ok(await api.post(`${INV}/${id}/${command}`, body), `invoice ${command}`);

/** Acknowledges with a reason every warning that blocks a packing list or invoice, as far as reasons can. */
export const acknowledgeBlocking = async (api, doc, command, reason) => {
  let out = doc;
  for (let round = 0; round < 5 && out.panelFindings.blocking.length; round += 1) {
    const open = out.panelFindings.blocking.filter((f) => f.acknowledgeable);
    if (!open.length) break;
    for (const f of open) out = await command(out.id, 'ack', { version: out.version, code: f.code, targetKey: f.targetKey, reason });
  }
  return out;
};

/**
 * The shipment's documents, made of these packing entries and gone with it: a packing list and its invoice, each
 * finalised and released. A shipment closes by them: with the last one released, unless something holds it open.
 */
export const releaseDocuments = async (api, shipmentId, entryIds) => {
  const release = async (doc, command) => {
    let out = await acknowledgeBlocking(api, doc, (id, name, body) => command(api, id, name, body), 'E2E: accepted for this shipment');
    out = await command(api, out.id, 'finalise', { version: out.version });
    return command(api, out.id, 'release', { version: out.version });
  };
  const list = await release(await raisePackingList(api, shipmentId, entryIds), packingListCommand);
  let invoice = await createInvoice(api, [list.id]);
  // What a style without an HS code and a currency without a customs rate leave open, staff fill in by hand
  const bare = invoice.lines.filter((l) => !l.hsCode).map((l) => ({ lineId: l.id, hsCode: HS_CODE }));
  if (bare.length) invoice = await invoiceCommand(api, invoice.id, 'hs-codes', { version: invoice.version, lines: bare });
  if (!invoice.fxRate) {
    invoice = await invoiceCommand(api, invoice.id, 'fx-override', { version: invoice.version, fxRate: 85, reason: 'E2E: no customs rate for this currency' });
  }
  await release(invoice, invoiceCommand);
};

/**
 * Takes one invoice out of the way: a draft is deleted (a draft revision brings back the invoice it
 * revised), a final or released one cancelled (it stays on record). Whether it went.
 */
const retireInvoice = async (api, id) => {
  const res = await api.get(`${INV}/${id}`);
  if (res.status !== 200) return false;
  const inv = res.data;
  if (inv.status === 'DRAFT') return (await api.delete(`${INV}/${id}?version=${inv.version}`)).status === 204;
  if (ISSUED.includes(inv.status)) {
    return (await api.post(`${INV}/${id}/cancel`, { version: inv.version, reason: REASON })).status === 200;
  }
  return false;
};

// Deleting a draft revision brings back the revision it superseded, so each clean-up looks again
const ROUNDS = 4;

/** Retires every live invoice of these shipments, so their packing lists can move. Returns how many went. */
export const retireShipmentInvoices = async (api, shipmentIds) => {
  let gone = 0;
  for (const shipmentId of new Set(shipmentIds.map(Number))) {
    for (let round = 0; round < ROUNDS; round += 1) {
      const { status, data } = await api.get(INV, { shipmentId, size: 100 });
      if (status !== 200) break;
      const live = (data.content || []).filter((inv) => !DEAD.includes(inv.status));
      if (!live.length) break;
      for (const inv of live) if (await retireInvoice(api, inv.id)) gone += 1;
    }
  }
  return gone;
};

/**
 * Takes one packing list out of the way: a draft is deleted, a final or released one cancelled (it stays on
 * record), the invoices of its shipment first, as one of them may hold it. Whether it went.
 */
const retire = async (api, plId) => {
  const res = await api.get(`${PL}/${plId}`);
  if (res.status !== 200) return false;
  const pl = res.data;
  if (pl.status === 'DRAFT') return (await api.delete(`${PL}/${plId}?version=${pl.version}`)).status === 204;
  if (ISSUED.includes(pl.status)) {
    await retireShipmentInvoices(api, [pl.shipmentId]);
    const now = (await api.get(`${PL}/${plId}`)).data;
    return (await api.post(`${PL}/${plId}/cancel`, { version: now.version, reason: REASON })).status === 200;
  }
  return false;
};

/** Frees these Carton Packing entries from every live packing list holding them, so they can be deleted. */
export const releaseEntries = async (api, entryIds) => {
  const ids = [...new Set(entryIds.map(Number))];
  for (let round = 0; ids.length && round < ROUNDS; round += 1) {
    const { status, data } = await api.get(`${PL}/by-entries`, { ids: ids.join(',') });
    if (status !== 200) return;
    const plIds = [...new Set(Object.values(data || {}).flat().map((l) => l.plId))];
    if (!plIds.length) return;
    for (const plId of plIds) await retire(api, plId);
  }
};

/**
 * Clears these shipments' documents: every live invoice is retired, then every live packing list (a final
 * or released one is cancelled and stays on record, so its shipment is kept too). Returns how many went.
 */
export const deleteShipmentDocuments = async (api, shipmentIds) => {
  const ids = new Set(shipmentIds.map(Number));
  if (!ids.size) return 0;
  let gone = await retireShipmentInvoices(api, [...ids]);
  for (const shipmentId of ids) {
    for (let round = 0; round < ROUNDS; round += 1) {
      const { status, data } = await api.get(PL, { shipmentId, size: 100 });
      if (status !== 200) break;
      const live = (data.content || []).filter((pl) => !DEAD.includes(pl.status));
      if (!live.length) break;
      for (const pl of live) if (await retire(api, pl.id)) gone += 1;
    }
  }
  return gone;
};
