/**
 * BOM — the generic template and its alerts (BOM CR 2026-12-20).
 *
 * What this tests:
 *   - T1 Create BOM shows the template once the Order No is found: 11 Fabric + 29 Trims components in
 *        order, no new BOM-line column, + Add Line still there
 *   - T2 Available / Not available: an Available component with no item is pending; "Show pending
 *        only" narrows the lists; Save Draft goes through with components still unchosen
 *   - T3 the pending alert names Order No, Style No, Buyer and the pending components, opens the BOM
 *        with the pending view on, and Update BOM needs every component chosen
 *   - T4 an item added for the component clears the alert; Not available is refused while it has items
 *   - T5 the daily overdue alert: an order 15 days old with no BOM is 5 days overdue, a rerun does not
 *        duplicate it, and creating its BOM clears it
 */

import { test, expect } from '@playwright/test';
import { ensureSessionActive, navigateWithAuth } from '../../helpers/navigation.js';
import { createAuthenticatedClient } from '../../helpers/api-client.js';
import { seedApprovedCosting, loadOrderRefs, buildOrderPayload } from '../../helpers/order-seed.js';
import { loadBomRefs, buildBomPayload } from '../../helpers/bom-seed.js';

const E2E_JOB_TOKEN = 'e2e-job-token';

let api;
const made = { orders: [], costSheets: [], boms: [] };
let fresh; // a confirmed order of today, for the template
let old; // a confirmed order of 15 days ago, for the overdue alert
let bomId;

/** The business day `days` from today in India, as yyyy-mm-dd. */
const indiaDay = (days) => new Date(Date.now() + days * 864e5 + 5.5 * 36e5).toISOString().split('T')[0];

async function confirmedOrder(overrides = {}) {
  const refs = await loadOrderRefs(api);
  const costing = await seedApprovedCosting(api);
  made.costSheets.push(costing.costSheetId);
  const res = await api.post('/orders', buildOrderPayload(costing, refs, overrides));
  expect(res.status, JSON.stringify(res.data)).toBeLessThan(300);
  made.orders.push(res.data.id);
  const confirm = await api.put(`/orders/${res.data.id}/status`, { status: 'CONFIRMED', version: res.data.version });
  expect(confirm.status, JSON.stringify(confirm.data)).toBeLessThan(300);
  return (await api.get(`/orders/${res.data.id}`)).data;
}

/** The signed-in user's BOM notifications. */
async function bomAlerts() {
  const res = await api.get('/notifications', { size: 1000, category: 'BOM' });
  expect(res.status).toBe(200);
  return res.data.content || [];
}

test.beforeAll(async () => {
  api = await createAuthenticatedClient();
  fresh = await confirmedOrder();
  old = await confirmedOrder({ orderDate: indiaDay(-15) });
});

test.afterAll(async () => {
  for (const id of made.boms) { try { await api.delete(`/boms/${id}`); } catch { /* gone */ } }
  for (const id of made.orders) { try { await api.delete(`/orders/${id}`); } catch { /* gone */ } }
  for (const id of made.costSheets) { try { await api.delete(`/cost-sheets/${id}`); } catch { /* gone */ } }
  await api.dispose();
});

test.beforeEach(async ({ page }) => {
  await ensureSessionActive(page);
});

test.describe.configure({ mode: 'serial' });

const fabricRows = (page) => page.getByTestId('bom-template-panel').locator('tr[data-testid^="bom-template-F"]');
const trimsRows = (page) => page.getByTestId('bom-template-panel').locator('tr[data-testid^="bom-template-T"]');
const row = (page, code) => page.getByTestId(`bom-template-${code}`);

test('T1 the template opens with 11 Fabric and 29 Trims components once the order is found', async ({ page }) => {
  await navigateWithAuth(page, '/bom/new');
  await expect(page.getByTestId('bom-template-panel')).toHaveCount(0);
  const orderInput = page.getByPlaceholder('SG/25-26/1001').first();
  await orderInput.fill(fresh.orderNo);
  await orderInput.blur();
  await expect(page.getByTestId('bom-template-panel')).toBeVisible({ timeout: 20000 });

  await expect(fabricRows(page)).toHaveCount(11);
  await expect(trimsRows(page)).toHaveCount(29);
  await expect(fabricRows(page).first()).toContainText('Main Fabric');
  await expect(fabricRows(page).last()).toContainText('Other Style-Specific Fabric');
  await expect(trimsRows(page).first()).toContainText('Sewing Thread');
  await expect(trimsRows(page).last()).toContainText('Style-specific trim');
  await expect(page.getByTestId('bom-pending-count')).toHaveText('Pending components: 0');
  await expect(page.getByTestId('bom-unchosen-count')).toHaveText('Not chosen: 40');

  // The line grid keeps its columns and + Add Line
  const lineHeaders = page.locator('.bom-lines-table thead th');
  await expect(lineHeaders.filter({ hasText: 'Category' }).first()).toBeVisible();
  await expect(lineHeaders.filter({ hasText: /Component|Availability/ })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Add Line/i })).toBeEnabled();
});

