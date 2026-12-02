/**
 * Orders — the buyer's EANs (Export Docs Phase 3a, step D)
 *
 * What this tests:
 *   - On a confirmed order, the view's EANs window takes a block pasted from a spreadsheet, marks a wrong check
 *     digit and holds Save until it is fixed, saves, and shows the saved EANs again; the view's button counts them.
 *   - After the save the open view holds the order's new version: Refer back from it is not refused as stale.
 *   - A cancelled order's EANs window is read only.
 *
 * Prerequisites:
 *   - The e2e seed; each test makes and confirms its own order (helpers/order-seed.js), so no seed order changes.
 */

import { test, expect } from '../../fixtures.js';
import { antDrawerWaitOpen, antMessageContains, antTableWaitForData } from '../../helpers/antd-helpers.js';
import { buildOrderPayload, loadOrderRefs, seedApprovedCosting } from '../../helpers/order-seed.js';

/** An EAN-13 from 12 data digits, with its GS1 check digit (from the right the digits weigh 3, 1, 3, ...). */
const ean13 = (data) => {
  let sum = 0;
  [...data].reverse().forEach((digit, i) => { sum += Number(digit) * (i % 2 === 0 ? 3 : 1); });
  return `${data}${(10 - (sum % 10)) % 10}`;
};

/** A confirmed order of the test's own: one line, Black and Navy across the first size preset's sizes. */
async function confirmedOrder(api) {
  const refs = await loadOrderRefs(api);
  const costing = await seedApprovedCosting(api);
  const created = (await api.post('/orders', buildOrderPayload(costing, refs))).data;
  const confirmed = await api.put(`/orders/${created.id}/status`, { status: 'CONFIRMED', version: created.version });
  expect(confirmed.status, 'confirming the test order').toBeLessThan(300);
  return (await api.get(`/orders/${created.id}`)).data;
}

/** The order's view, opened from the Orders list. */
async function openView(page, orderNo) {
  await page.goto('/orders/list');
  await antTableWaitForData(page);
  await page.getByPlaceholder('Search order no, buyer, style...').fill(orderNo);
  const link = page.getByText(orderNo, { exact: true });
  await expect(link).toBeVisible({ timeout: 15000 });
  await link.click();
  await expect(eansButton(page)).toBeVisible();
}

/** The view's EANs button; its accessible name starts with its icon's ("barcode"). */
const eansButton = (page) => page.getByRole('button', { name: /^barcode EANs/ });

/** The EANs window, opened from the view: a dialog named by its title. */
async function openEans(page, orderNo) {
  await eansButton(page).click();
  await antDrawerWaitOpen(page);
  const drawer = page.getByRole('dialog', { name: `EANs — ${orderNo}` });
  await expect(drawer).toBeVisible();
  return drawer;
}

/** A paste as the browser delivers it: a paste event carrying text/plain, on the cell it lands in. */
const pasteInto = (input, text) => input.evaluate((el, value) => {
  const data = new DataTransfer();
  data.setData('text/plain', value);
  el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
}, text);

