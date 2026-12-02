/**
 * Carton sticker runs on the server (Export Docs Phase 3, the switch) — the sticker workspace and console
 *
 * What this tests (serially, on one packing list numbered per buyer PO):
 *   1. A FINAL list prints its first PO's cartons: the server numbers and records the run, and the print
 *      window, opened in the click, shows the labels as the run recorded them ("1 OF 10": the PO's own N).
 *   2. Printed again, the same cartons are a reprint: a reason is asked for, and the history says so.
 *   3. The second PO's cartons, numbered from 1 too, are a first print: no reason is asked (design H1).
 *   4. Revised: the superseded list is refused, naming the revision to print from (defect a); the draft
 *      revision shows the number's print history, and prints only with the override and a reason.
 *   5. The shipment's document set lists the runs, a deleted draft's too (defect j).
 *   6. The console's history shows each run's revision (defect k).
 *
 * Prerequisites:
 *   - The e2e seed: Kinder Mode GmbH's ORD/INV-E2E on SHP/E2E/0002, two buyer POs to Hamburg (seed
 *     V20261201162500), which export-invoice.spec.js packs too; specs run one at a time.
 *   - REST only sets up (two Carton Packing entries, the list, its numbering, its finalise and revise) and
 *     cleans up: the run's lists are taken off its entries, which are purged. The runs stay: print history.
 *
 *   E2E_BASE_URL=http://localhost:3001 E2E_PASSWORD=admin123 \
 *     npx playwright test e2e/specs/export-docs/sticker-runs.spec.js --project=export-docs
 */

import { test, expect } from '../../fixtures.js';
import {
  acknowledgeBlocking, packingListCommand, raisePackingList, retireShipmentInvoices,
} from '../../helpers/export-documents-api.js';
import { createEntry, orderIdOf, purgeMarked, range } from '../../helpers/packing-api.js';

const SHIPMENT_NO = 'SHP/E2E/0002';
const STICKERS = '/export-docs/stickers';
const RUN_NO = /STK\/\d{2}-\d{2}\/\d{4,}/;
const REPRINT = 'E2E: the first labels were torn in the container';
const DRAFT = 'E2E: the buyer QC labels cartons before the revision is final';

/** Ten cartons of one PO, weighed and measured, as the standard carton marking requires. */
const cartons = (from, to, po) => range({
  cartonFrom: from, cartonTo: to, buyerPoNo: po, destination: 'Hamburg', colorName: 'Navy', sizeQty: { S: 5, M: 5, L: 5, XL: 5 },
});

const ctx = {};

/** The list's header saved as it is, numbered per buyer PO: each PO's cartons from 1. */
const numberPerPo = async (api, pl) => {
  const res = await api.put(`/export-docs/packing-lists/${pl.id}`, {
    version: pl.version,
    plDate: pl.plDate,
    descriptionOfGoods: pl.descriptionOfGoods,
    marksAndNos: pl.marksAndNos,
    containerNo: pl.containerNo,
    sealNo: pl.sealNo,
    remarks: pl.remarks,
    numbering: 'PER_PO',
    firstCartonNo: 1,
    tolerancePercent: pl.ownTolerancePercent ?? null,
  });
  expect(res.status, JSON.stringify(res.data)).toBe(200);
  return res.data;
};

const generateButton = (page) => page.getByRole('button', { name: /Generate & print/ });
const history = (page) => page.locator('.ant-card').filter({ has: page.getByText('Printed runs', { exact: true }) });
const alreadyPrinted = (page) => page.locator('.ant-col').filter({ hasText: 'Already printed' }).last();

