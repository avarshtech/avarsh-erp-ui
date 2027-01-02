/**
 * The HS code master (Export Docs Phase 7, owner Q3): the 8-digit ITC-HS codes a style and an export invoice line
 * take, kept in Master Data → HS Codes under Style Master's rights, and picked on Style Master.
 *
 *  1. HS Codes: a code is added, refused inline when the master holds it, described, retired and restored. A code is
 *     fixed once added: its field is read-only when it is opened again.
 *  2. Style Master's HS code is a picker over the codes in use: a retired code is not offered; the code picked is
 *     saved on the style; a whole 8-digit code the master lacks is added from the picker, then taken by the style.
 *  3. A user with Style Master's view and update rights but not add: HS Codes offers no "Add HS Code", and the
 *     picker's add option is disabled, naming the right to ask for.
 * The run's codes are its own (9, six digits of its time, one more), retired at the end since a code is never
 * deleted; its style is deleted and its user switched off.
 *
 *   E2E_BASE_URL=http://localhost:3001 E2E_PASSWORD=admin123 \
 *     npx playwright test e2e/specs/master-data/hs-code.spec.js --project=master-data
 */
import { test, expect } from '../../fixtures.js';
import { antSelectSearch } from '../../helpers/antd-helpers.js';
import { buyerPayload, stylePayload } from '../../helpers/test-data.js';
import { expectToast } from '../sample-requests/helpers.js';

const HS = '/hs-codes';
const BASE = `9${Date.now().toString().slice(-6)}`;
/** Added on HS Codes (1); in use, and retired, before the picker opens (2); added from it (2); never addable (3). */
const ADDED = `${BASE}1`;
const IN_USE = `${BASE}2`;
const RETIRED = `${BASE}3`;
const FROM_PICKER = `${BASE}4`;
const NOT_ADDABLE = `${BASE}5`;
const ADD_HINT = 'You need "Style Master → Add" permission to add an HS code. Ask an admin.';
const CLERK = { username: `e2e-hs-${BASE}`, password: 'HsClerk@123' };
const SEARCH_HS = 'Search by code or description...';
const SEARCH_STYLES = /Search by style no/i;

/** What the run made: its codes are retired afterwards, its style deleted, its user switched off. */
const made = { codes: [] };

const ok = (res, what) => {
  expect(res.status, `${what}: ${JSON.stringify(res.data)}`).toBeLessThan(300);
  return res.data;
};

const saveButton = (page) => page.getByRole('button', { name: /Save Changes/ });
const options = (page) => page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option');
const answerOf = (page, method, path) => page.waitForResponse(
  (r) => r.request().method() === method && new URL(r.url()).pathname.startsWith(`/api/v1${path}`),
);

/** A Master Data panel, by its name in the panel list. */
const openPanel = async (page, label, searchPlaceholder) => {
  await page.getByText(label, { exact: true }).first().click();
  await expect(page.getByPlaceholder(searchPlaceholder)).toBeVisible({ timeout: 20000 });
};

/** A style opened from the Styles list. */
const openStyle = async (page, styleNo) => {
  await page.getByPlaceholder(SEARCH_STYLES).fill(styleNo);
  await page.locator('.ant-table-row').filter({ hasText: styleNo }).first().click();
  await expect(page.locator('#hsCode')).toBeVisible();
};

/**
 * Types into a field of a record just opened. The split view counts a change only once the form has settled after
 * opening, so the typing is repeated until Save Changes takes it.
 */
const typeOnceSettled = async (page, field, value) => {
  await expect(async () => {
    await field.fill(`${value}.`);
    await field.fill(value);
    await expect(saveButton(page)).toBeEnabled({ timeout: 500 });
  }).toPass({ timeout: 10000 });
};

// The project's saved sign-in is superadmin's; each test signs in for itself
test.use({ storageState: { cookies: [], origins: [] } });

test.afterAll(async ({ api }) => {
  for (const { code } of made.codes) {
    const [now] = ok(await api.get(HS, { search: code, includeRetired: true }), `the code ${code}`);
    if (now?.active) {
      ok(await api.put(`${HS}/${now.id}`, { description: now.description, active: false, version: now.version }), `retiring ${code}`);
    }
  }
  if (made.style) ok(await api.delete(`/styles/${made.style.id}`), 'deleting the style');
  if (made.userId) {
    const user = ok(await api.get(`/users/${made.userId}`), 'the user');
    ok(await api.put(`/users/${made.userId}`, {
      name: user.name, username: user.username, email: user.email, isActive: false, version: user.version,
    }), 'switching the user off');
  }
});

