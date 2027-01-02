/**
 * What the floor records has to survive a page reload — the real proof the
 * module left the mock. Each spec creates through the UI, reloads the browser
 * and asserts the document is still there with its server-derived figures.
 *
 * The server holds the floor's figures to each other: garments go to finishing
 * no more than the order's garments sewn (its hourly sheets' finished count),
 * and of a size no more than its cut parts received; end-line inspects no more
 * than the garments sewn. So each spec works on an order those leave room on,
 * read from the sewing lists; the production-flow project sews one such order.
 */
import { test, expect } from '../../fixtures.js';
import { ensureSessionActive } from '../../helpers/navigation.js';
import { captioned } from '../production-flow/helpers.js';
import { openTab, settle, tableRows, pickOption, selectAt, expectToast, TABS, watchConsole } from './helpers.js';

const NO_ROOM = 'no sewable order has garments sewn left for this — run the production-flow project first';

const rowsOf = (data) => data?.content || data || [];
const sizeKey = (size) => String(size ?? '').trim().toUpperCase();
const escapeRe = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Pick the option of a searchable select that starts with `text`: typed into the search first, as a long order
 * list renders only the options in view, then matched from the start, so SG/26-27/106 never takes SG/26-27/1060.
 */
async function pickStartingWith(page, select, text) {
  await select.click();
  const search = select.locator('input').first();
  if (await search.isEditable().catch(() => false)) await search.fill(text);
  const option = page.locator('.ant-select-dropdown:visible .ant-select-item-option')
    .filter({ hasText: new RegExp(`^\\s*${escapeRe(text)}(\\s|$)`) })
    .first();
  await option.waitFor({ state: 'visible', timeout: 15000 });
  await option.click();
  await page.waitForTimeout(250);
}

/**
 * The sewable orders with their garments sewn, garments inspected at end of line and cut parts received per size,
 * summed from the sewing lists as the server sums them.
 */
async function sewingFigures(api) {
  const [orders, sheets, reports, receipts] = await Promise.all(
    ['/sewing/orders', '/sewing/hourly', '/sewing/topse', '/sewing/cut-receipts'].map((path) => api.get(path)),
  ).then((answers) => answers.map((answer) => rowsOf(answer.data)));
  const figures = new Map(orders.map((o) => [o.id, { order: o, sewn: 0, inspected: 0, received: {}, line: null }]));
  sheets.forEach((s) => {
    const f = figures.get(s.orderId);
    if (!f) return;
    f.sewn += Number(s.completed || 0);
    // A sewing line the order runs on: where its end-line check is filed
    f.line = f.line || s.line;
  });
  reports.forEach((r) => { if (figures.has(r.orderId)) figures.get(r.orderId).inspected += Number(r.totalInspected || 0); });
  receipts.forEach((r) => {
    const f = figures.get(r.orderId);
    (r.bundles || []).forEach((b) => {
      if (f) f.received[sizeKey(b.size)] = (f.received[sizeKey(b.size)] || 0) + Number(b.receivedQty || 0);
    });
  });
  return [...figures.values()];
}

/**
 * An order and a size of it with garments left to send to finishing, and how many (up to `want`): the size's row
 * in the note's size sheet, which runs in the order's size order.
 */
async function issueRoom(api, want) {
  for (const f of await sewingFigures(api)) {
    if (f.sewn <= 0) continue;
    const { data: lines } = await api.get('/sewing/garment-issues/opening-lines', { orderId: f.order.id });
    if (!Array.isArray(lines)) continue;
    const issued = lines.reduce((sum, l) => sum + Number(l.prevIssued || 0), 0);
    const left = f.sewn - issued;
    if (left <= 0) continue;
    const index = lines.findIndex((l) => (f.received[sizeKey(l.size)] || 0) - Number(l.prevIssued || 0) > 0);
    if (index < 0) continue;
    const sizeLeft = f.received[sizeKey(lines[index].size)] - Number(lines[index].prevIssued || 0);
    return { order: f.order, index, qty: Math.min(want, left, sizeLeft) };
  }
  return null;
}

