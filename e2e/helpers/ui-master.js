/**
 * UI-Driven Master Data Helpers
 *
 * Every helper drives the real screen — no API seeding. All are idempotent: they
 * search the list first and skip creation when the record already exists, so a spec
 * can be re-run against an already-seeded database without creating duplicates.
 *
 * Most master screens share the MasterSplitView shell (src/components/MasterSplitView.jsx):
 * a searchable list card, an "Add <Entity>" button, and a form saved with "Save Changes".
 *
 * Locator strategy — learned the hard way:
 *   - Buttons are matched by VISIBLE TEXT, not by role. AntD renders icons as
 *     <span role="img" aria-label="plus">, which prefixes the accessible name
 *     ("plus Add UOM") and breaks anchored getByRole name matches.
 *   - Selects are matched by their FORM LABEL, not by placeholder. An AntD Select
 *     renders its placeholder inside the selector div, so getByPlaceholder() never sees it.
 *   - AntD 6 (6.2.2) dropped several v5 internal classes. Confirmed against the live DOM:
 *       .ant-select-selector       -> .ant-select-content
 *       .ant-select-selection-item -> .ant-select-content-value
 *       .ant-modal-content         -> gone; use .ant-modal or [role="dialog"]
 *     Prefer the stable outer classes (.ant-select, .ant-modal) over internals.
 *     .ant-select-dropdown, .ant-select-item-option, .ant-table-row and
 *     .ant-message-notice are unchanged.
 */

import { expect } from '@playwright/test';
import { goToMasterEntity, navigateWithAuth, waitForPageReady } from './navigation.js';

/** AntD table/dropdown re-render needs a tick to settle. */
const SETTLE_MS = 400;
// Covers the Items list's 400ms search debounce plus the server round-trip that follows.
// Measured: the filtered rows replace the previous ones between 0.5s and 1.5s after typing.
const SEARCH_DEBOUNCE_MS = 900;
/** Fail fast on a bad selector instead of burning the whole test timeout. */
const ACTION_TIMEOUT = 15000;

const escapeRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Label text, tolerating a trailing required-marker asterisk. */
const labelPattern = (label) => new RegExp(`^\\s*${escapeRe(label)}\\s*\\*?\\s*$`);

// ── List card ──────────────────────────────────────────────────────

/**
 * The MasterSplitView list card — the one containing the records table.
 *
 * Scoping matters: the master dashboard renders its own "Search..." input for the
 * left-hand entity nav, so an unscoped getByPlaceholder(/Search/) is ambiguous.
 */
export function masterListCard(page) {
  return page.locator('.ant-card').filter({ has: page.locator('.ant-table') }).first();
}

/** The open modal dialog (Items uses a Modal rather than the split-view form). */
export function dialog(page) {
  return page.locator('.ant-modal').first();
}

/** Type into the MasterSplitView search box and wait for the list to filter. */
export async function searchMasterList(page, term) {
  const search = masterListCard(page).getByPlaceholder(/Search/i).first();
  // Snapshot the rows BEFORE typing. Server-side lists (Items) debounce by 400ms and then
  // fetch, leaving the previous query's rows on screen meanwhile — a full table of the
  // wrong records, which reads as "the one I want is absent". Waiting for the table to
  // merely stop changing cannot tell "the answer arrived" from "nothing has happened
  // yet"; waiting for it to CHANGE is positive evidence the query was applied.
  //
  // The term is typed straight over whatever is there. Clearing to '' first would restore
  // the UNFILTERED list, and that restoration is itself a change — which the detector
  // below would read as "the new results arrived", settling on the full table before the
  // real results land. `fill` replaces the whole value, so the clear was redundant anyway.
  const before = await tableSignature(page);
  await search.fill(term, { timeout: ACTION_TIMEOUT });

  await page.waitForTimeout(SEARCH_DEBOUNCE_MS);
  await waitForTableSettled(page);
  await waitForTableChanged(page, before);
  await waitForTableStable(page);
}

/** The rendered contents of every list row, as one comparable string. */
async function tableSignature(page) {
  return (await page.locator('.ant-table-row').allInnerTexts()).join('|');
}

