/**
 * Export Docs reports, dashboard and document set on the server (Export Docs Phase 6, the switch)
 *
 * What this tests (serially, on documents the spec makes through REST on Kinder Mode GmbH's ORD/INV-E2E and
 * SHP/E2E/0002):
 *   1. Packing status: per size, packed counts both live lists and shipped only the FINAL one.
 *   2. Invoice register: the spec's numbered invoice, its EUR value and customs rate; the series is gapless.
 *   3. Excess / shortage: each row shows its list's status; the draft's rows have no reason accepted.
 *   4. Carton master: the shipment's cartons, one row each ("1 of 14"), and the cartons the run printed.
 *   5. Template coverage: the buyer's own packing-list template covers it ("buyer-specific").
 *   6. Productivity: the spec's user, with the server's counts.
 *   7. The dashboard: the Export Docs tiles and both cards show the server's card.
 *   8. Template usage: the template's card and its page count the draft list made with it.
 *   9. Shipment documents: the lists, the invoice and the runs, each with its status; a run printed from the
 *      draft list is tagged "from draft".
 *  10. Without export-invoice view the invoice register is not offered (owner decision Q2).
 *
 * Prerequisites:
 *   - The API's e2e stack with the Phase 6 endpoints (/export-docs/reports/*, /dashboard/export-docs,
 *     /export-docs/shipments/{id}/documents, /export-docs/templates/usage).
 *   - The e2e seed: Kinder Mode GmbH's ORD/INV-E2E on SHP/E2E/0002, two buyer POs to Hamburg priced S, M and L
 *     (seed V20261201162500; XL is unpriced, so the spec packs no XL and its invoice finalises), which
 *     export-invoice, sticker-runs and shipments pack too: specs run one at a time. JOMO BV's JOMO-PL-AMG
 *     (seed V20260928162700), whose layout the spec's own template copies.
 *   - REST only sets up: two Carton Packing entries; a FINAL packing list of the first on the standard layout,
 *     with a sticker run and a finalised invoice; a DRAFT list of the second on the buyer's own template.
 *   - Re-runnable: at the end the invoice is cancelled, the lists taken off their entries (the FINAL one is
 *     cancelled, the draft deleted), the entries purged, the template retired and the restricted user switched
 *     off. The runs, the cancelled documents and the role stay on record.
 *
 *   E2E_BASE_URL=http://localhost:3001 E2E_PASSWORD=admin123 \
 *     npx playwright test e2e/specs/export-docs/export-docs-reports.spec.js --project=export-docs
 */

import { test, expect } from '../../fixtures.js';
import {
  acknowledgeBlocking, createInvoice, invoiceCommand, packingListCommand, raisePackingList, retireShipmentInvoices,
} from '../../helpers/export-documents-api.js';
import { createEntry, orderIdOf, purgeMarked, range } from '../../helpers/packing-api.js';
import { familyCard, openBuyer } from '../../helpers/export-templates.js';

const REPORTS = '/export-docs/reports';
const REPORT_API = '/export-docs/reports';
const TEMPLATES = '/export-docs/templates';
const ORDER_NO = 'ORD/INV-E2E';
const SHIPMENT_NO = 'SHP/E2E/0002';
const BUYER = 'Kinder Mode GmbH';
const STYLE = 'ST-INV-E2E';
const TAG = Date.now().toString(36).toUpperCase();
const TEMPLATE_CODE = `E2E-RPT-${TAG}`;
const TEMPLATE_NAME = `Kinder Mode reports check ${TAG}`;
const REASON = 'E2E: accepted for the reports check';
const DRAFT_REASON = 'E2E: the buyer QC labels cartons before the list is final';
const RESTRICTED = { username: `e2e-reports-${TAG.toLowerCase()}`, password: 'Reports@123' };

const ctx = {};

const ok = (res, what) => {
  expect(res.status, `${what}: ${JSON.stringify(res.data)}`).toBeLessThan(300);
  return res.data;
};

