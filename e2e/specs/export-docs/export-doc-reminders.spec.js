/**
 * Export Docs — the morning reminders (Phase 5, step D)
 *
 * What this tests:
 *   - The server's morning job, called as Cloud Scheduler calls it, reminds the shipments desk of a shipment that
 *     sails in three days with no packing list or invoice raised against it. The reminder is in the desk user's
 *     bell: under All, and under Export (the Export Docs category, asked of the server), not under Approvals. It
 *     opens the shipment.
 *
 * Prerequisites:
 *   - The e2e API's job token (erp-purchase application-e2e.properties; E2E_JOB_TOKEN when it differs).
 *   - The e2e seed's H&M buyer, its Hamburg DC location and ORD/0001.
 *   - The test makes its own role, user and shipment. The role's status is 'Active': the seed's roles are 'ACTIVE',
 *     which notification routing does not take, so no seeded user receives reminders. Afterwards the shipment is
 *     deleted and the user switched off (a user who has signed in cannot be deleted).
 */

import { test, expect } from '../../fixtures.js';
import { E2E_JOB_TOKEN } from '../../config/env.js';

const STAMP = Date.now().toString().slice(-6);
const SHIPMENTS = '/export-docs/shipments';
const DESK = { username: `e2e-reminders-${STAMP}`, password: 'Reminders@123' };
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** The day `days` after today in India, where the job's business day is, as YYYY-MM-DD. */
const indiaDay = (days) => {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  const day = new Date(`${today}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() + days);
  const pad = (n) => String(n).padStart(2, '0');
  return `${day.getUTCFullYear()}-${pad(day.getUTCMonth() + 1)}-${pad(day.getUTCDate())}`;
};

/** A day as the reminder writes it: 05-Dec-2026. */
const asWritten = (isoDay) => {
  const [year, month, day] = isoDay.split('-');
  return `${day}-${MONTHS[Number(month) - 1]}-${year}`;
};

const ok = (res, what) => {
  expect(res.status, `${what}: ${JSON.stringify(res.data)}`).toBeLessThan(300);
  return res.data;
};

/** What the test made: the shipment is deleted afterwards, the user switched off. */
const made = { shipmentId: null, userId: null };

/** An OPEN shipment of H&M to its Hamburg DC, sailing on `etd`, with nothing raised against it yet. */
async function shipmentSailing(api, etd) {
  const buyers = ok(await api.get('/buyers'), 'buyers');
  const buyer = (Array.isArray(buyers) ? buyers : buyers.content).find((b) => b.name === 'H&M Hennes & Mauritz');
  const location = buyer.shippingLocations.find((l) => l.label === 'Hamburg DC');
  const orders = ok(await api.get(`${SHIPMENTS}/order-options`, { buyerId: buyer.id }), 'order options');
  const portId = async (code) => ok(await api.get('/ports', { search: code, kinds: 'SEA' }), `port ${code}`)
    .find((p) => p.code === code).id;
  const shipment = ok(await api.post(SHIPMENTS, {
    buyerId: buyer.id,
    notifyParty: { kind: 'LOCATION', locationId: location.id },
    orderIds: [orders.find((o) => o.orderNo === 'ORD/0001').orderId],
    mode: 'SEA',
    incoterm: 'FOB',
    preCarriageBy: 'ROAD',
    placeOfReceipt: 'Tiruppur',
    vesselFlightNo: 'MSC ANNA V.241E',
    portOfLoadingId: await portId('INMAA1'),
    portOfDischargeId: await portId('NLRTM'),
    finalDestination: 'Rotterdam, Netherlands',
    countryOfFinalDestination: 'Netherlands',
    etd,
    eta: indiaDay(30),
    forwarder: 'Kuehne + Nagel',
    containerNos: ['HLXU1234567'],
  }), 'the shipment');
  made.shipmentId = shipment.id;
  return shipment;
}

/** The shipments desk: a role of its own that can open shipments, and one user of it, at every branch. */
async function shipmentsDesk(api) {
  const role = ok(await api.post('/roles', {
    name: `E2E shipments desk ${STAMP}`,
    description: 'Export Docs reminders spec',
    status: 'Active',
    permissions: { 'export-shipments': { access: true, operations: { view: true } } },
  }), 'the role');
  const user = ok(await api.post('/users', {
    name: 'Shipments Desk', username: DESK.username, password: DESK.password,
    email: `${DESK.username}@avarsh.com`, roleId: role.id, isActive: true,
  }), 'the user');
  made.userId = user.id;
}

// A page of its own: the project's saved sign-in is superadmin's
test.use({ storageState: { cookies: [], origins: [] } });

test.afterAll(async ({ api }) => {
  if (made.shipmentId) {
    const { status, data } = await api.get(`${SHIPMENTS}/${made.shipmentId}`);
    if (status === 200) ok(await api.delete(`${SHIPMENTS}/${made.shipmentId}?version=${data.version}`), 'deleting the shipment');
  }
  if (made.userId) {
    const user = ok(await api.get(`/users/${made.userId}`), 'the user');
    ok(await api.put(`/users/${made.userId}`, {
      name: user.name, username: user.username, email: user.email, isActive: false, version: user.version,
    }), 'switching the user off');
  }
});

test.describe('Export Docs — the morning reminders', () => {
  test('a shipment sailing in three days with nothing raised is in the shipments desk’s bell, under Export', async ({
    api, page, signInAs, consoleGuard,
  }) => {
    await shipmentsDesk(api);
    const etd = indiaDay(3);
    const shipment = await shipmentSailing(api, etd);

    // The morning job, as Cloud Scheduler calls it
    const run = await api.post('/internal/jobs/export-doc-reminders', {}, { 'X-Job-Token': E2E_JOB_TOKEN });
    expect(run.status, JSON.stringify(run.data)).toBe(200);
    expect(run.data['export-doc-reminders']).toMatch(/^OK: etd: \d+ due, [1-9]\d* sent; stale: /);

    await signInAs(DESK);
    await page.goto(`${SHIPMENTS}/list`);
    await page.getByRole('button', { name: /^bell/ }).click();
    const panel = page.locator('.notification-panel-tabs');
    await expect(panel).toBeVisible();

    const title = page.getByText(`${shipment.shipmentNo} sails in 3 days`, { exact: true });
    const body = page.getByText(`ETD ${asWritten(etd)}. No packing list or invoice raised yet.`, { exact: true });
    // All: the newest rows
    await expect(title).toBeVisible();
    await expect(body).toBeVisible();

    const pick = async (filter, category) => {
      const [listed] = await Promise.all([
        page.waitForResponse((r) => r.url().includes('/api/v1/notifications?') && r.url().includes(`category=${category}`)),
        panel.getByText(filter, { exact: true }).click(),
      ]);
      expect(listed.status()).toBe(200);
    };
    // Approvals: its category, from the server; the reminder is not one
    await pick('Approvals', 'APPROVALS');
    await expect(page.getByText('No approvals notifications')).toBeVisible();
    await expect(title).toHaveCount(0);
    // Export: the Export Docs category, from the server
    await pick('Export', 'EXPORT_DOCS');
    await expect(title).toBeVisible();
    await expect(body).toBeVisible();

    // The reminder opens its shipment, which the desk can open
    await title.click();
    await expect(page).toHaveURL(new RegExp(`${SHIPMENTS}/edit/${shipment.id}$`));
    await expect(page.getByText(shipment.shipmentNo).first()).toBeVisible();
  });
});
