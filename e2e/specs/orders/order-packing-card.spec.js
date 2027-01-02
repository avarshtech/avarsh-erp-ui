/**
 * Orders — the order's packing card (Export Docs Phase 6, the switch)
 *
 * What this tests:
 *   - The order's view shows "Packing & export documents" from the server's packing-status report for the whole
 *     order (/export-docs/reports/packing-status, asked quietly): what its FINAL packing list packed and shipped,
 *     per size, and the state it puts the order in.
 *
 * Prerequisites:
 *   - The e2e seed's ORD/INV-E2E on SHP/E2E/0002 (V20261201162500), which the export-docs specs pack too: specs run
 *     one at a time. The API's e2e stack must have the Phase 6 report endpoints.
 *   - REST makes one Carton Packing entry (four cartons of PO-4501, five Navy each of S, M and L) and a FINAL packing
 *     list of it, and cleans up: the list is cancelled (it stays on record) and the entry purged.
 *
 *   E2E_BASE_URL=http://localhost:3001 E2E_PASSWORD=admin123 \
 *     npx playwright test e2e/specs/orders/order-packing-card.spec.js --project=orders
 */

import { test, expect } from '../../fixtures.js';
import {
  acknowledgeBlocking, packingListCommand, raisePackingList, retireShipmentInvoices,
} from '../../helpers/export-documents-api.js';
import { createEntry, orderIdOf, purgeMarked, range } from '../../helpers/packing-api.js';

const ORDER_NO = 'ORD/INV-E2E';
const SHIPMENT_NO = 'SHP/E2E/0002';

const ctx = {};

test.describe('Orders — the order’s packing card', () => {
  test.describe.configure({ timeout: 180000 });

  test.beforeAll(async ({ api }) => {
    ctx.orderId = await orderIdOf(api, ORDER_NO);
    const { data } = await api.get('/export-docs/shipments', { search: SHIPMENT_NO, page: 0, size: 5 });
    ctx.shipment = data.content.find((s) => s.shipmentNo === SHIPMENT_NO);
    // A run that stopped half-way leaves its invoices, lists and entries on the order
    await retireShipmentInvoices(api, [ctx.shipment.id]);
    await purgeMarked(api, ctx.orderId);

    const entry = await createEntry(api, {
      orderId: ctx.orderId,
      sizes: ['S', 'M', 'L', 'XL'],
      groups: [range({
        cartonFrom: 1, cartonTo: 4, buyerPoNo: 'PO-4501', destination: 'Hamburg', colorName: 'Navy', sizeQty: { S: 5, M: 5, L: 5 },
      })],
    });
    let pl = await raisePackingList(api, ctx.shipment.id, [entry.id]);
    pl = await acknowledgeBlocking(api, pl, (id, c, b) => packingListCommand(api, id, c, b), 'E2E: accepted for the order card check');
    pl = await packingListCommand(api, pl.id, 'finalise', { version: pl.version });
    expect(pl.status).toBe('FINAL');
  });

  test.afterAll(async ({ api }) => {
    if (ctx.orderId) await purgeMarked(api, ctx.orderId);
  });

  test('the order view shows what its final packing list packed and shipped, per size', async ({ authedPage: page, consoleGuard }) => {
    await page.goto('/orders/list');
    await page.getByPlaceholder('Search order no, buyer, style...').fill(ORDER_NO);
    const link = page.getByText(ORDER_NO, { exact: true });
    await expect(link).toBeVisible({ timeout: 15000 });
    await link.click();

    const card = page.locator('.ant-card').filter({ has: page.getByText('Packing & export documents', { exact: true }) });
    await expect(card).toBeVisible({ timeout: 30000 });
    // Four cartons of fifteen pieces, all on a FINAL list: packed and shipped alike, short of the order
    await expect(card).toContainText('Partially packed');
    await expect(card.getByText('Packed 60', { exact: true })).toBeVisible();
    await expect(card.getByText('Shipped 60', { exact: true })).toBeVisible();
    // Style, Colour, Size, Ordered, Shipped: twenty pieces of S shipped
    const small = card.locator('.ant-table-row').filter({ has: page.getByRole('cell', { name: 'S', exact: true }) });
    await expect(small).toHaveCount(1);
    await expect(small.getByRole('cell').nth(4)).toHaveText('20');
  });
});