test.describe('Orders — the buyer’s EANs', () => {
  test('a pasted block is checked, fixed, saved and shown again, and the open view keeps working', async ({ api, authedPage: page, consoleGuard }) => {
    const order = await confirmedOrder(api);
    const sizes = Object.keys(order.orderLines[0].sizePrices);
    const colours = order.orderLines[0].colorRows.map((row) => row.colorName);
    // One valid EAN per colour and size, as the buyer's sheet lays them out
    const eans = colours.map((_, c) => sizes.map((_, s) => ean13(`87123456${c}${String(s).padStart(3, '0')}`)));
    const good = eans[1].at(-1);
    const wrong = `${good.slice(0, -1)}${(Number(good.at(-1)) + 1) % 10}`;
    const sheet = eans.map((row, c) => row.map((ean, s) => (c === 1 && s === sizes.length - 1 ? wrong : ean)));

    await openView(page, order.orderNo);
    const drawer = await openEans(page, order.orderNo);
    const cell = (colour, size) => drawer.getByRole('textbox', { name: `EAN for ${colour} size ${size}` });

    // Excel's copy: tabs between cells, CRLF after each row, one more at the end
    await pasteInto(cell(colours[0], sizes[0]), `${sheet.map((row) => row.join('\t')).join('\r\n')}\r\n`);
    await expect(cell(colours[0], sizes[0])).toHaveValue(eans[0][0]);
    await expect(cell(colours[1], sizes.at(-1))).toHaveValue(wrong);
    await expect(drawer.getByText(`The check digit of ${wrong} is wrong`)).toBeVisible();
    const save = page.getByRole('button', { name: /Save EANs/ });
    await expect(save).toBeDisabled();

    await cell(colours[1], sizes.at(-1)).fill(good);
    await expect(drawer.getByText(`The check digit of ${wrong} is wrong`)).toHaveCount(0);
    await expect(save).toBeEnabled();
    const [saved] = await Promise.all([
      page.waitForResponse((r) => r.url().includes(`/orders/${order.id}/eans`) && r.request().method() === 'PUT'),
      save.click(),
    ]);
    expect(saved.status()).toBe(200);
    await antMessageContains(page, 'EANs saved');
    await expect(drawer).toBeHidden();

    // The view counts them, and the window shows them again
    const total = colours.length * sizes.length;
    await expect(page.getByRole('button', { name: `barcode EANs ${total}/${total}` })).toBeVisible();
    const again = await openEans(page, order.orderNo);
    await expect(again.getByRole('textbox', { name: `EAN for ${colours[1]} size ${sizes.at(-1)}` })).toHaveValue(good);
    await again.getByRole('button', { name: /Cancel/ }).click();
    await expect(again).toBeHidden();

    // The open view took the order's new version: a refer-back request from it is not refused as stale
    await page.getByRole('button', { name: /Refer Back/ }).click();
    await page.getByPlaceholder('Enter reason (minimum 50 characters)...')
      .fill('The buyer has revised the size breakdown for this order and asked for it back.');
    const [referred] = await Promise.all([
      page.waitForResponse((r) => r.url().includes(`/orders/${order.id}/status`) && r.request().method() === 'PUT'),
      page.getByRole('button', { name: /Submit Request/ }).click(),
    ]);
    expect(referred.status(), 'refer back after an EAN save').toBeLessThan(300);

    const stored = (await api.get(`/orders/${order.id}`)).data.orderLines[0].colorRows;
    expect(stored[0].eans[sizes[0]]).toBe(eans[0][0]);
    expect(stored[1].eans[sizes.at(-1)]).toBe(good);
  });

  test('a cancelled order’s EANs are shown read only', async ({ api, authedPage: page, consoleGuard }) => {
    const order = await confirmedOrder(api);
    const cancel = await api.put(`/orders/${order.id}/status`, {
      status: 'CANCEL_REQUESTED',
      reason: 'The buyer dropped this programme for the season, so the whole order is cancelled.',
      version: order.version,
    });
    expect(cancel.status, 'requesting the cancellation').toBeLessThan(300);
    let now = (await api.get(`/orders/${order.id}`)).data;
    if (now.status === 'CANCEL_REQUESTED') {
      // An approval flow holds the request (order-workflow.spec.js allows for both): approve it as the superuser
      const approved = await api.put(`/orders/${order.id}/status`, {
        status: 'CANCELLED', reason: 'Approved: the buyer confirmed the programme is dropped.', version: now.version,
      });
      expect(approved.status, 'approving the cancellation').toBeLessThan(300);
      now = (await api.get(`/orders/${order.id}`)).data;
    }
    expect(now.status).toBe('CANCELLED');

    await openView(page, order.orderNo);
    const drawer = await openEans(page, order.orderNo);
    await expect(drawer.getByText('The order is cancelled: its EANs can no longer change')).toBeVisible();
    await expect(drawer.getByRole('textbox')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /Save EANs/ })).toHaveCount(0);
    // The footer's Close ("close Close"), not the header's X ("Close")
    await drawer.getByRole('button', { name: /^close Close$/ }).click();
    await expect(drawer).toBeHidden();
  });
});