/** Cartons of one PO, five Navy of each priced size: no XL, which the order leaves unpriced. */
const cartons = (from, to, po) => range({
  cartonFrom: from, cartonTo: to, buyerPoNo: po, destination: 'Hamburg', colorName: 'Navy', sizeQty: { S: 5, M: 5, L: 5 },
});

/** The figures as the Reports screen prints them (en-IN). */
const int = (v) => Number(v).toLocaleString('en-IN');
const dec = (v, dp) => Number(v).toLocaleString('en-IN', { minimumFractionDigits: dp, maximumFractionDigits: dp });

/** Templates a run that stopped half-way left in force, which the buyer's template pickers would then offer. */
async function retireLeftoverTemplates(api) {
  const { data } = await api.get(TEMPLATES, { docType: 'PACKING_LIST' });
  for (const t of (Array.isArray(data) ? data : data.content || [])) {
    if (String(t.templateCode).startsWith('E2E-RPT-') && t.status === 'ACTIVE') await api.post(`${TEMPLATES}/${t.id}/retire`, {});
  }
}

/** The buyer's own packing-list template, published: JOMO-PL-AMG's layout under this run's code. */
async function buyerTemplate(api, buyerId) {
  const { data } = await api.get(TEMPLATES, { docType: 'PACKING_LIST' });
  const source = (Array.isArray(data) ? data : data.content || [])
    .find((t) => t.templateCode === 'JOMO-PL-AMG' && t.status === 'ACTIVE');
  expect(source, 'the seed\'s JOMO-PL-AMG template').toBeTruthy();
  const copy = ok(await api.post(`${TEMPLATES}/${source.id}/clone`, {
    templateCode: TEMPLATE_CODE, name: TEMPLATE_NAME, buyerId,
  }), 'copying JOMO-PL-AMG');
  return ok(await api.post(`${TEMPLATES}/${copy.id}/publish`, {}), 'publishing the template');
}

/** A sticker run of every carton of a list, on the standard layout; a draft's only with the override and a reason. */
const printRun = async (api, pl, overrideReason = null) => ok(await api.post('/export-docs/sticker-runs', {
  plId: pl.id,
  plVersion: pl.version,
  templateId: null,
  group: null,
  mode: 'ALL',
  from: null,
  to: null,
  paper: null,
  faceKeys: null,
  askValues: {},
  printBarcodes: null,
  overrideReason,
  reprintReason: null,
}), 'the sticker run');

/** The Reports screen, on one report, its first page landed. */
async function openReport(page, label) {
  await page.goto(REPORTS);
  await expect(page.getByRole('heading', { name: 'Export Documentation Reports', level: 1 })).toBeVisible({ timeout: 30000 });
  if (label !== 'Packing status') await page.locator('.ant-segmented').getByText(label, { exact: true }).click();
}

const search = (page, text) => page.getByPlaceholder('Search', { exact: true }).fill(text);
const rowsWith = (page, text) => page.locator('.ant-table-row').filter({ hasText: text });

