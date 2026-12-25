/**
 * An export invoice on the server (Export Docs Phase 2), driven through the screens where the user acts; REST
 * only sets up (the Carton Packing entries, the packing list, the LUT cleared, an IGST-off template) and cleans up.
 *
 * Kinder Mode GmbH's ORD/INV-E2E on SHP/E2E/0002 (seed V20261201162500): EUR, two buyer POs to Hamburg priced
 * alike (S and M 8.75, L 9.10, XL unpriced), and the EUR customs rate 89.35 in force from 1 November 2026. No other
 * spec packs this order on this shipment.
 *  1. Made from the FINAL packing list in the create dialog, the form opens on DRAFT-…; its line takes the style's
 *     HS code, 61051000.
 *  2. The customs rate: EUR 89.35 tagged "customs rate"; dated before 1 November 2026 it has no rate; the date
 *     put back, the rate is back.
 *  3. The unpriced XL pieces show on the line, and Finalise is disabled with the V-12 sentence.
 *  4. A rate typed with a reason clears the block (V-11 stays quiet within 5%).
 *  5. The line's HS code is picked from the HS code master (Phase 7), searched by the start of a code: 61059000
 *     (seed V20261203161230), saved by Save.
 *  6. Finalised: EXP/<fy>/…; its line names PO-4501, PO-4502 on screen, and the preview prints the rate to 4
 *     decimals (the standard layout's grain has no PO column, so the print names no POs). It froze the template's
 *     declarations (IGST paid) and Company Profile's Authorised Signatory, which the preview prints.
 *  7. The packing list stays put under the final invoice: its revise is refused naming the invoice, by REST and
 *     in its workspace.
 *  8. Revised with a reason: DRAFT-…, no number yet.
 *  9. Under LUT: moved to an IGST-off template (another template: a reason), its finalise is refused for want of an
 *     LUT number; with the LUT set in Export settings, it finalises as EXP/…-R1. It froze the LUT declaration, with
 *     the LUT number and validity, in place of the IGST-paid line: the Declarations step and the preview show it.
 * The invoice rules are pinned for the run (5%, SUFFIX), since export-settings.spec.js changes them.
 * Re-runnable: the run's invoices are cancelled, then its packing list, and its entries purged; the LUT and the
 * invoice rules are put back and the run's template retired.
 *
 *   E2E_BASE_URL=http://localhost:3001 E2E_PASSWORD=admin123 \
 *     npx playwright test e2e/specs/export-docs/export-invoice.spec.js --project=export-docs
 */
import { test, expect } from '@playwright/test';
import { createAuthenticatedClient } from '../../helpers/api-client.js';
import { antSelectSearch, openedDropdown } from '../../helpers/antd-helpers.js';
import {
  acknowledgeBlocking, getInvoice, packingListCommand, raisePackingList, retireShipmentInvoices,
} from '../../helpers/export-documents-api.js';
import { createEntry, orderIdOf, purgeMarked, range } from '../../helpers/packing-api.js';
import {
  goTo, inputFor, fillDate, expectToast, button, confirmModal,
} from '../sample-requests/helpers.js';

const LIST = '/export-docs/invoices/list';
const INV = '/export-docs/invoices';
const PL = '/export-docs/packing-lists';
const SETTINGS = '/export-docs/settings';
const TEMPLATES = '/export-docs/templates';
const SHIPMENT_NO = 'SHP/E2E/0002';
const TAG = Date.now().toString(36).toUpperCase();
const LUT_CODE = `E2E-LUT-${TAG}`;
const LUT_NAME = `Kinder Mode LUT invoice ${TAG}`;
/** Within 5% of the order's 8.8667, to 4 decimals. */
const RATE = '8.9125';
const SIZES = ['S', 'M', 'L', 'XL'];
/** What a template snapshot says about the template itself rather than its layout. */
const IDENTITY = ['id', 'templateCode', 'name', 'version', 'docType', 'status', 'buyerId', 'buyerName', 'isSystem'];
/** The style's HS code (seed V20261201162500), and the other code the HS master holds (seed V20261203161230). */
const STYLE_HS = '61051000';
const PICKED_HS = '61059000';
/** The IGST-paid declaration's words, however a template spells them out (the server's InvoiceDeclarations). */
const IGST_PAID = /\bWITH\s+PAYMENT\s+OF\s+(IGST|INTEGRATED\s+TAX)\b/i;