/**
 * Wait until the table's contents differ from `before`.
 *
 * Returns quietly on timeout: a search whose results happen to equal the previous view
 * (few records, or the same term searched twice) legitimately produces no change, and
 * the caller's own assertion is the real check. This only buys certainty when a change
 * does occur — which is the common case and the one that used to race.
 */
async function waitForTableChanged(page, before, timeout = 8000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    if ((await tableSignature(page)) !== before) return;
    await page.waitForTimeout(250);
  }
}

/**
 * Wait until the table's contents stop changing.
 *
 * Pairs with waitForTableChanged: that one proves the new results arrived, this one
 * proves they have finished arriving.
 */
export async function waitForTableStable(page, timeout = 10000) {
  const rows = page.locator('.ant-table-row');
  const signature = async () => (await rows.allInnerTexts()).join('|');
  const deadline = Date.now() + timeout;
  let previous = await signature();
  let steady = 0;
  while (Date.now() < deadline) {
    await page.waitForTimeout(400);
    const current = await signature();
    // Two consecutive matching samples, not one: a single match proves nothing when the
    // request has not come back yet and the table simply has not changed *yet*.
    if (current === previous) {
      if (++steady >= 2) return;
    } else {
      steady = 0;
    }
    previous = current;
  }
}

/**
 * Wait until a list table has actually rendered — either rows are present or the empty
 * state is showing.
 *
 * Sampling `.ant-table-row` straight after `waitForPageReady()` races the server-side
 * fetch: the check reports "not present", the spec creates a duplicate, and the save is
 * rejected. Individually the specs passed because the page was warm; in a long suite
 * run they raced. Always settle the table before an exists-check.
 */
export async function waitForTableSettled(page, timeout = 15000) {
  const rows = page.locator('.ant-table-row');
  const empty = page.locator('.ant-empty, .ant-table-placeholder');
  const spinning = page.locator('.ant-spin-spinning');
  const deadline = Date.now() + timeout;

  // The empty state is NOT a reliable "this list has no rows" signal on its own: AntD
  // renders the placeholder for the initially-empty dataSource while the fetch is still
  // in flight. Treating that as an answer is what made exists-checks report "missing"
  // for records that did exist, so specs tried to create duplicates and failed on a
  // downstream guard (a locked BOM line, a rejected save). Wait out the spinner first,
  // and require the empty state to survive a re-check before believing it.
  while (Date.now() < deadline) {
    if ((await rows.count()) > 0) return true;
    if (!(await spinning.first().isVisible().catch(() => false))
        && (await empty.first().isVisible().catch(() => false))) {
      await page.waitForTimeout(SETTLE_MS);
      if ((await rows.count()) > 0) return true;
      if (!(await spinning.first().isVisible().catch(() => false))) return false;
    }
    await page.waitForTimeout(250);
  }
  return (await rows.count()) > 0;
}

/**
 * The rows with a cell that says exactly `name`. A substring match takes the seed's
 * "Weight (GSM)" for "GSM" and "Sleeve (Left)" for "Sleeve", so the record was never created.
 */
function recordRows(page, name) {
  const cell = page.locator('td').filter({ hasText: new RegExp(`^\\s*${escapeRe(name)}\\s*$`) });
  return page.locator('.ant-table-row').filter({ has: cell });
}

/** Does a record with this name already exist? Searches first so it works past page 1. */
export async function masterRecordExists(page, name) {
  await searchMasterList(page, name);
  return (await recordRows(page, name).count()) > 0;
}

// ── Form field helpers ─────────────────────────────────────────────

/**
 * The .ant-form-item wrapping the field with this label.
 *
 * Matches the label exactly, or as a prefix. The prefix form is needed because some
 * labels embed extra controls: Size Presets renders a "Clear All" button inside its
 * Sizes label and JSX drops the whitespace between them, so the text is "SizesClear All".
 *
 * Prefix matching assumes labels are prefix-unique within a single form, which holds
 * across all master screens. Pass the fuller label when two could collide
 * (e.g. "State / Province" rather than "State").
 */