/** The workspace of a list, its first check landed. */
async function openStickers(page, plId) {
  await page.goto(`${STICKERS}/${plId}`);
  await expect(page.getByRole('heading', { name: /^Stickers — PKL\// })).toBeVisible({ timeout: 30000 });
}

/**
 * Presses OK on the dialog `title` (with `reason` typed when it asks for one) and answers the print window
 * it opens: the labels it shows, as the run recorded them. Returns the run's number, from the toast.
 */
async function printFrom(page, {
  title, okText, reason, labels, watermark,
}) {
  const dialog = page.getByRole('dialog', { name: title });
  await expect(dialog).toBeVisible();
  if (reason) await dialog.locator('textarea').fill(reason);
  const opened = page.waitForEvent('popup');
  await dialog.getByRole('button', { name: okText, exact: true }).click();
  const printWindow = await opened;
  for (const text of labels) await expect(printWindow.locator('body')).toContainText(text, { timeout: 30000 });
  // A watermark is the page's CSS, not its text
  if (watermark) expect(await printWindow.content()).toContain(`content: '${watermark}'`);
  await printWindow.close();
  const toast = page.locator('.ant-message-notice').filter({ hasText: RUN_NO }).last();
  await expect(toast).toBeVisible({ timeout: 30000 });
  return (await toast.textContent()).match(RUN_NO)[0];
}

test.describe.configure({ mode: 'serial', timeout: 240000 });

test.describe('Carton sticker runs on the server', () => {
  test.beforeAll(async ({ api }) => {
    ctx.orderId = await orderIdOf(api, 'ORD/INV-E2E');
    const { data } = await api.get('/export-docs/shipments', { search: SHIPMENT_NO, page: 0, size: 5 });
    ctx.shipment = data.content.find((s) => s.shipmentNo === SHIPMENT_NO);
    // A run that stopped half-way leaves its invoices, lists and entries on the shipment
    await retireShipmentInvoices(api, [ctx.shipment.id]);
    await purgeMarked(api, ctx.orderId);

    const sizes = ['S', 'M', 'L', 'XL'];
    const entries = [
      await createEntry(api, { orderId: ctx.orderId, sizes, groups: [cartons(1, 10, 'PO-4501')] }),
      await createEntry(api, { orderId: ctx.orderId, sizes, groups: [cartons(11, 20, 'PO-4502')] }),
    ];
    let pl = await raisePackingList(api, ctx.shipment.id, entries.map((e) => e.id));
    pl = await numberPerPo(api, pl);
    pl = await acknowledgeBlocking(api, pl, (id, c, b) => packingListCommand(api, id, c, b), 'E2E: accepted for the sticker check');
    ctx.pl = await packingListCommand(api, pl.id, 'finalise', { version: pl.version });
    expect(ctx.pl.status).toBe('FINAL');
    expect(ctx.pl.numbering).toBe('PER_PO');
  });

  test.afterAll(async ({ api }) => {
    // The lists holding the entries are taken off them (a draft revision deleted brings its list back, which
    // is then cancelled), and the entries purged; the runs stay as print history
    if (ctx.orderId) await purgeMarked(api, ctx.orderId);
  });

  test('a FINAL list prints its first PO: the server records the run, and the print window shows its labels', async ({ authedPage: page, consoleGuard }) => {
    await openStickers(page, ctx.pl.id);
    await expect(page.locator('#sticker-group').locator('xpath=ancestor::div[contains(@class,"ant-select")][1]'))
      .toContainText('PO PO-4501 · 10 ctn');
    await expect(alreadyPrinted(page)).toContainText('—');
    await expect(generateButton(page)).toBeEnabled({ timeout: 30000 });

    await generateButton(page).click();
    ctx.first = await printFrom(page, {
      title: 'Generate carton stickers?', okText: 'Generate & print', labels: ['MAIN MARK', 'SIDE MARK', '1 OF 10', 'PO-4501'],
    });
    await expect(page.locator('.ant-message-notice').filter({ hasText: ctx.first }))
      .toContainText('20 label(s) for cartons 1–10');

    await expect(history(page)).toContainText(ctx.first, { timeout: 30000 });
    await expect(history(page).locator('tr').filter({ hasText: ctx.first })).toContainText('Original');
    await expect(alreadyPrinted(page)).toContainText('1–10');
  });

  test('printed again, the same cartons are a reprint: a reason is asked for, and the history says so', async ({ authedPage: page, consoleGuard }) => {
    await openStickers(page, ctx.pl.id);
    await expect(alreadyPrinted(page)).toContainText('1–10', { timeout: 30000 });
    await expect(generateButton(page)).toBeEnabled({ timeout: 30000 });

    await generateButton(page).click();
    await expect(page.getByRole('dialog', { name: 'Reprint these cartons?' })).toContainText('Printed before: 1–10');
    ctx.reprint = await printFrom(page, {
      title: 'Reprint these cartons?', okText: 'Reprint', reason: REPRINT, labels: ['1 OF 10'],
    });

    const row = history(page).locator('tr').filter({ hasText: ctx.reprint });
    await expect(row).toContainText('Reprint', { timeout: 30000 });
    await expect(row).toContainText(REPRINT);
  });

  test('the second PO\'s cartons, numbered from 1 too, are a first print: no reason is asked', async ({ authedPage: page, consoleGuard }) => {
    await openStickers(page, ctx.pl.id);
    await page.locator('#sticker-group').click();
    await page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden)').last()
      .getByTitle('PO PO-4502 · 10 ctn', { exact: true }).click();
    await expect(alreadyPrinted(page)).toContainText('—', { timeout: 30000 });
    await expect(generateButton(page)).toBeEnabled({ timeout: 30000 });

    await generateButton(page).click();
    ctx.second = await printFrom(page, {
      title: 'Generate carton stickers?', okText: 'Generate & print', labels: ['1 OF 10', 'PO-4502'],
    });
    await expect(history(page).locator('tr').filter({ hasText: ctx.second })).toContainText('Original', { timeout: 30000 });
  });

  test('revised: the superseded list is refused, and the draft revision prints the number\'s history with the override', async ({ api, authedPage: page, consoleGuard }) => {
    const revision = await packingListCommand(api, ctx.pl.id, 'revise', {
      version: ctx.pl.version, reason: 'E2E: the buyer asked for new marks',
    });
    ctx.revision = revision;
    expect(revision.revision).toBe(1);

    // R0 is superseded: refused, naming R1
    await openStickers(page, ctx.pl.id);
    await expect(generateButton(page)).toBeDisabled({ timeout: 30000 });
    await generateButton(page).locator('xpath=..').hover();
    await expect(page.locator('.ant-tooltip').filter({ hasText: 'is superseded by R1: print from R1.' })).toBeVisible();

    // R1 carries the number's history, and as a draft prints only with the override, one reason for both
    await openStickers(page, revision.id);
    await expect(page.getByText('Draft packing list')).toBeVisible();
    await expect(alreadyPrinted(page)).toContainText('1–10', { timeout: 30000 });
    await expect(history(page)).toContainText(ctx.first);
    await expect(generateButton(page)).toBeEnabled({ timeout: 30000 });
    await generateButton(page).click();
    ctx.fromDraft = await printFrom(page, {
      title: 'Print from a draft packing list?', okText: 'Print draft labels', reason: DRAFT, labels: ['1 OF 10'], watermark: 'DRAFT',
    });
    const row = history(page).locator('tr').filter({ hasText: ctx.fromDraft });
    await expect(row).toContainText('From draft', { timeout: 30000 });
    await expect(row).toContainText('Reprint');
  });

  test('the shipment\'s document set lists its runs, those of a printed draft deleted since too', async ({ api, authedPage: page, consoleGuard }) => {
    // The printed draft revision deleted: R0 comes back, and R1's run stays, without its list (defect j)
    const r1 = (await api.get(`/export-docs/packing-lists/${ctx.revision.id}`)).data;
    const gone = await api.delete(`/export-docs/packing-lists/${r1.id}?version=${r1.version}`);
    expect(gone.status, JSON.stringify(gone.data)).toBe(204);

    await page.goto('/export-docs/shipments/list');
    await page.getByPlaceholder('Search shipment no, consignee, order, vessel or container').fill(SHIPMENT_NO);
    const row = page.locator('.ant-table-row').filter({ hasText: SHIPMENT_NO });
    await expect(row).toBeVisible({ timeout: 30000 });
    await row.getByRole('button', { name: /printer/ }).click();
    const set = page.getByRole('dialog', { name: `Document set — ${SHIPMENT_NO}` });
    await expect(set).toBeVisible();
    for (const runNo of [ctx.first, ctx.reprint, ctx.second, ctx.fromDraft]) {
      await expect(set).toContainText(runNo, { timeout: 30000 });
    }
  });

  test('the console\'s history shows each run\'s revision', async ({ authedPage: page, consoleGuard }) => {
    await page.goto(STICKERS);
    await page.locator('.ant-segmented').getByText('History', { exact: true }).click();
    await expect(page.getByRole('columnheader', { name: 'PL revision' })).toBeVisible({ timeout: 30000 });
    const rowOf = (runNo) => page.locator('.ant-table-row').filter({ hasText: runNo });
    await expect(rowOf(ctx.fromDraft)).toBeVisible({ timeout: 30000 });
    await expect(rowOf(ctx.fromDraft).locator('td').nth(5)).toHaveText('1');
    await expect(rowOf(ctx.first).locator('td').nth(5)).toHaveText('0');
  });
});