test.describe('Export Docs reports on the server', () => {
  test.describe.configure({ mode: 'serial', timeout: 240000 });

  test.beforeAll(async ({ api }) => {
    ctx.orderId = await orderIdOf(api, ORDER_NO);
    const { data } = await api.get('/export-docs/shipments', { search: SHIPMENT_NO, page: 0, size: 5 });
    ctx.shipment = data.content.find((s) => s.shipmentNo === SHIPMENT_NO);
    // A run that stopped half-way leaves its invoice, lists, entries and template behind
    await retireShipmentInvoices(api, [ctx.shipment.id]);
    await purgeMarked(api, ctx.orderId);
    await retireLeftoverTemplates(api);
    ctx.template = await buyerTemplate(api, ctx.shipment.buyerId);

    const sizes = ['S', 'M', 'L', 'XL'];
    const finalEntry = await createEntry(api, { orderId: ctx.orderId, sizes, groups: [cartons(1, 10, 'PO-4501')] });
    const draftEntry = await createEntry(api, { orderId: ctx.orderId, sizes, groups: [cartons(11, 14, 'PO-4502')] });

    // The FINAL list on the standard layout: its stickers printed and its invoice finalised
    let pl = await raisePackingList(api, ctx.shipment.id, [finalEntry.id]);
    pl = await acknowledgeBlocking(api, pl, (id, c, b) => packingListCommand(api, id, c, b), REASON);
    ctx.pl = await packingListCommand(api, pl.id, 'finalise', { version: pl.version });
    expect(ctx.pl.status).toBe('FINAL');
    ctx.run = await printRun(api, ctx.pl);
    let inv = await createInvoice(api, [ctx.pl.id]);
    inv = await acknowledgeBlocking(api, inv, (id, c, b) => invoiceCommand(api, id, c, b), REASON);
    ctx.invoice = await invoiceCommand(api, inv.id, 'finalise', { version: inv.version });
    expect(ctx.invoice.invoiceNo).toMatch(/^EXP\//);

    // The DRAFT list on the buyer's own template
    ctx.draft = await raisePackingList(api, ctx.shipment.id, [draftEntry.id], { templateId: ctx.template.id });
    expect(ctx.draft.status).toBe('DRAFT');
  });

  test.afterAll(async ({ api }) => {
    // A final invoice holds its list, so the invoices go first; the lists come off the entries, which are purged
    if (ctx.shipment) await retireShipmentInvoices(api, [ctx.shipment.id]);
    if (ctx.orderId) await purgeMarked(api, ctx.orderId);
    if (ctx.template) await api.post(`${TEMPLATES}/${ctx.template.id}/retire`, {});
  });

  test('packing status: packed counts both live lists, shipped only the final one', async ({ authedPage: page, consoleGuard }) => {
    await openReport(page, 'Packing status');
    await search(page, ORDER_NO);
    for (const size of ['S', 'M', 'L']) {
      const row = rowsWith(page, STYLE).filter({ has: page.getByRole('cell', { name: size, exact: true }) });
      await expect(row).toHaveCount(1, { timeout: 30000 });
      await expect(row).toContainText(ORDER_NO);
      // Order, Style, Colour, Size, Ordered, Packed, Shipped: ten cartons of five final, four of five in draft
      await expect(row.getByRole('cell').nth(5)).toHaveText('70');
      await expect(row.getByRole('cell').nth(6)).toHaveText('50');
    }
  });

  test('invoice register: the numbered invoice with its value and customs rate, in a gapless series', async ({ authedPage: page, consoleGuard }) => {
    await openReport(page, 'Invoice register (FY)');
    await search(page, ctx.invoice.invoiceNo);
    const row = rowsWith(page, ctx.invoice.invoiceNo);
    await expect(row).toHaveCount(1, { timeout: 30000 });
    await expect(row).toContainText(BUYER);
    await expect(row).toContainText('EUR');
    await expect(row).toContainText(dec(ctx.invoice.totals.netTotal, 2));
    await expect(row).toContainText(dec(ctx.invoice.fxRate, 4));
    await expect(row).toContainText('FINAL');
    await expect(page.getByText('The issued series is gapless')).toBeVisible();
  });

  test('excess / shortage: each row shows its list\'s status, and the reason accepted where one applies', async ({ api, authedPage: page, consoleGuard }) => {
    const finalRows = ok(await api.get(`${REPORT_API}/variance`, { search: ctx.pl.plNo, page: 0, size: 15 }), 'the variance report');
    expect(finalRows.content.length, 'the final list\'s variances').toBeGreaterThan(0);

    await openReport(page, 'Excess / shortage');
    await search(page, ctx.pl.plNo);
    const first = rowsWith(page, ctx.pl.plNo).first();
    await expect(first).toBeVisible({ timeout: 30000 });
    await expect(first).toContainText('FINAL');
    await expect(first).toContainText(finalRows.content[0].reason || 'not acknowledged');

    await search(page, ctx.draft.plNo);
    const draftRow = rowsWith(page, ctx.draft.plNo).first();
    await expect(draftRow).toBeVisible({ timeout: 30000 });
    await expect(draftRow).toContainText('DRAFT');
    await expect(draftRow).toContainText('not acknowledged');
  });

  test('carton master: every carton of the shipment, one row each, with what the run printed', async ({ authedPage: page, consoleGuard }) => {
    await openReport(page, 'Carton master list');
    const picker = page.getByText('Shipment', { exact: true }).locator('xpath=..').locator('.ant-select');
    await picker.click();
    await picker.locator('input').fill(SHIPMENT_NO);
    await page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')
      .filter({ hasText: SHIPMENT_NO }).first().click();

    // Ten cartons on the final list and four on the draft: carton 1 of the final list is "1 of 14", printed once
    const firstCarton = rowsWith(page, ctx.pl.plNo).filter({ has: page.getByRole('cell', { name: '1 of 14', exact: true }) });
    await expect(firstCarton).toHaveCount(1, { timeout: 30000 });
    await expect(firstCarton).toContainText('1×');
    await expect(rowsWith(page, ctx.draft.plNo).first()).toContainText('not printed');
    await expect(page.getByText(`${SHIPMENT_NO} · cartons`)).toBeVisible();
  });

  test('template coverage: the buyer\'s own packing-list template covers it', async ({ authedPage: page, consoleGuard }) => {
    await openReport(page, 'Template coverage');
    await search(page, BUYER);
    const row = rowsWith(page, BUYER).filter({ hasText: 'Packing List' });
    await expect(row).toHaveCount(1, { timeout: 30000 });
    await expect(row).toContainText(TEMPLATE_CODE);
    await expect(row).toContainText('buyer-specific');
  });

  test('productivity: the spec\'s user, with the documents and runs the server counts', async ({ api, authedPage: page, consoleGuard }) => {
    const user = ctx.pl.createdBy;
    const data = ok(await api.get(`${REPORT_API}/productivity`, { search: user, page: 0, size: 15 }), 'the productivity report');
    const counted = data.content.find((r) => r.user === user);
    expect(counted, `${user}'s row`).toBeTruthy();
    expect(counted.packingLists).toBeGreaterThanOrEqual(2);
    expect(counted.invoices).toBeGreaterThanOrEqual(1);
    expect(counted.stickerRuns).toBeGreaterThanOrEqual(1);

    await openReport(page, 'Productivity');
    await search(page, user);
    const row = page.locator('.ant-table-row').filter({ has: page.getByRole('cell', { name: user, exact: true }) });
    await expect(row).toHaveCount(1, { timeout: 30000 });
    // User, Documents, Packing lists, Invoices, Sticker runs
    const cells = row.getByRole('cell');
    await expect(cells.nth(1)).toHaveText(int(counted.documents));
    await expect(cells.nth(2)).toHaveText(int(counted.packingLists));
    await expect(cells.nth(3)).toHaveText(int(counted.invoices));
    await expect(cells.nth(4)).toHaveText(int(counted.stickerRuns));
  });

  test('the dashboard\'s Export Docs tiles and cards show the server\'s card', async ({ api, authedPage: page, consoleGuard }) => {
    const card = ok(await api.get('/dashboard/export-docs'), 'the dashboard card');
    expect(card.draftDocuments, 'the draft list is waiting').toBeGreaterThanOrEqual(1);
    expect(card.pending.rows.length).toBeGreaterThan(0);
    expect(card.readiness.rows.length).toBeGreaterThan(0);

    await page.goto('/');
    const tile = (label) => page.getByText(label, { exact: true }).locator('xpath=..').getByRole('heading', { level: 4 });
    await expect(tile('Export Docs In Draft')).toHaveText(`${card.draftDocuments} docs`, { timeout: 30000 });
    await expect(tile('Shipments At Risk')).toHaveText(`${card.shipmentsAtRisk} shipments`);

    const cardTitled = (title) => page.locator('.ant-card').filter({ has: page.getByText(title, { exact: true }) });
    const readiness = cardTitled('Shipment Readiness');
    const pending = cardTitled('Export Documents Pending');
    // The server's rows, in its order: readiness soonest sailing first, pending oldest first
    await expect(readiness.locator('.ant-table-row').first()).toContainText(card.readiness.rows[0].shipmentNo);
    await expect(readiness.locator('.ant-table-row')).toHaveCount(card.readiness.rows.length);
    await expect(pending.locator('.ant-table-row').first()).toContainText(card.pending.rows[0].docNo);
    await expect(pending.locator('.ant-table-row')).toHaveCount(card.pending.rows.length);
  });

  test('template usage: the template\'s card and its page count the draft list made with it', async ({ authedPage: page, consoleGuard }) => {
    await page.goto(`${TEMPLATES}/list`);
    await openBuyer(page, BUYER);
    await expect(familyCard(page, TEMPLATE_CODE)).toContainText('1 document(s)', { timeout: 30000 });

    await page.goto(`${TEMPLATES}/edit/${ctx.template.id}`);
    await expect(page.getByText('1 document(s) made with this')).toBeVisible({ timeout: 30000 });
  });

  test('shipment documents: the lists, the invoice and the runs with their status; a run from the draft says so', async ({ api, authedPage: page, consoleGuard }) => {
    ctx.draftRun = await printRun(api, ctx.draft, DRAFT_REASON);

    await openReport(page, 'Shipment documents');
    const expectRow = async (docNo, ...texts) => {
      await search(page, docNo);
      const row = rowsWith(page, docNo);
      await expect(row.first()).toBeVisible({ timeout: 30000 });
      for (const text of texts) await expect(row.first()).toContainText(text);
    };
    await expectRow(ctx.pl.plNo, SHIPMENT_NO, BUYER, 'Packing List', 'FINAL');
    await expectRow(ctx.draft.plNo, 'Packing List', 'DRAFT', 'v1');
    await expectRow(ctx.invoice.invoiceNo, 'Export Invoice', 'FINAL');
    await expectRow(ctx.run.runNo, 'Carton Sticker', 'PRINTED', 'label(s)');
    await expectRow(ctx.draftRun.runNo, 'Carton Sticker', 'from draft');
    await expect(rowsWith(page, ctx.draftRun.runNo).first()).toContainText('PRINTED');
    // The run from the final list is not tagged
    await search(page, ctx.run.runNo);
    await expect(rowsWith(page, ctx.run.runNo).first()).not.toContainText('from draft');
  });
});

test.describe('the invoice register needs export-invoice view', () => {
  // A page of its own: the project's saved sign-in is superadmin's
  test.use({ storageState: { cookies: [], origins: [] } });

  const made = { userId: null };

  test.afterAll(async ({ api }) => {
    if (!made.userId) return;
    // A user who has signed in cannot be deleted: switched off instead
    const user = ok(await api.get(`/users/${made.userId}`), 'the user');
    ok(await api.put(`/users/${made.userId}`, {
      name: user.name, username: user.username, email: user.email, isActive: false, version: user.version,
    }), 'switching the user off');
  });

  test('a user with packing-list view only sees the other six reports', async ({ api, page, signInAs, consoleGuard }) => {
    const role = ok(await api.post('/roles', {
      name: `E2E reports without invoices ${TAG}`,
      description: 'Export Docs reports spec',
      status: 'Active',
      permissions: { 'export-packing-list': { access: true, operations: { view: true } } },
    }), 'the role');
    const user = ok(await api.post('/users', {
      name: 'Reports Without Invoices', username: RESTRICTED.username, password: RESTRICTED.password,
      email: `${RESTRICTED.username}@avarsh.com`, roleId: role.id, isActive: true,
    }), 'the user');
    made.userId = user.id;

    await signInAs(RESTRICTED);
    await openReport(page, 'Packing status');
    const tabs = page.locator('.ant-segmented-item');
    await expect(tabs).toHaveText([
      'Packing status', 'Shipment documents', 'Excess / shortage', 'Carton master list', 'Template coverage', 'Productivity',
    ]);
    await expect(page.locator('.ant-segmented').getByText('Invoice register (FY)', { exact: true })).toHaveCount(0);
  });
});