export function formField(page, label, scope = page) {
  const byPattern = (pattern) =>
    scope
      .locator('.ant-form-item')
      .filter({ has: page.locator('.ant-form-item-label label').filter({ hasText: pattern }) });

  return byPattern(labelPattern(label))
    .or(byPattern(new RegExp(`^\\s*${escapeRe(label)}`)))
    .first();
}

/** Fill a text input / textarea identified by its form label. */
export async function fillByLabel(page, label, value, scope = page) {
  const field = formField(page, label, scope);
  const input = field.locator('input:not([type="hidden"]), textarea').first();
  await input.fill(String(value), { timeout: ACTION_TIMEOUT });
}

/**
 * Click an option in the open dropdown.
 *
 * AntD renders options in an `rc-virtual-list` capped at 256px, so with more than
 * ~8 options the rest are simply not in the DOM. Two ways past that: filter by typing
 * when the Select is searchable, otherwise scroll the virtual list until the option
 * materialises.
 */
export async function chooseOption(page, field, optionText) {
  const input = field.locator('input').first();
  const searchable = (await input.getAttribute('readonly')) === null;

  if (searchable) {
    await input.fill('');
    await input.type(String(optionText), { delay: 10 });
    await page.waitForTimeout(300);
  }

  let option = visibleOption(page, optionText);
  if ((await option.count()) === 0) {
    const holder = page.locator('.ant-select-dropdown:visible .rc-virtual-list-holder').first();
    for (let i = 0; i < 15 && (await option.count()) === 0; i++) {
      await holder.evaluate((el) => { el.scrollTop += 180; }).catch(() => {});
      await page.waitForTimeout(120);
      option = visibleOption(page, optionText);
    }
  }

  await option.click({ timeout: ACTION_TIMEOUT });
}

/** Pick one option from an AntD Select identified by its form label. */
export async function selectByLabel(page, label, optionText, scope = page) {
  const field = formField(page, label, scope);
  await field.locator('.ant-select').first().click({ timeout: ACTION_TIMEOUT });
  await page.waitForTimeout(200);
  await chooseOption(page, field, optionText);
  // The list stays on screen while it closes. The next Select can offer the same option (both
  // UOM fields do), and the click would then go to this one.
  await expect(page.locator('.ant-select-dropdown:visible')).toHaveCount(0);
}

/** Pick several options from a multi-select, then close the dropdown. */
export async function multiSelectByLabel(page, label, optionTexts, scope = page) {
  const field = formField(page, label, scope);
  await field.locator('.ant-select').first().click({ timeout: ACTION_TIMEOUT });
  await page.waitForTimeout(200);
  for (const text of optionTexts) {
    await chooseOption(page, field, text);
    await page.waitForTimeout(150);
  }
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
}

/**
 * Fill a `mode="tags"` Select — free-text values committed with Enter
 * (e.g. the Sizes field on Size Presets).
 */
export async function fillTagsByLabel(page, label, values, scope = page) {
  const field = formField(page, label, scope);
  const input = field.locator('input').first();
  await input.click({ timeout: ACTION_TIMEOUT });
  for (const value of values) {
    await input.fill(String(value));
    await page.waitForTimeout(200);
    // When the tags Select also has preset options, typing filters them and Enter
    // commits whichever option is *highlighted* — typing "S" against an S/M/L/XS list
    // silently yielded "XS". Click the exact option when one exists; only fall back to
    // Enter for genuinely free-text values (e.g. numeric waist sizes).
    const exact = visibleOption(page, value);
    if (await exact.count()) {
      await exact.click({ timeout: ACTION_TIMEOUT });
    } else {
      await page.keyboard.press('Enter');
    }
    await page.waitForTimeout(150);
  }
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
}

/**
 * Type into a Quill rich-text editor (Terms & Conditions content).
 * Quill is a contenteditable div, so `fill()` does not apply — click and type.
 */