test.describe.configure({ mode: 'serial' });

test.describe('HS code master', () => {
  test('HS Codes: a code is added, refused when the master holds it, described, retired and restored', async ({
    api, authedPage: page, consoleGuard,
  }) => {
    await page.goto('/master');
    await openPanel(page, 'HS Codes', SEARCH_HS);

    await page.getByRole('button', { name: /Add HS Code/ }).click();
    await page.locator('#code').fill(ADDED);
    await page.locator('#description').fill('E2E knitted shirts');
    const [created] = await Promise.all([answerOf(page, 'POST', HS), saveButton(page).click()]);
    expect(created.status()).toBe(201);
    made.codes.push(await created.json());
    await expectToast(page, 'HS code added');
    const row = page.locator('.ant-table-row').filter({ hasText: ADDED });
    await expect(row).toContainText('E2E knitted shirts');
    await expect(row).toContainText('Active');

    // The master holds it: refused before anything is sent
    await page.getByRole('button', { name: /Add HS Code/ }).click();
    await page.locator('#code').fill(ADDED);
    await saveButton(page).click();
    await expect(page.getByText(`HS code ${ADDED} is in the master already`)).toBeVisible();
    await page.getByRole('button', { name: /Cancel/ }).click();

    // Opened again, its code is fixed; its description is not
    await row.click();
    await expect(page.getByRole('heading', { name: 'Edit HS Code' })).toBeVisible();
    await expect(page.locator('#code')).toHaveValue(ADDED);
    await expect(page.locator('#code')).toBeDisabled();
    await typeOnceSettled(page, page.locator('#description'), 'E2E knitted shirts, cotton');
    const [described] = await Promise.all([answerOf(page, 'PUT', HS), saveButton(page).click()]);
    expect(described.status()).toBe(200);
    await expectToast(page, 'HS code updated');
    await expect(row).toContainText('E2E knitted shirts, cotton');

    // Retired: out of the pickers' search, kept on the list
    await row.click();
    await typeOnceSettled(page, page.locator('#description'), 'E2E knitted shirts, cotton');
    await page.locator('#active').click();
    await expect(page.locator('#active')).toHaveAttribute('aria-checked', 'false');
    const [retired] = await Promise.all([answerOf(page, 'PUT', HS), saveButton(page).click()]);
    expect(retired.status()).toBe(200);
    await expect(row).toContainText('Retired');
    expect(ok(await api.get(HS, { search: ADDED }), 'the pickers\' search')).toEqual([]);
    const [kept] = ok(await api.get(HS, { search: ADDED, includeRetired: true }), 'the list\'s search');
    expect(kept).toMatchObject({ code: ADDED, description: 'E2E knitted shirts, cotton', active: false });

    // Restored
    await row.click();
    await typeOnceSettled(page, page.locator('#description'), 'E2E knitted shirts, cotton');
    await page.locator('#active').click();
    const [restored] = await Promise.all([answerOf(page, 'PUT', HS), saveButton(page).click()]);
    expect(restored.status()).toBe(200);
    await expect(row).toContainText('Active');
    const [back] = ok(await api.get(HS, { search: ADDED }), 'the pickers\' search');
    expect(back).toMatchObject({ code: ADDED, active: true });
  });

  test('Style Master picks its HS code from the master\'s codes in use; a code it lacks is added from the picker', async ({
    api, authedPage: page, consoleGuard,
  }) => {
    const buyer = ok(await api.post('/buyers', buyerPayload()), 'the buyer');
    made.style = ok(await api.post('/styles', stylePayload(buyer.id, { styleNo: `E2E-HS-${BASE}` })), 'the style');
    made.codes.push(ok(await api.post(HS, { code: IN_USE, description: 'E2E in use' }), 'a code in use'));
    const toRetire = ok(await api.post(HS, { code: RETIRED, description: 'E2E retired' }), 'a code to retire');
    made.codes.push(toRetire);
    ok(await api.put(`${HS}/${toRetire.id}`, { description: toRetire.description, active: false, version: toRetire.version }), 'retiring it');

    // Buyers first: Master Data reads them when that panel opens, and the style's buyer field shows them
    await page.goto('/master');
    await openPanel(page, 'Buyers', 'Search buyers...');
    await openPanel(page, 'Styles', SEARCH_STYLES);
    await openStyle(page, made.style.styleNo);

    // Searched by the start of a code: the run's code in use, with its description; never the retired one
    const picker = page.locator('#hsCode');
    await antSelectSearch(page, picker, BASE);
    await expect(options(page).filter({ hasText: IN_USE })).toContainText('E2E in use', { timeout: 20000 });
    await expect(options(page).filter({ hasText: RETIRED })).toHaveCount(0);
    await expect(options(page).filter({ hasText: '+ Add' })).toHaveCount(0);
    await options(page).filter({ hasText: IN_USE }).click();
    await expect(saveButton(page)).toBeEnabled();
    const [picked] = await Promise.all([answerOf(page, 'POST', '/styles'), saveButton(page).click()]);
    expect(picked.status()).toBeLessThan(300);
    await expectToast(page, 'Style updated successfully');
    expect(ok(await api.get(`/styles/${made.style.id}`), 'the style').hsCode).toBe(IN_USE);

    // A whole code the master lacks: added from the picker, then the style takes it
    await openStyle(page, made.style.styleNo);
    await antSelectSearch(page, picker, FROM_PICKER);
    await options(page).filter({ hasText: `+ Add ${FROM_PICKER} to the HS master` }).click();
    const dialog = page.getByRole('dialog', { name: 'Add an HS code' });
    await expect(dialog.getByLabel('HS code (ITC-HS)')).toHaveValue(FROM_PICKER);
    await dialog.getByLabel('Description').fill('E2E added from the picker');
    const [added] = await Promise.all([answerOf(page, 'POST', HS), dialog.getByRole('button', { name: 'Add code' }).click()]);
    expect(added.status()).toBe(201);
    made.codes.push(await added.json());
    await expectToast(page, `HS code ${FROM_PICKER} added to the master`);
    await expect(dialog).toBeHidden();
    await expect(page.locator('.ant-form-item').filter({ has: picker })).toContainText(FROM_PICKER);
    await expect(saveButton(page)).toBeEnabled();
    const [taken] = await Promise.all([answerOf(page, 'POST', '/styles'), saveButton(page).click()]);
    expect(taken.status()).toBeLessThan(300);
    expect(ok(await api.get(`/styles/${made.style.id}`), 'the style').hsCode).toBe(FROM_PICKER);
    const [inMaster] = ok(await api.get(HS, { search: FROM_PICKER }), 'the master');
    expect(inMaster).toMatchObject({ code: FROM_PICKER, description: 'E2E added from the picker', active: true });
  });

  test('without Style Master → Add: HS Codes offers no add, and the picker\'s add option is disabled, naming the right', async ({
    api, page, signInAs, consoleGuard,
  }) => {
    const role = ok(await api.post('/roles', {
      name: `E2E HS clerk ${BASE}`,
      description: 'HS code master spec',
      status: 'Active',
      permissions: { 'style-master': { access: true, operations: { view: true, update: true } } },
    }), 'the role');
    const user = ok(await api.post('/users', {
      name: 'HS Clerk', username: CLERK.username, password: CLERK.password,
      email: `${CLERK.username}@e2e-test.com`, roleId: role.id, isActive: true,
    }), 'the user');
    made.userId = user.id;

    await signInAs(CLERK);
    await page.goto('/master');
    await openPanel(page, 'HS Codes', SEARCH_HS);
    await expect(page.locator('.ant-table-row').filter({ hasText: IN_USE })).toBeVisible();
    await expect(page.getByRole('button', { name: /Add HS Code/ })).toHaveCount(0);

    await openPanel(page, 'Styles', SEARCH_STYLES);
    await openStyle(page, made.style.styleNo);
    await antSelectSearch(page, page.locator('#hsCode'), NOT_ADDABLE);
    const add = options(page).filter({ hasText: `+ Add ${NOT_ADDABLE} to the HS master` });
    await expect(add).toHaveAttribute('title', ADD_HINT, { timeout: 20000 });
    await expect(add).toHaveClass(/ant-select-item-option-disabled/);
    await add.click({ force: true });
    await expect(page.getByRole('dialog', { name: 'Add an HS code' })).toHaveCount(0);
    expect(ok(await api.get(HS, { search: NOT_ADDABLE, includeRetired: true }), 'the master')).toEqual([]);
  });
});
