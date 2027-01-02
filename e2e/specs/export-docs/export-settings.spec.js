/**
 * Export settings (owner, 2026-12-01): the exporter's statutory references every export document
 * prints under "Other References" (AD code, LUT, REX, AEPC, star export house), kept in a drawer on
 * the Export Invoices list under the export-invoice key; and, since Export Docs Phase 7, the invoice
 * rules: how far a line's rate may be from the order's before V-11 warns, and how a revision is numbered.
 *
 * There is one record, so the run notes what it found and puts it back through the API at the end,
 * the invoice rules too (export-invoice.spec.js numbers its revision -R1, the SUFFIX mode).
 */
import { test, expect } from '@playwright/test';
import { createAuthenticatedClient } from '../../helpers/api-client.js';
import {
  goTo, inputFor, selectFor, pickOption, fillDate, expectToast, button,
} from '../sample-requests/helpers.js';

const LIST = '/export-docs/invoices/list';
const API = '/export-docs/settings';
const TAG = Date.now().toString(36).toUpperCase();
const AD_CODE = `E2E-${TAG}`;
const LUT = `AD33${TAG}`;

let api;
let before;

test.beforeAll(async () => {
  api = await createAuthenticatedClient();
  ({ data: before } = await api.get(API));
});

test.afterAll(async () => {
  const { data: now } = await api.get(API);
  await api.put(API, {
    adCode: before.adCode,
    lutNumber: before.lutNumber,
    lutValidTo: before.lutValidTo,
    rexNumber: before.rexNumber,
    aepcRegnNo: before.aepcRegnNo,
    starExportHouse: before.starExportHouse,
    rateDeviationPercent: before.rateDeviationPercent,
    invoiceRevisionMode: before.invoiceRevisionMode,
    version: now.version,
  });
  await api?.dispose();
});

const drawer = (page) => page.locator('.ant-drawer-open').filter({ hasText: 'Other References' }).last();

test('the references are saved, read back, and a LUT date without its number is refused', async ({ page }) => {
  await goTo(page, LIST);
  await button(page, 'Export settings').click();
  const d = drawer(page);
  await expect(d).toBeVisible();

  await inputFor(page, 'AD code').fill(`  ${AD_CODE}  `);
  await inputFor(page, 'LUT number').fill(LUT);
  await fillDate(page, 'LUT valid to', '31-Mar-2040');
  await inputFor(page, 'REX number').fill('');
  await button(d, 'Save settings').click();
  await expectToast(page, /Export settings saved/);

  // Stored trimmed, with the date as typed
  const { data } = await api.get(API);
  expect(data.adCode).toBe(AD_CODE);
  expect(data.lutNumber).toBe(LUT);
  expect(data.lutValidTo).toBe('2040-03-31');
  expect(data.rexNumber).toBeNull();

  // Read back on the next open
  await d.locator('.ant-drawer-close').click();
  await expect(d).toBeHidden();
  await button(page, 'Export settings').click();
  await expect(inputFor(page, 'AD code')).toHaveValue(AD_CODE);
  await expect(inputFor(page, 'LUT number')).toHaveValue(LUT);

  // A validity date needs the LUT it belongs to: refused before anything is sent
  await inputFor(page, 'LUT number').fill('');
  await button(drawer(page), 'Save settings').click();
  await expect(drawer(page)).toContainText('Enter the LUT number this date belongs to');
  const { data: unchanged } = await api.get(API);
  expect(unchanged.lutNumber).toBe(LUT);
});

test('the invoice rules: the rate deviation and the revision numbering are saved and read back', async ({ page }) => {
  const { data: was } = await api.get(API);
  await goTo(page, LIST);
  await button(page, 'Export settings').click();
  const d = drawer(page);
  await expect(d).toBeVisible();
  await expect(d.getByText('Invoice rules', { exact: true })).toBeVisible();
  // What a change of numbering does, said where it is made
  await expect(d).toContainText('A change applies to invoices first numbered after it.');

  // The rate is required: refused before anything is sent
  const rate = inputFor(page, 'Rate deviation allowed');
  await rate.fill('');
  await button(d, 'Save settings').click();
  await expect(d).toContainText('Enter a percentage; 0 turns the warning off');

  await rate.fill('7.5');
  await rate.blur();
  await pickOption(page, selectFor(page, 'Revision numbering'), 'A new EXP number');
  await button(d, 'Save settings').click();
  await expectToast(page, /Export settings saved/);

  const { data } = await api.get(API);
  expect(data.rateDeviationPercent).toBe(7.5);
  expect(data.invoiceRevisionMode).toBe('NEW_NUMBER');
  // The references went back as they were read
  for (const key of ['adCode', 'lutNumber', 'lutValidTo', 'rexNumber', 'aepcRegnNo', 'starExportHouse']) {
    expect(data[key], key).toBe(was[key]);
  }

  // Read back on the next open
  await d.locator('.ant-drawer-close').click();
  await expect(d).toBeHidden();
  await button(page, 'Export settings').click();
  await expect(inputFor(page, 'Rate deviation allowed')).toHaveValue('7.50');
  await expect(selectFor(page, 'Revision numbering')).toContainText('A new EXP number');
});