/** Declarations' texts as the print lays them out: by their order. */
const textsByOrder = (declarations) => [...(declarations || [])]
  .sort((a, b) => (a.order || 0) - (b.order || 0))
  .map((d) => d.text);

let api;
let orderId;
let shipment;
let settingsBefore;
const ctx = {};

/** Ten cartons of one PO, five Navy of every size each: XL is the size the order leaves unpriced. */
const cartons = (from, to, po) => range({
  cartonFrom: from, cartonTo: to, buyerPoNo: po, destination: 'Hamburg', colorName: 'Navy', sizeQty: { S: 5, M: 5, L: 5, XL: 5 },
});

const header = (page) => page.locator('.page-header');
const step = (page, title) => page.locator('.ant-steps-item').filter({ hasText: title }).first();

/** Fills a reason dialog and confirms it. */
const giveReason = async (page, title, reason, okText) => {
  const dialog = page.getByRole('dialog', { name: title });
  await dialog.locator('textarea').fill(reason);
  await dialog.getByRole('button', { name: okText, exact: true }).click();
};

const openInvoice = async (page, id, title) => {
  await goTo(page, `${INV}/edit/${id}`);
  await expect(header(page)).toContainText(title, { timeout: 30000 });
};

/** The settings the API holds, sent back whole with `changes` over them. */
const putSettings = async (changes) => {
  const { data: now } = await api.get(SETTINGS);
  const res = await api.put(SETTINGS, {
    adCode: now.adCode,
    lutNumber: now.lutNumber,
    lutValidTo: now.lutValidTo,
    rexNumber: now.rexNumber,
    aepcRegnNo: now.aepcRegnNo,
    starExportHouse: now.starExportHouse,
    ...changes,
    version: now.version,
  });
  expect(res.status, JSON.stringify(res.data)).toBe(200);
};

test.beforeAll(async () => {
  api = await createAuthenticatedClient();
  orderId = await orderIdOf(api, 'ORD/INV-E2E');
  const { data } = await api.get('/export-docs/shipments', { search: SHIPMENT_NO, page: 0, size: 5 });
  shipment = data.content.find((s) => s.shipmentNo === SHIPMENT_NO);
  // A run that stopped half-way leaves its invoices, its list and its entries on the shipment
  await retireShipmentInvoices(api, [shipment.id]);
  await purgeMarked(api, orderId);
  // And its LUT template, which the create dialog would then offer beside the standard layout
  const { data: templates } = await api.get(TEMPLATES, { docType: 'INVOICE' });
  for (const t of (Array.isArray(templates) ? templates : templates.content || [])) {
    if (String(t.templateCode).startsWith('E2E-LUT-') && t.status === 'ACTIVE') await api.post(`${TEMPLATES}/${t.id}/retire`, {});
  }
  ({ data: settingsBefore } = await api.get(SETTINGS));
  // No LUT on file, and the invoice rules this walk expects: V-11 at 5%, a revision numbered -R1
  await putSettings({
    lutNumber: null, lutValidTo: null, rateDeviationPercent: 5, invoiceRevisionMode: 'SUFFIX',
  });
  // Who signs: Company Profile's Authorised Signatory, as the server's exporter block names it
  const { data: orgs } = await api.get('/organisation-info');
  const org = (Array.isArray(orgs) ? orgs : orgs.content || []).find((o) => o.isActive !== false);
  ctx.signatory = org?.authorisedSignatory?.trim() || 'Authorised Signatory';

  // The two POs packed, one entry each, and a FINAL packing list of both
  const entries = [
    await createEntry(api, { orderId, sizes: SIZES, groups: [cartons(1, 10, 'PO-4501')] }),
    await createEntry(api, { orderId, sizes: SIZES, groups: [cartons(11, 20, 'PO-4502')] }),
  ];
  let pl = await raisePackingList(api, shipment.id, entries.map((e) => e.id));
  pl = await acknowledgeBlocking(api, pl, (id, c, b) => packingListCommand(api, id, c, b), 'E2E: accepted for the invoice check');
  ctx.pl = await packingListCommand(api, pl.id, 'finalise', { version: pl.version });
  expect(ctx.pl.status).toBe('FINAL');
});

