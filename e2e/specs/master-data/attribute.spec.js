/**
 * Variant / Attribute Master — E2E Tests (sidebar label: "Attributes")
 *
 * What this tests:
 *   - List loads, columns (Name, Data Type tag) render, search works
 *   - Create with all fields; dataType defaults to Text
 *   - On an API that keeps options (its attribute list carries `options`, erp-purchase #54, U295): a
 *     Dropdown takes options, trimmed and once each, and saves them. On one that does not, Dropdown /
 *     Multi-Select are listed but cannot be chosen, and there is no options field
 *   - Required validation + client-side duplicate-name guard
 *   - Edit (Save disabled until dirty — 300ms settle) and delete
 *
 * Prerequisites: seeded attribute configs (V102: Color, Size, Weight (GSM), ...)
 */

import { test, expect } from '@playwright/test';
import { antTableWaitForData, antSelect } from '../../helpers/antd-helpers.js';
import { createAuthenticatedClient } from '../../helpers/api-client.js';
import { ensureSessionActive, goToMasterEntity } from '../../helpers/navigation.js';

const STAMP = () => Date.now().toString().slice(-6);

/** Whether the API keeps a Dropdown or Multi-Select attribute's options: its list carries the field (U295). */
async function apiKeepsOptions() {
  const api = await createAuthenticatedClient();
  try {
    const { data } = await api.get('/attribute-configs');
    return (Array.isArray(data) ? data : data?.content || []).some((a) => a && 'options' in a);
  } finally {
    await api.dispose();
  }
}

test.beforeEach(async ({ page }) => {
  await ensureSessionActive(page);
  page.on('console', (msg) => {
    if (msg.type() === 'error') console.log(`[browser:error] ${msg.text()}`);
  });
  page.on('pageerror', (err) => console.log(`[browser:pageerror] ${err.message}`));
  await goToMasterEntity(page, 'Attributes');
});

async function createAttribute(page, name, dataTypeLabel = null) {
  await page.getByRole('button', { name: /Add Attribute/i }).click();
  // dirty-tracking suppression window in split-view masters
  await page.waitForTimeout(400);
  await page.locator('#attributeName').fill(name);
  if (dataTypeLabel) {
    const formItem = page.locator('.ant-form-item').filter({ hasText: 'Data Type' }).first();
    await antSelect(page, formItem.locator('.ant-select').first(), dataTypeLabel);
  }
  const [resp] = await Promise.all([
    page.waitForResponse(
      (r) => r.url().includes('/api/v1/attribute-configs') && r.request().method() === 'POST',
      { timeout: 15000 },
    ),
    page.getByRole('button', { name: /Save/i }).click(),
  ]);
  expect(resp.status()).toBeLessThan(300);
  await antTableWaitForData(page);
}