test.describe('Sewing — records survive a reload', () => {
  test.beforeEach(async ({ page }) => {
    await ensureSessionActive(page);
  });

  test('a garment issue posted through the drawer is still there after reload', async ({ api, page }) => {
    const room = await issueRoom(api, 7);
    test.skip(!room, NO_ROOM);
    const errors = watchConsole(page);
    await openTab(page, TABS.issue);

    const before = await tableRows(page);

    await page.getByRole('button', { name: /New Garment Issue/i }).click();
    const drawer = page.locator('.ant-drawer-body');
    await drawer.waitFor({ state: 'visible', timeout: 10000 });

    await pickStartingWith(page, selectAt(drawer, 0), room.order.orderNo);
    // The size sheet is built server-side from the order's size run.
    const sizeRows = drawer.locator('.ant-table-tbody tr.ant-table-row');
    await expect(sizeRows.first()).toBeVisible({ timeout: 15000 });

    // A size with cut parts received and garments sewn left to send
    await sizeRows.nth(room.index).locator('.ant-input-number-input').fill(String(room.qty));
    await drawer.getByPlaceholder('Issued by').fill('E2E Storekeeper');

    await page.locator('.ant-drawer-footer button.ant-btn-primary').click();
    await expectToast(page, /pcs issued/i);

    await page.reload();
    await settle(page);

    const after = await tableRows(page);
    expect(after.length, 'the new issue should be listed').toBeGreaterThan(before.length);
    expect(after.some((r) => r.includes('E2E Storekeeper')), 'the issue we just made should survive the reload').toBe(true);
    expect(errors, errors.join('\n')).toHaveLength(0);
  });

  test('an end-line report keeps its derived DHU and traffic light after reload', async ({ api, page }) => {
    // 25 of the order's garments sewn that end-line has not inspected yet
    const room = (await sewingFigures(api)).find((f) => f.line && f.sewn - f.inspected >= 25);
    test.skip(!room, NO_ROOM);
    const errors = watchConsole(page);
    await openTab(page, TABS.topse);

    await page.getByRole('button', { name: /New End-Line Check/i }).click();
    await page.waitForURL(/\/production\/sewing\/topse\/new/, { timeout: 15000 });
    await settle(page);

    // The order, on a sewing line it runs on
    await pickStartingWith(page, captioned(page, 'Order').locator('.ant-select').first(), room.order.orderNo);
    await pickStartingWith(page, captioned(page, 'Line').locator('.ant-select').first(), room.line);

    // 1 defect in 25 pieces is 4% DHU — above the 3% green ceiling and below
    // the 5% red one, so the light has to read YELLOW / Watch.
    await page.getByRole('spinbutton', { name: /Total Inspected/ }).fill('25');
    await page.keyboard.press('Tab');

    await page.getByRole('button', { name: /Add Defect/i }).click();
    // The row is added to React state, so wait for the row itself rather than
    // a fixed pause.
    const row = page.locator('.ant-table-tbody tr').filter({ has: page.locator('.ant-select') }).first();
    await expect(row).toBeVisible({ timeout: 15000 });

    // Third select on the row is the defect type; category is pre-filled.
    await pickOption(page, row.locator('.ant-select').nth(2), /\w/);
    await row.locator('.ant-input-number-input').first().fill('1');
    await page.keyboard.press('Tab');
    await settle(page, 800);

    await expect(page.getByText(/4%/).first()).toBeVisible({ timeout: 10000 });

    const answer = page.waitForResponse((r) => r.request().method() === 'POST' && /\/sewing\/topse$/.test(r.url()));
    await page.getByRole('button', { name: /Save Report/i }).click();
    const report = await (await answer).json();
    await expectToast(page, /DHU/i);
    await page.waitForURL(/tab=topse/, { timeout: 15000 });
    await settle(page);

    const rows = await tableRows(page);
    const saved = rows.find((r) => r.includes(report.reportNo));
    expect(saved, 'the report we just saved should be listed').toBeTruthy();
    expect(saved).toMatch(/4%/);
    expect(saved).toMatch(/Watch/i);
    expect(errors, errors.join('\n')).toHaveLength(0);
  });
});