test('T2 Available with no item is pending; the pending view; Save Draft with components unchosen', async ({ page }) => {
  await navigateWithAuth(page, '/bom/new');
  const orderInput = page.getByPlaceholder('SG/25-26/1001').first();
  await orderInput.fill(fresh.orderNo);
  await orderInput.blur();
  await expect(page.getByTestId('bom-template-panel')).toBeVisible({ timeout: 20000 });

  await row(page, 'F01').getByText('Available', { exact: true }).click();
  await row(page, 'F02').getByText('Not available', { exact: true }).click();
  await row(page, 'T04').getByText('Available', { exact: true }).click();
  await expect(page.getByTestId('bom-pending-count')).toHaveText('Pending components: 2');
  await expect(row(page, 'F01').getByText('Pending', { exact: true })).toBeVisible();
  await expect(row(page, 'F02').getByText('Pending', { exact: true })).toHaveCount(0);

  await page.getByTestId('bom-pending-only').click();
  await expect(fabricRows(page)).toHaveCount(1);
  await expect(trimsRows(page)).toHaveCount(1);
  await page.getByTestId('bom-pending-only').click();
  await expect(fabricRows(page)).toHaveCount(11);

  const [saved] = await Promise.all([
    page.waitForResponse((r) => r.url().endsWith('/api/v1/boms') && r.request().method() === 'POST'),
    page.getByRole('button', { name: 'Save Draft' }).click(),
  ]);
  expect(saved.status(), await saved.text()).toBe(201);
  const bom = await saved.json();
  bomId = bom.id;
  made.boms.push(bomId);
  expect(bom.templateSelections).toEqual({ F01: true, F02: false, T04: true });
  expect(bom.lines).toHaveLength(0);
  await expect(page).toHaveURL(/\/bom\/list/);
});

test('T3 the pending alert names the order and its components and opens the pending view', async ({ page }) => {
  const alerts = (await bomAlerts()).filter((n) => n.type === 'BOM_COMPONENTS_PENDING' && n.entityId === bomId);
  expect(alerts).toHaveLength(1);
  expect(alerts[0].title).toBe(`BOM ${fresh.orderNo}: 2 pending components`);
  expect(alerts[0].body).toBe(`Order ${fresh.orderNo} · Style ${fresh.styleNo} · Buyer ${fresh.buyerName}.`
    + ' Marked Available with no item yet: Main Fabric, Main brand label.');
  expect(alerts[0].actionUrl).toBe(`/bom/edit/${bomId}?pending=1`);

  await navigateWithAuth(page, alerts[0].actionUrl);
  await expect(page.getByTestId('bom-template-panel')).toBeVisible({ timeout: 20000 });
  await expect(page.getByTestId('bom-pending-only')).toHaveAttribute('aria-checked', 'true');
  await expect(fabricRows(page)).toHaveCount(1);
  await expect(row(page, 'F01')).toBeVisible();

  // Update BOM needs every component chosen
  await page.getByRole('button', { name: 'Update BOM' }).click();
  await expect(page.getByText(/Mark every template component Available or Not available before Update BOM: 37 not chosen/))
    .toBeVisible();
});

test('T4 an item for the component clears the alert; Not available is refused while it has items', async ({ page }) => {
  const bom = (await api.get(`/boms/${bomId}`)).data;
  const refs = await loadBomRefs(api);
  const payload = buildBomPayload(fresh, refs, {
    version: bom.version, status: 'DRAFT', templateSelections: { F01: true, F02: false, T04: false },
  });
  payload.lines[0].templateComponent = 'F01';
  const res = await api.put(`/boms/${bomId}`, payload);
  expect(res.status, JSON.stringify(res.data)).toBe(200);
  expect(res.data.lines[0].templateComponent).toBe('F01');
  expect((await bomAlerts()).filter((n) => n.type === 'BOM_COMPONENTS_PENDING' && n.entityId === bomId)).toHaveLength(0);

  const refused = await api.put(`/boms/${bomId}`, {
    ...payload, version: res.data.version, templateSelections: { F01: false, F02: false, T04: false },
  });
  expect(refused.status).toBe(400);
  expect(JSON.stringify(refused.data)).toContain('Main Fabric is marked Not available but has items: remove them first');

  await navigateWithAuth(page, `/bom/edit/${bomId}`);
  await expect(page.getByTestId('bom-template-panel')).toBeVisible({ timeout: 20000 });
  await expect(page.getByTestId('bom-pending-count')).toHaveText('Pending components: 0');
  await expect(page.getByTestId('bom-line-component').first()).toHaveText('Main Fabric');
  await expect(row(page, 'F01').getByRole('radio', { name: 'Not available' })).toBeDisabled();
});

test('T5 the overdue alert: 5 days overdue, once a day, cleared when the BOM is created', async () => {
  const run = async () => {
    const res = await api.post('/internal/jobs/bom-overdue-alerts', {}, { 'X-Job-Token': E2E_JOB_TOKEN });
    expect(res.status, JSON.stringify(res.data)).toBe(200);
    expect(res.data['bom-overdue-alerts']).toMatch(/^OK: \d+ overdue, \d+ alerted, \d+ cleared$/);
  };
  const mine = async () => (await bomAlerts()).filter((n) => n.type === 'BOM_OVERDUE' && n.entityId === old.id);

  await run();
  let alerts = await mine();
  expect(alerts).toHaveLength(1);
  expect(alerts[0].title).toBe(`BOM not created: order ${old.orderNo} (5 days overdue)`);
  expect(alerts[0].body).toContain(`Order ${old.orderNo} · Style ${old.styleNo} · Buyer ${old.buyerName}.`);
  expect(alerts[0].body).toContain('5 days overdue');
  // The order of today is not due
  expect((await bomAlerts()).filter((n) => n.type === 'BOM_OVERDUE' && n.entityId === fresh.id)).toHaveLength(0);

  await run();
  alerts = await mine();
  expect(alerts).toHaveLength(1);

  // A BOM, a draft included, clears it at once
  const refs = await loadBomRefs(api);
  const created = await api.post('/boms', buildBomPayload(old, refs));
  expect(created.status, JSON.stringify(created.data)).toBe(201);
  made.boms.push(created.data.id);
  expect(await mine()).toHaveLength(0);
});