test.describe('Attribute Master — CRUD', () => {
  test('list loads with Name and Data Type columns + seeded rows', async ({ page }) => {
    await antTableWaitForData(page);
    await expect(page.getByRole('columnheader', { name: 'Name' })).toBeVisible();
    await expect(page.getByRole('columnheader', { name: /Data Type/i })).toBeVisible();
    expect(await page.locator('.ant-table-row').count()).toBeGreaterThan(0);
    // seeded attribute from V102
    await expect(page.locator('.ant-table-row').filter({ hasText: 'Color' }).first()).toBeVisible();
  });

  test('required validation: empty save shows errors', async ({ page }) => {
    await page.getByRole('button', { name: /Add Attribute/i }).click();
    await page.waitForTimeout(400);
    await page.getByRole('button', { name: /Save/i }).click();
    await expect(page.locator('.ant-form-item-explain-error').first()).toBeVisible();
  });

  test('a Dropdown takes options, trimmed and once each, and saves them (U295)', async ({ page }) => {
    test.skip(!(await apiKeepsOptions()), 'the API keeps no option list (before erp-purchase #54)');
    const name = `E2E Drop Attr ${STAMP()}`;
    await page.getByRole('button', { name: /Add Attribute/i }).click();
    await page.waitForTimeout(400);
    await page.locator('#attributeName').fill(name);

    const dtItem = page.locator('.ant-form-item').filter({ hasText: 'Data Type' }).first();
    await dtItem.locator('.ant-select').first().click();
    const dropdown = page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden)').last();
    await dropdown.waitFor({ state: 'visible', timeout: 5000 });
    await expect(dropdown.locator('.ant-select-item-option-disabled')).toHaveCount(0);
    await dropdown.locator('.ant-select-item-option').filter({ hasText: 'Multi-Select' }).click();
    await expect(page.locator('#options')).toBeVisible();
    await antSelect(page, dtItem.locator('.ant-select').first(), 'Dropdown');

    const options = page.locator('#options');
    for (const typed of ['Zip', '  Button  ', 'zip']) {
      await options.fill(typed);
      await options.press('Enter');
    }
    const tags = page.locator('.ant-form-item').filter({ has: options }).locator('.ant-select-selection-item-content');
    await expect(tags.filter({ hasText: /^Zip$/ })).toHaveCount(1);
    await expect(tags.filter({ hasText: /^Button$/ })).toHaveCount(1);
    await expect(tags.filter({ hasText: /^zip$/ })).toHaveCount(0);

    const [resp] = await Promise.all([
      page.waitForResponse(
        (r) => r.url().includes('/api/v1/attribute-configs') && r.request().method() === 'POST',
        { timeout: 15000 },
      ),
      page.getByRole('button', { name: /Save/i }).click(),
    ]);
    expect(resp.status()).toBeLessThan(300);
    expect(resp.request().postDataJSON()).toMatchObject({ attributeName: name, dataType: 'select', options: ['Zip', 'Button'] });
    const saved = await resp.json();
    expect(saved.options).toEqual(['Zip', 'Button']);
    await antTableWaitForData(page);
    await expect(page.locator('.ant-table-row').filter({ hasText: name }).locator('.ant-tag')).toContainText('Dropdown');

    const api = await createAuthenticatedClient();
    try {
      await api.delete(`/attribute-configs/${saved.id}`);
    } finally {
      await api.dispose();
    }
  });

  test('without option storage in the API, Dropdown and Multi-Select are listed but cannot be chosen', async ({ page }) => {
    test.skip(await apiKeepsOptions(), 'the API keeps options (erp-purchase #54, U295)');
    await page.getByRole('button', { name: /Add Attribute/i }).click();
    await page.waitForTimeout(400);

    await expect(page.locator('#options')).toHaveCount(0);

    const dtItem = page.locator('.ant-form-item').filter({ hasText: 'Data Type' }).first();
    await dtItem.locator('.ant-select').first().click();
    const dropdown = page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden)').last();
    await dropdown.waitFor({ state: 'visible', timeout: 5000 });
    for (const label of ['Dropdown', 'Multi-Select']) {
      await expect(dropdown.locator('.ant-select-item-option-disabled').filter({ hasText: label })).toHaveCount(1);
    }
    await expect(dropdown.locator('.ant-select-item-option-disabled').filter({ hasText: 'Number' })).toHaveCount(0);
  });

  test('create Text attribute and Number attribute', async ({ page }) => {
    const textAttr = `E2E Attr ${STAMP()}`;
    await createAttribute(page, textAttr); // default Text
    await expect(page.locator('.ant-table-row').filter({ hasText: textAttr })).toBeVisible();

    const numAttr = `E2E Num Attr ${STAMP()}`;
    await createAttribute(page, numAttr, 'Number');
    const row = page.locator('.ant-table-row').filter({ hasText: numAttr });
    await expect(row).toBeVisible();
    await expect(row.locator('.ant-tag')).toContainText(/Number/i);
  });

  test('duplicate attribute name is blocked client-side', async ({ page }) => {
    const name = `E2E DupAttr ${STAMP()}`;
    await createAttribute(page, name);

    await page.getByRole('button', { name: /Add Attribute/i }).click();
    await page.waitForTimeout(400);
    await page.locator('#attributeName').fill(name);
    await page.getByRole('button', { name: /Save/i }).click();
    // client duplicate check: error message/toast, no POST expected
    await expect(page.getByText(/already exists|duplicate/i).first()).toBeVisible({ timeout: 8000 });
  });

  test('edit attribute name persists; delete removes row', async ({ page }) => {
    const name = `E2E EditAttr ${STAMP()}`;
    const renamed = `${name} v2`;
    await createAttribute(page, name);

    await page.locator('.ant-table-row').filter({ hasText: name }).click();
    await page.waitForTimeout(400); // dirty-suppression settle
    await page.locator('#attributeName').fill(renamed);
    const [putResp] = await Promise.all([
      page.waitForResponse((r) => r.url().match(/\/attribute-configs\/\d+/) && r.request().method() === 'PUT'),
      page.getByRole('button', { name: /Save/i }).click(),
    ]);
    expect(putResp.status()).toBeLessThan(300);
    await antTableWaitForData(page);
    const row = page.locator('.ant-table-row').filter({ hasText: renamed });
    await expect(row).toBeVisible();

    // delete
    await row.click();
    await page.waitForTimeout(400);
    await page.getByRole('button', { name: /Delete/i }).click();
    const confirm = page.getByRole('dialog', { name: /Delete Attribute/i });
    await expect(confirm).toBeVisible();
    await expect(confirm.getByText(/cannot be undone/i)).toBeVisible();
    const [delResp] = await Promise.all([
      page.waitForResponse((r) => r.url().match(/\/attribute-configs\/\d+/) && r.request().method() === 'DELETE'),
      confirm.getByRole('button', { name: /^Delete$/ }).click(),
    ]);
    expect(delResp.status()).toBeLessThan(300);
    await antTableWaitForData(page);
    await expect(page.locator('.ant-table-row').filter({ hasText: renamed })).toHaveCount(0);
  });
});
