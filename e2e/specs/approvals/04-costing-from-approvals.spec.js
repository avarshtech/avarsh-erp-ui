/**
 * A cost sheet reviewed from My Approvals (costing CR 2026-12-20).
 *
 *   CA1 The inbox names each document's buyer and style; Open shows the sheet's B.1 local and
 *       B.2 import fabric and its USD target; back returns to My Approvals with the search kept
 *   CA2 Back from a sheet opened anywhere else goes to the costing list; an approval on a sheet
 *       opened from My Approvals lands back on My Approvals
 *
 * A dedicated 1-level Super Admin flow (priority 30) puts the submitted sheet in superadmin's own
 * inbox; it is switched off afterwards, so the other costing specs keep auto-approving. The sheet
 * is saved at a loss (profit -5 %, final price below the target) to prove that is allowed.
 */

import { test, expect } from '@playwright/test';
import { createAuthenticatedClient } from '../../helpers/api-client.js';
import { stylePayload } from '../../helpers/test-data.js';
import { navigateWithAuth, waitForPageReady, ensureSessionActive } from '../../helpers/navigation.js';

const SEARCH = 'Search reference, buyer, style, submitter';
const backArrow = (page) => page.locator('.page-header button').filter({ has: page.locator('.anticon-arrow-left') });

let api;
let flowId;
let style;
let sheet;

test.describe.configure({ mode: 'serial' });

test.beforeEach(async ({ page }) => {
  await ensureSessionActive(page);
});

test.beforeAll(async () => {
  api = await createAuthenticatedClient();
  const { data: roles } = await api.get('/roles');
  const superRole = roles.find((r) => r.name === 'Super Admin');
  const flow = await api.post('/approval-flows', {
    name: `E2E Costing Inbox ${Date.now()}`,
    entityType: 'COST_SHEET',
    active: true,
    priority: 30,
    levels: [{
      levelNumber: 1, levelName: 'Costing inbox', approverType: 'ROLE',
      approverRoleId: superRole.id, allowReferBack: true, allowReject: true,
    }],
  });
  expect(flow.status).toBeLessThan(300);
  flowId = flow.data.id;

  style = (await api.post('/styles', stylePayload(1))).data;
  const draft = await api.post('/cost-sheets', {
    status: 'Draft',
    date: new Date().toISOString().split('T')[0],
    buyerId: 1, styleId: style.id, garmentName: 'CA Garment', season: 'SS26',
    currency: 'INR', quoteCurrency: 'USD', actualRate: 91, todaysRate: 91,
    sizes: ['M'], costingType: 'FOB', pricingUnit: 'PIECE', scenarioName: 'CA',
    agentCommissionPct: 5, profitPct: -5, targetPrice: 50,
    fabricRows: [
      { itemId: 1, classification: 'Woven', consumption: 1, fabricPrice: 100, allowancePct: 0, wastagePct: 0, netCost: 100, sizes: '' },
      { itemId: 1, classification: 'Woven', consumption: 1, fabricPrice: 3, allowancePct: 0, wastagePct: 0, netCost: 3, sizes: '', imported: true },
    ],
    localTrims: [], importedTrims: [],
    manufacturingRows: [{ processId: 20, cost: 20, sizes: '' }],
    overheadRows: [{ overheadId: 1, cost: 5, sizes: '' }],
  });
  expect(draft.status).toBe(200);
  // A loss saves, and $3.00 import fabric at 91 joins the fabric total as ₹273.00.
  expect(Number(draft.data.profitPct)).toBe(-5);
  expect(Number(draft.data.totalImportedFabricCostUsd)).toBeCloseTo(3, 2);
  expect(Number(draft.data.totalImportedFabricCost)).toBeCloseTo(273, 2);
  expect(Number(draft.data.totalFabricCost)).toBeCloseTo(373, 2);

  const cur = (await api.get(`/cost-sheets/${draft.data.id}`)).data;
  const submitted = await api.post(`/cost-sheets/${draft.data.id}/submit`, { version: cur.version });
  expect(submitted.status).toBe(200);
  expect(submitted.data.status).toBe('Final');
  sheet = submitted.data;
});

test.afterAll(async () => {
  if (flowId) {
    const { data } = await api.get(`/approval-flows/${flowId}`);
    if (data?.active) await api.patch(`/approval-flows/${flowId}/toggle`);
  }
  await api?.dispose();
});

test('CA1 the inbox names buyer and style; Open shows B.1/B.2 and the USD target; back keeps the search', async ({ page }) => {
  await navigateWithAuth(page, '/approvals');
  await waitForPageReady(page);

  await expect(page.getByRole('columnheader', { name: 'Waiting At' })).toBeVisible({ timeout: 15000 });
  const headers = (await page.locator('.ant-table-thead th').allInnerTexts()).map((h) => h.trim()).filter(Boolean);
  expect(headers).toEqual(['Reference', 'Buyer', 'Style No', 'Type', 'Submitted By', 'Submitted At', 'Waiting', 'Waiting At', 'Actions']);

  await page.getByPlaceholder(SEARCH).fill(style.styleNo);
  await expect(page).toHaveURL(/[?&]q=/);
  const row = page.locator('.ant-table-row').filter({ hasText: style.styleNo });
  await expect(row).toHaveCount(1, { timeout: 15000 });
  await expect(row).toContainText(sheet.buyerName);

  await row.getByRole('button', { name: /Open/ }).click();
  await expect(page).toHaveURL(new RegExp(`/costing/${sheet.id}\\?from=approvals`));
  await expect(page.getByText('B.1 — Local Fabric (₹)')).toBeVisible({ timeout: 15000 });
  await expect(page.getByText('B.2 — Import Fabric (USD)')).toBeVisible();
  await expect(page.getByTestId('view-import-fabric-conversion')).toContainText('$ 3.00 × Exchange Rate (₹ per USD) = ₹ 273.00');
  await expect(page.getByText('Target ($)')).toBeVisible();

  await backArrow(page).click();
  await expect(page).toHaveURL(/\/approvals\?/);
  expect(new URL(page.url()).searchParams.get('q')).toBe(style.styleNo);
  await expect(page.getByPlaceholder(SEARCH)).toHaveValue(style.styleNo);
});

test('CA2 back from elsewhere goes to the costing list; an approval opened from My Approvals returns there', async ({ page }) => {
  await navigateWithAuth(page, `/costing/${sheet.id}`);
  await expect(page.getByText('B.2 — Import Fabric (USD)')).toBeVisible({ timeout: 15000 });
  await backArrow(page).click();
  await expect(page).toHaveURL(/\/costing\/list/);

  await navigateWithAuth(page, `/costing/${sheet.id}?from=approvals`);
  await page.locator('button').filter({ hasText: /^Approve$/ }).first().click();
  // The action bar confirms through a modal whose primary button carries the same label.
  const confirm = page.locator('.ant-modal:visible').last();
  await expect(confirm).toBeVisible({ timeout: 10000 });
  await confirm.locator('button').filter({ hasText: /Approve/ }).last().click();

  await expect(page).toHaveURL(/\/approvals(\?|$)/, { timeout: 15000 });
  await expect.poll(async () => (await api.get(`/cost-sheets/${sheet.id}`)).data.status, { timeout: 15000 }).toBe('Approved');
});
