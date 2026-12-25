/**
 * Material issue guards + return-to-supplier with automatic debit note (I7, I9).
 *
 * Prerequisite-heavy flows built from scratch through the API:
 *  - RETURNS: PO → over-the-counter fabric GRN → QC that FAILS → reject → the rejected
 *    rolls become PENDING_RETURN → return them → a debit note materialises.
 *  - ISSUE guards: fabric issue demands an APPROVED Cutting PO; quantities beyond a
 *    roll's availability are refused. (The happy-path partial-roll issue already lives
 *    in production-po/04-material-issue.)
 */

import { test, expect } from '@playwright/test';
import { createAuthenticatedClient } from '../../helpers/api-client.js';
import { orderOf } from '../../helpers/job-work-api.js';
import { day } from '../../helpers/production-flow-seed.js';
import {
  findOrCreateTestPO, fabricGrnPayload, submitGrn, fabricQcPayload, submitQc,
} from '../../helpers/grn-qc-data.js';

let api;
let director; // second Super Admin — QC forbids actioning your own submission

const ok = (res, what) => {
  if (res.status >= 300) throw new Error(`${what} → ${res.status} ${JSON.stringify(res.data)}`);
  return res.data;
};

test.describe.serial('Inventory — issues and returns', () => {
  test.beforeAll(async () => {
    api = await createAuthenticatedClient();
    director = await createAuthenticatedClient('e2e-director', 'Director@123').catch(() => null);
  });

  test.afterAll(async () => { await api?.dispose(); });

  test('I7 — fabric goes only to an approved Cutting PO, and never more than the roll holds', async () => {
    const order = await orderOf(api, 'ORD/0002');
    const { orderLines } = ok(await api.get(`/orders/${order.id}`), 'read order');
    const colour = orderLines[0].colorRows[0];
    let cpo = ok(await api.post('/cutting-po', {
      orderId: order.id, orderNo: order.orderNo, styleNo: order.styleNo, buyer: order.buyer, processingUnitType: 'UNIT',
      processingUnitId: 1, allowancePercent: 0, plannedCutDate: day(1), plannedDeliveryDate: day(5),
      items: [{ color: colour.colorName, size: Object.keys(colour.quantities)[0], orderQty: 1, plannedQty: 1, allowancePercent: 0, ratePerPiece: 10 }],
    }), 'create Cutting PO');

    const itemCode = 'FAB-SJ-001';
    const item = ok(await api.get('/items/autocomplete', { q: itemCode }), 'fabric item').find((i) => i.itemCode === itemCode);
    const readRolls = async () => ok(await api.get('/material-issues/issuable-rolls', { itemCode, orderRef: order.orderNo }), 'issuable rolls');
    const roll = (await readRolls())[0];
    expect(roll, 'the seed has free rolls of this fabric').toBeTruthy();
    const issue = (issuedQty) => api.post('/material-issues/fabric', {
      cuttingPoId: cpo.id, itemId: item.id, itemCode, receivedBy: 'E2E Guard', issueDate: day(0), rolls: [{ fabricStockId: roll.id, issuedQty }],
    });

    const early = await issue(1);
    expect(early.status).toBe(409);
    expect(early.data.message).toContain('APPROVED Cutting PO');

    cpo = ok(await api.post(`/cutting-po/${cpo.id}/submit`, { version: cpo.version }), 'approve Cutting PO');
    const tooMuch = await issue(Number(roll.weight) + 1);
    expect(tooMuch.status).toBe(409);
    expect(tooMuch.data.message).toContain('exceeds its available');
    expect((await readRolls()).find((r) => r.id === roll.id).weight, 'the roll is as it was').toBe(roll.weight);

    // The order's piece is free again for the specs after this one
    ok(await api.post(`/cutting-po/${cpo.id}/cancel`, { reason: 'e2e: issue guards checked', version: cpo.version }), 'cancel Cutting PO');
  });

  test('I9 — rejected QC rolls return to the supplier and raise a debit note', async () => {
    // 1. Receive fabric.
    const po = await findOrCreateTestPO(api, 'Fabric');
    const item = po.items.find((i) => i.pendingQty >= 5);
    expect(item).toBeTruthy();
    const grn = await submitGrn(api, fabricGrnPayload(po, [item], {
      [item.id]: [{ rollNumber: `R-RET-${Date.now()}`, receivingQty: 5, shadeLot: 'SL-RET' }],
    }));

    // 2. QC it with a hopeless width deviation so the overall result FAILS.
    const qcPayload = fabricQcPayload(grn, item.id, {
      rollOverrides: [{ actualWidth: 1, actualGsm: 1 }],
    });
    const qc = await submitQc(api, qcPayload);
    expect(qc.status).toBe('Pending_Approval');

    // 3. Reject the QC → rolls become PENDING_RETURN. The engine-independent QC guard
    // forbids actioning your own submission, so a second user rejects.
    test.skip(!director, 'e2e-director missing — approvals suite creates it');
    const reject = await director.post(`/qc/${qc.id}/reject`, {
      reason: 'E2E return flow: fabric failed inspection and goes back to the supplier.',
      version: qc.version,
    });
    expect(reject.status, JSON.stringify(reject.data).slice(0, 200)).toBeLessThan(300);

    // 4. The PO now shows pending returnable items.
    const pending = await api.get(`/inventory/returns-to-supplier/pos/${po.id}/pending-items?type=FABRIC`);
    expect(pending.status).toBeLessThan(300);
    const returnables = pending.data?.items || pending.data || [];
    expect(returnables.length, 'rejected rolls must be offered for return').toBeGreaterThan(0);
    const first = returnables[0];

    // 5. Return them.
    const ret = await api.post('/inventory/returns-to-supplier', {
      returnType: 'FABRIC',
      poId: po.id,
      returnDate: new Date().toISOString().split('T')[0],
      remarks: 'E2E fabric return',
      items: [{ qcRollId: first.qcRollId ?? first.id }],
    });
    expect(ret.status, JSON.stringify(ret.data).slice(0, 300)).toBeLessThan(300);
    const returnId = ret.data.id;

    // 6. The debit note is created automatically from the return.
    const dn = await api.get(`/inventory/debit-notes/by-return/${returnId}`);
    expect(dn.status).toBeLessThan(300);
    expect(dn.data, 'a debit note must exist for the return').toBeTruthy();
    const dnObj = Array.isArray(dn.data) ? dn.data[0] : dn.data;
    expect(dnObj?.id).toBeTruthy();
  });
});
