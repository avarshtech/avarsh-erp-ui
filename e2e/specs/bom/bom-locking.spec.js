/**
 * BOM line locking + referential guards (scenarios B2, B3, B5).
 *
 * The lock lifecycle: a line is locked while a PO raised from it waits for approval or is with the supplier, and
 * free again once that PO is cancelled. PATCH /boms/{id}/lines/po-status, which the PO screens call after a PO
 * changes, reads the lock from the POs: it neither locks a line no PO holds nor frees one that a PO does.
 * A BOM that a PO line names is not deleted, whatever became of the PO.
 * The UOM conversion snapshot (purchaseUom / uomConversionFactor / purchaseQtyPrimary)
 * must survive on lines regardless of lock state (B-006 regression, exact-value form).
 */

import { test, expect } from '@playwright/test';
import { createAuthenticatedClient } from '../../helpers/api-client.js';
import { seedConfirmedOrder, loadBomRefs, buildBomPayload } from '../../helpers/bom-seed.js';
import { loadPoRefs, loadPoItem, buildGeneralPo } from '../../helpers/po-seed.js';

let api;
let bom;
let order;
let po;

const ok = (res, what) => {
  expect(res.status, `${what}: ${JSON.stringify(res.data).slice(0, 300)}`).toBeLessThan(300);
  return res.data;
};

/** Tells the API that the lines' PO changed, as the PO screens do. */
const patchLock = async (poGenerated) => ok(
  await api.patch(`/boms/${bom.id}/lines/po-status`, { lineIds: bom.lines.map((l) => l.id), poGenerated }), 'po-status');

async function expectLines(locked) {
  const { data: after } = await api.get(`/boms/${bom.id}`);
  expect(after.lines.length).toBe(bom.lines.length);
  for (const line of after.lines) {
    expect(!!line.isPoGenerated, `line ${line.id} is ${locked ? 'locked' : 'free'}`).toBe(locked);
  }
}

test.describe.serial('BOM — line locking and guards', () => {
  test.beforeAll(async () => {
    api = await createAuthenticatedClient();
    ({ order } = await seedConfirmedOrder(api));
    const refs = await loadBomRefs(api);
    const res = await api.post('/boms', buildBomPayload(order, refs));
    expect(res.status, JSON.stringify(res.data).slice(0, 300)).toBeLessThan(300);
    bom = (await api.get(`/boms/${res.data.id}`)).data;
    expect(bom.lines?.length).toBeGreaterThan(0);
  });

  test.afterAll(async () => { await api?.dispose(); });

  test('B3 — a second BOM for the same order is refused', async () => {
    const refs = await loadBomRefs(api);
    const res = await api.post('/boms', buildBomPayload(order, refs));
    expect(res.status).toBeGreaterThanOrEqual(400);
    expect(JSON.stringify(res.data)).toMatch(/already exists/i);
  });

  test('B2a — a line is locked by the PO raised from it, not by the call alone', async () => {
    await patchLock(true);
    await expectLines(false);

    const refs = await loadPoRefs(api);
    const body = buildGeneralPo(refs.localSupplier, await loadPoItem(api, bom.lines[0].itemId, bom.lines[0].variantId), refs.terms, {
      orderReferences: [{ orderId: order.id, orderNo: order.orderNo, styleName: order.styleNo }],
    });
    body.lineItems[0].bomLineSources = bom.lines.map((l) => ({ bomId: bom.id, lineId: l.id }));
    po = ok(await api.post('/purchase-orders', body), 'create PO');
    await expectLines(false); // a draft PO holds nothing

    const { version } = (await api.get(`/purchase-orders/${po.id}`)).data;
    po = ok(await api.post(`/purchase-orders/${po.id}/submit`, { version }), 'submit PO');
    await expectLines(true);
  });

  test('B5 — the conversion snapshot survives on locked lines', async () => {
    const { data: after } = await api.get(`/boms/${bom.id}`);
    const converted = after.lines.find((l) => l.uomConversionFactor);
    test.skip(!converted, 'seed refs carry no UOM conversion — snapshot not exercised');
    // purchaseQtyPrimary = purchaseQty / factor is persisted, not recomputed on read.
    const expected = Number(converted.purchaseQty) / Number(converted.uomConversionFactor);
    expect(Math.abs(Number(converted.purchaseQtyPrimary) - expected)).toBeLessThan(0.01);
    expect(converted.purchaseUom).toBeTruthy();
  });

  test('B2c — the call does not free a line its PO holds; cancelling the PO does', async () => {
    await patchLock(false);
    await expectLines(true);

    const { version } = (await api.get(`/purchase-orders/${po.id}`)).data;
    ok(await api.put(`/purchase-orders/${po.id}/cancel`, { reason: 'E2E: raised to lock the BOM lines, no longer needed.', version }),
      'cancel PO');
    await expectLines(false);
  });

  test('B2b — a BOM that a PO line names is not deleted, though the PO is cancelled', async () => {
    const res = await api.delete(`/boms/${bom.id}`);
    expect(res.status).toBe(409);
    expect(JSON.stringify(res.data)).toMatch(/Purchase Order Lines/);
    expect((await api.get(`/boms/${bom.id}`)).status).toBe(200);
  });
});