test.afterAll(async () => {
  if (!api) return;
  // A final invoice holds its list, so the invoices go first; a cancelled one stays on record
  if (shipment) await retireShipmentInvoices(api, [shipment.id]);
  if (orderId) await purgeMarked(api, orderId);
  if (ctx.template) await api.post(`${TEMPLATES}/${ctx.template.id}/retire`, {});
  if (settingsBefore) {
    await putSettings({
      lutNumber: settingsBefore.lutNumber,
      lutValidTo: settingsBefore.lutValidTo,
      rateDeviationPercent: settingsBefore.rateDeviationPercent,
      invoiceRevisionMode: settingsBefore.invoiceRevisionMode,
    });
  }
  await api.dispose();
});

test.describe.configure({ mode: 'serial', timeout: 240000 });

test.describe('Export invoice', () => {
  test('made from the final packing list in the create dialog, the form opens on its provisional number', async ({ page }) => {
    await goTo(page, LIST);
    await button(page, 'New Invoice').click();
    const dialog = page.getByRole('dialog', { name: 'New Export Invoice' });
    const row = dialog.locator('.ant-table-row').filter({ hasText: ctx.pl.plNo });
    await expect(row).toContainText('Available', { timeout: 20000 });
    await row.locator('.ant-checkbox-input').check();
    // The buyer keeps no invoice template: the standard layout is filled in
    await expect(dialog.getByRole('button', { name: 'Create invoice' })).toBeEnabled({ timeout: 20000 });
    await dialog.getByRole('button', { name: 'Create invoice' }).click();
    await expectToast(page, `Invoice drafted from ${ctx.pl.plNo}`);

    await expect(page).toHaveURL(/\/export-docs\/invoices\/edit\/\d+$/, { timeout: 30000 });
    ctx.id = Number(page.url().match(/edit\/(\d+)/)[1]);
    ctx.draft = await getInvoice(api, ctx.id);
    expect(ctx.draft.provisionalNo).toMatch(/^DRAFT-\d{4,}$/);
    expect(ctx.draft.invoiceNo).toBeNull();
    expect(ctx.draft.lines.map((l) => l.hsCode)).toEqual([STYLE_HS]);
    await expect(header(page)).toContainText(ctx.draft.provisionalNo, { timeout: 30000 });
  });

  test('the customs rate in force on the invoice date: none before 1 November 2026, back with the date', async ({ page }) => {
    await openInvoice(page, ctx.id, ctx.draft.provisionalNo);
    await step(page, 'Financials').click();
    await expect(page.getByText('89.3500').first()).toBeVisible();
    await expect(page.locator('.ant-tag').filter({ hasText: 'customs rate' })).toBeVisible();

    const dateOn = async (date) => {
      await step(page, 'Header').click();
      await page.locator('input[type="date"]').first().fill(date);
      await button(header(page), 'Save').click();
      await expectToast(page, 'Saved');
      await step(page, 'Financials').click();
    };
    await dateOn('2026-10-31');
    await expect(page.locator('.ant-tag').filter({ hasText: 'no rate' })).toBeVisible({ timeout: 20000 });
    await dateOn(ctx.draft.invoiceDate);
    await expect(page.locator('.ant-tag').filter({ hasText: 'customs rate' })).toBeVisible({ timeout: 20000 });
    await expect(page.getByText('89.3500').first()).toBeVisible();
    expect((await getInvoice(api, ctx.id)).fxRate).toBe(89.35);
  });

  test('the XL pieces the order leaves unpriced block Finalise, with the reason', async ({ page }) => {
    await openInvoice(page, ctx.id, ctx.draft.provisionalNo);
    await step(page, 'Lines').click();
    await expect(page.getByText('Some quantities were not priced by the order')).toBeVisible();
    await expect(page.getByText(/Line 1: 100 of 400 pcs/)).toBeVisible();
    await expect(page.getByText(/100 of 400 pcs have no price on the order/).first()).toBeVisible();
    await expect(button(header(page), 'Finalise')).toBeDisabled();
  });

  test('a rate typed with a reason clears the block; inside 5% of the order\'s, it raises no warning', async ({ page }) => {
    await openInvoice(page, ctx.id, ctx.draft.provisionalNo);
    await step(page, 'Lines').click();
    const rate = page.locator('.ant-table-row').first().locator('.ant-input-number input');
    await rate.fill(RATE);
    await rate.blur();
    await button(header(page), 'Save').click();
    await giveReason(page, 'Save the changed rates?', 'E2E: agreed with the buyer by mail', 'Save');
    await expectToast(page, 'Saved');

    const priced = await getInvoice(api, ctx.id);
    expect(priced.lines[0]).toMatchObject({ rate: 8.9125, rateOverridden: true, rateOverrideReason: 'E2E: agreed with the buyer by mail' });
    expect(priced.panelFindings.findings.map((f) => f.code)).not.toContain('V-11');
    expect(priced.canFinalise).toBe(true);
    await expect(page.getByText(/100 of 400 pcs have no price on the order/)).toHaveCount(0);
    await expect(button(header(page), 'Finalise')).toBeEnabled();
  });

  test('its HS code is picked from the HS code master, searched by the start of a code, and saved', async ({ page }) => {
    const { lines: [line] } = await getInvoice(api, ctx.id);
    await openInvoice(page, ctx.id, ctx.draft.provisionalNo);
    await step(page, 'Lines').click();
    const row = page.locator('.ant-table-row').first();
    await expect(row).toContainText(STYLE_HS);

    await antSelectSearch(page, page.locator(`#hsCode-${line.id}`), '6105');
    // The master's two 6105 codes, each with its description
    const options = page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option');
    await expect(options.filter({ hasText: PICKED_HS })).toContainText('of other textile materials', { timeout: 20000 });
    await expect(options.filter({ hasText: STYLE_HS })).toContainText('of cotton');
    await openedDropdown(page);
    await options.filter({ hasText: PICKED_HS }).click();
    await expect(row).toContainText(PICKED_HS);

    await button(header(page), 'Save').click();
    await expectToast(page, 'Saved');
    const saved = await getInvoice(api, ctx.id);
    expect(saved.lines.map((l) => l.hsCode)).toEqual([PICKED_HS]);
    expect(saved.canFinalise).toBe(true);
  });

  test('finalised, it takes its EXP number; its line names both POs, and the preview prints the rate to 4 decimals', async ({ page }) => {
    await openInvoice(page, ctx.id, ctx.draft.provisionalNo);
    await button(header(page), 'Finalise').click();
    await confirmModal(page, 'Finalise');
    await expectToast(page, 'Final — invoice number allocated');

    ctx.final = await getInvoice(api, ctx.id);
    expect(ctx.final.status).toBe('FINAL');
    expect(ctx.final.invoiceNo).toMatch(/^EXP\/\d{2}-\d{2}\/\d{4,}$/);
    await expect(header(page)).toContainText(ctx.final.invoiceNo, { timeout: 20000 });

    // Frozen with it: the code picked, the template's declarations (IGST paid), Company Profile's signatory
    const frozen = ctx.final.finalSnapshot.payload;
    expect(ctx.final.lines.map((l) => l.hsCode)).toEqual([PICKED_HS]);
    expect(textsByOrder(ctx.final.declarations)).toEqual(textsByOrder(ctx.final.template.declarations));
    expect(ctx.final.declarations.some((d) => IGST_PAID.test(d.text))).toBe(true);
    expect(frozen.declarations).toEqual(ctx.final.declarations);
    expect(frozen.exporter.signatory).toBe(ctx.signatory);

    // The one line carries both POs, and the Lines step names them
    await step(page, 'Lines').click();
    await expect(page.locator('.ant-table-row').filter({ hasText: 'PO-4501, PO-4502' }).first()).toBeVisible();

    // The standard layout's grain (style and size range) has no PO column, so its print names no POs
    expect(ctx.final.template.invoiceLineGrain.mode).toBe('PER_STYLE_SIZE_RANGE');
    await button(header(page), 'Preview').click();
    const sheet = page.frameLocator(`iframe[title="${ctx.final.invoiceNo} preview"]`);
    await expect(sheet.locator('body')).toContainText('8.9125', { timeout: 20000 });
    await expect(sheet.locator('body')).toContainText(ctx.final.invoiceNo);
    await expect(sheet.locator('body')).toContainText(ctx.signatory);
  });

  test('the packing list stays put under the final invoice: its revise is refused naming the invoice', async ({ page }) => {
    const refusal = `${ctx.pl.plNo} R0 is on invoice ${ctx.final.invoiceNo}. Revise or cancel the invoice first, then revise the packing list.`;
    const res = await api.post(`${PL}/${ctx.pl.id}/revise`, { version: ctx.pl.version, reason: 'E2E: the buyer asked for new marks' });
    expect(res.status).toBe(409);
    expect(res.data.message).toBe(refusal);

    await goTo(page, `${PL}/edit/${ctx.pl.id}`);
    await expect(header(page)).toContainText(ctx.pl.plNo, { timeout: 30000 });
    await button(header(page), 'Revise').click();
    await giveReason(page, 'Revise this packing list', 'E2E: the buyer asked for new marks', 'Create revision');
    await expectToast(page, refusal);
    await expect(page).toHaveURL(new RegExp(`/edit/${ctx.pl.id}$`));
  });

  test('revised with a reason, it is a draft of its own with no number yet', async ({ page }) => {
    await openInvoice(page, ctx.id, ctx.final.invoiceNo);
    await button(header(page), 'Revise').click();
    await giveReason(page, 'Revise this invoice?', 'E2E: the buyer asked for a new reference', 'Create revision');
    await expectToast(page, 'Revision created');
    await expect(page).not.toHaveURL(new RegExp(`/edit/${ctx.id}$`), { timeout: 20000 });

    ctx.r1Id = Number(page.url().match(/edit\/(\d+)/)[1]);
    ctx.r1 = await getInvoice(api, ctx.r1Id);
    expect(ctx.r1).toMatchObject({ status: 'DRAFT', revision: 1, invoiceNo: null, supersedesInvoiceId: ctx.id });
    await expect(header(page)).toContainText(ctx.r1.provisionalNo, { timeout: 20000 });
    await expect(header(page).locator('.ant-tag').filter({ hasText: 'R1' })).toBeVisible();
    expect((await getInvoice(api, ctx.id)).status).toBe('SUPERSEDED');
  });

  test('under LUT it needs the LUT number on file; with it set, the revision finalises as -R1', async ({ page }) => {
    // The standard layout with IGST off: an invoice under LUT. A template of the buyer, published
    const layout = Object.fromEntries(Object.entries(ctx.r1.templateSnapshot).filter(([key]) => !IDENTITY.includes(key)));
    const made = await api.post(TEMPLATES, {
      templateCode: LUT_CODE, name: LUT_NAME, docType: 'INVOICE', buyerId: shipment.buyerId,
      layout: { ...layout, igst: { ...(layout.igst || {}), enabled: false } },
    });
    expect(made.status, JSON.stringify(made.data)).toBe(201);
    ctx.template = made.data;
    const published = await api.post(`${TEMPLATES}/${ctx.template.id}/publish`, {});
    expect(published.status, JSON.stringify(published.data)).toBe(200);

    // Another template than its own: the change needs a reason
    await openInvoice(page, ctx.r1Id, ctx.r1.provisionalNo);
    await page.getByRole('button', { name: 'Change', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Change the template for this document' });
    await dialog.locator('.ant-select').click();
    await page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')
      .filter({ hasText: LUT_NAME }).first().click();
    await dialog.locator('textarea[name="changeTemplateReason"]').fill('E2E: this lot ships under LUT');
    await dialog.getByRole('button', { name: 'Change template' }).click();
    await expectToast(page, 'Template changed — lines rebuilt');

    const lutRefusal = 'This invoice is under LUT (IGST off) and no LUT number is on file. Add it in Export settings, then finalise.';
    const underLut = await getInvoice(api, ctx.r1Id);
    expect(underLut.igst).toBeNull();
    expect(underLut.finaliseBlockers).toContain(lutRefusal);
    await expect(button(header(page), 'Finalise')).toBeDisabled();
    const refused = await api.post(`${INV}/${ctx.r1Id}/finalise`, { version: underLut.version });
    expect(refused.status).toBe(409);
    expect(refused.data.message).toBe(lutRefusal);

    // The LUT entered in Export settings
    await goTo(page, LIST);
    await button(page, 'Export settings').click();
    const drawer = page.locator('.ant-drawer-open').filter({ hasText: 'Other References' }).last();
    await expect(drawer).toBeVisible();
    await inputFor(page, 'LUT number').fill(`AD33${TAG}`);
    await fillDate(page, 'LUT valid to', '31-Mar-2040');
    await button(drawer, 'Save settings').click();
    await expectToast(page, /Export settings saved/);

    await openInvoice(page, ctx.r1Id, ctx.r1.provisionalNo);
    await expect(button(header(page), 'Finalise')).toBeEnabled({ timeout: 20000 });
    await button(header(page), 'Finalise').click();
    await confirmModal(page, 'Finalise');
    await expectToast(page, 'Final — invoice number allocated');
    const r1Final = await getInvoice(api, ctx.r1Id);
    expect(r1Final.invoiceNo).toBe(`${ctx.final.invoiceNo}-R1`);
    expect(r1Final.finalSnapshot.payload.exporter.lutNumber).toBe(`AD33${TAG}`);
    await expect(header(page)).toContainText(`${ctx.final.invoiceNo}-R1`, { timeout: 20000 });

    // Under LUT: the LUT declaration, with the LUT on file, in place of the IGST-paid line, the others as they
    // were; frozen with the signatory
    const lutLine = r1Final.declarations.find((d) => d.code === 'LUT');
    expect(lutLine.text).toContain('LETTER OF UNDERTAKING');
    expect(lutLine.text).toContain(`(LUT No. AD33${TAG}, valid till 31-03-2040)`);
    expect(r1Final.declarations.filter((d) => IGST_PAID.test(d.text))).toEqual([]);
    expect(textsByOrder(r1Final.declarations)).toEqual([lutLine.text, ...textsByOrder(ctx.final.declarations).slice(1)]);
    expect(r1Final.finalSnapshot.payload.declarations).toEqual(r1Final.declarations);
    expect(r1Final.finalSnapshot.payload.exporter.signatory).toBe(ctx.signatory);

    await step(page, 'Declarations').click();
    await expect(page.getByText(lutLine.text, { exact: true })).toBeVisible();
    await expect(page.getByText(IGST_PAID)).toHaveCount(0);

    await button(header(page), 'Preview').click();
    const sheet = page.frameLocator(`iframe[title="${r1Final.invoiceNo} preview"]`);
    await expect(sheet.locator('body')).toContainText(lutLine.text, { timeout: 20000 });
    await expect(sheet.locator('body')).not.toContainText(IGST_PAID);
    await expect(sheet.locator('body')).toContainText(ctx.signatory);
  });
});