export async function fillRichText(page, text, scope = page) {
  const editor = scope.locator('.rich-text-editor-wrapper .ql-editor').first();
  await editor.click({ timeout: ACTION_TIMEOUT });
  await page.keyboard.type(text, { delay: 5 });
  await page.waitForTimeout(200);
}

/** Tick a checkbox by its visible label text, if not already ticked. */
export async function checkByText(page, text, scope = page) {
  const box = scope
    .locator('.ant-checkbox-wrapper')
    .filter({ hasText: new RegExp(`^${escapeRe(text)}$`) })
    .first();
  if ((await box.locator('input:checked').count()) === 0) {
    await box.click({ timeout: ACTION_TIMEOUT });
  }
}

/**
 * An option in the currently-open dropdown, matched exactly.
 * AntD puts the full option label in a `title` attribute, which is a cleaner match
 * than text content (options also contain a hidden state span).
 */
export function visibleOption(page, text) {
  return page
    .locator(`.ant-select-dropdown:visible .ant-select-item-option[title="${String(text).replace(/"/g, '\\"')}"]`)
    .first();
}

// ── Actions ────────────────────────────────────────────────────────

/** Open the "Add <Entity>" form on a MasterSplitView screen. */
export async function openAddForm(page) {
  await page.locator('button').filter({ hasText: /^Add\b/i }).first().click({ timeout: ACTION_TIMEOUT });
  await page.waitForTimeout(SETTLE_MS);
}

/**
 * Click "Save Changes" and wait for the success toast.
 * Fails loudly if the server rejected the save — silent failures are the whole
 * reason the previous suite passed while the UI was broken.
 */
export async function saveMasterForm(page, { expectToast = /success|saved|created|updated/i } = {}) {
  await page.locator('button').filter({ hasText: /Save Changes|^Save$/i }).first().click({ timeout: ACTION_TIMEOUT });
  if (expectToast) {
    await expect(page.locator('.ant-message-notice').filter({ hasText: expectToast })).toBeVisible({ timeout: 20000 });
  }
  await page.waitForTimeout(SETTLE_MS);
}

/** Assert no error toast is showing — call after a save to be sure the API accepted it. */
export async function expectNoErrorToast(page) {
  const errors = page.locator('.ant-message-error, .ant-message-notice-error');
  if (await errors.count()) {
    throw new Error(`Unexpected error toast: ${await errors.first().innerText()}`);
  }
}

/**
 * Create a master record if it does not already exist.
 *
 * @param {import('@playwright/test').Page} page
 * @param {string|RegExp} entity - Sidebar label, e.g. 'Categories'
 * @param {string} name - Unique display name used for the exists-check
 * @param {(page) => Promise<void>} fillForm - Fills the form fields
 * @returns {Promise<'created'|'skipped'>}
 */
export async function ensureMasterRecord(page, entity, name, fillForm) {
  await goToMasterEntity(page, entity);
  await waitForPageReady(page);

  if (await masterRecordExists(page, name)) return 'skipped';

  await openAddForm(page);
  await fillForm(page);
  await saveMasterForm(page);
  await expectNoErrorToast(page);

  // Confirm it actually landed in the list — proves the server accepted it.
  await expect(recordRows(page, name).first()).toBeVisible({ timeout: 15000 });

  return 'created';
}

/** The order number of the confirmed order for a style, read off the order list. */
export async function orderNoForStyle(page, styleNo) {
  await navigateWithAuth(page, '/orders/list');
  await waitForPageReady(page);
  const search = page.getByPlaceholder(/Search order no, buyer, style/i).first();
  await search.fill(styleNo);
  // The list has no style column, so the row itself cannot confirm the match. Wait for
  // the server-side filter to settle to the single expected order instead — sampling
  // too early returns the unfiltered list and silently picks the wrong order.
  await expect(page.locator('.ant-table-row')).toHaveCount(1, { timeout: 15000 });

  const row = page.locator('.ant-table-row').first();
  const match = (await row.innerText()).match(/SG\/\d{2}-\d{2}\/\d+/);
  if (!match) throw new Error(`No order number found for style ${styleNo}`);
  return match[0];
}
