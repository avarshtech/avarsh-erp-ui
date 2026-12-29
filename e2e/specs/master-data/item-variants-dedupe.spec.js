/**
 * Item variants — one item per Category / Sub-category / Item Type, one variant per name or
 * attribute set. What this pins:
 *   - Item Master: picking a combination that already has an item loads nothing by itself. A dialog names
 *     the item and asks: add a variant to it, edit it, choose another Item Type, or cancel.
 *   - The existing item opens WITH its variants, even when the item type has no attributes, and a new
 *     variant can be added and saved — also on an older fabric saved without a secondary UOM.
 *   - Item Master refuses a variant whose name another variant already has.
 *   - find-or-create (costing): a name in another case and a near-identical classifier name return
 *     what exists instead of a duplicate; the same attribute values under another name are refused
 *     (409 VARIANT_ATTRIBUTE_TWIN, naming the variant) until the caller confirms that variant, and
 *     an item other than the one the caller showed (expectedItemId) is refused — never attached silently.
 *
 * Self-sufficient: seeds its own classifier chains and items via the API in beforeAll.
 */

import { test, expect } from '@playwright/test';
import { createAuthenticatedClient } from '../../helpers/api-client.js';
import { ensureSessionActive, goToMasterEntity } from '../../helpers/navigation.js';
import { categoryPayload, subCategoryPayload, uomPayload } from '../../helpers/test-data.js';

const S = Date.now().toString().slice(-6);

const itemModal = (page) =>
  page.locator('.ant-modal').filter({
    has: page.locator('.ant-modal-title', { hasText: /(Add Item|Edit Item|Add Variant)/ }),
  });

const existingDialog = (page) =>
  page.locator('.ant-modal').filter({
    has: page.locator('.ant-modal-title', { hasText: 'An item already exists for this combination' }),
  });

async function pick(page, fieldId, text) {
  await itemModal(page).locator(`.ant-select:has(#${fieldId})`).click();
  const dropdown = page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden)').last();
  await dropdown.waitFor({ state: 'visible', timeout: 5000 });
  await page.keyboard.type(text, { delay: 10 });
  await dropdown.locator('.ant-select-item-option').filter({ hasText: text }).first().click();
  await dropdown.waitFor({ state: 'hidden', timeout: 3000 }).catch(() => {});
}

/** Item Master → Add Item → the given chain; an occupied chain asks what to do with its item. */
async function openChain(page, chain, { hsnCode } = {}) {
  await goToMasterEntity(page, 'Items');
  await page.getByRole('button', { name: /Add Item/i }).first().click();
  await itemModal(page).locator('#categoryId').waitFor({ state: 'visible', timeout: 20000 });
  if (hsnCode) await itemModal(page).locator('#hsnCode').fill(hsnCode);
  await pick(page, 'categoryId', chain.cat);
  await pick(page, 'subCategoryId', chain.sub);
  await pick(page, 'itemTypeId', chain.type);
}

test.describe.serial('Item variants — shown for existing items, never duplicated', () => {
  let api;
  let fabric;   // a fabric chain whose item type has NO attributes, with an item of 2 variants
  let shaded;   // a chain whose item type has one attribute, with an item of 1 variant
  let kg;
  let shadeKey;

  test.beforeAll(async () => {
    api = await createAuthenticatedClient();
    ({ data: kg } = await api.post('/unit-of-measures', uomPayload({ name: `E2E Kilo ${S}`, symbol: `k${S.slice(-3)}` })));

    const { data: fCat } = await api.post('/categories', categoryPayload({ name: `E2E Fabric Var ${S}` }));
    const { data: fSub } = await api.post('/sub-categories', subCategoryPayload(fCat.id, { name: `E2E Knit Var ${S}` }));
    const { data: fType } = await api.post('/item-types', {
      name: `E2E Jersey Var ${S}`, subCategoryId: fSub.id, attributeIds: [], uomIds: [kg.id],
    });
    // An older fabric: saved without a secondary UOM, which Item Master now requires on create.
    const { data: fItem, status } = await api.post('/items', {
      categoryId: fCat.id, subCategoryId: fSub.id, itemTypeId: fType.id, uomId: kg.id,
      hsnCode: '6006', defaultAllowance: 0, isActive: true,
      variants: [
        { variantName: `Black Jersey ${S}`, isActive: true, attributes: {} },
        { variantName: `White Jersey ${S}`, isActive: true, attributes: {} },
      ],
    });
    expect(status, JSON.stringify(fItem).slice(0, 300)).toBeLessThan(300);
    fabric = { catId: fCat.id, cat: fCat.name, subId: fSub.id, sub: fSub.name, typeId: fType.id, type: fType.name, item: fItem };

    const attrName = `Shade${S}`;
    shadeKey = attrName.toLowerCase(); // one word → lower case, as Item Master keys it
    const { data: attr } = await api.post('/attribute-configs', { attributeName: attrName, dataType: 'string' });
    const { data: sCat } = await api.post('/categories', categoryPayload({ name: `E2E Trims Var ${S}` }));
    const { data: sSub } = await api.post('/sub-categories', subCategoryPayload(sCat.id, { name: `E2E Labels Var ${S}` }));
    const { data: sType } = await api.post('/item-types', {
      name: `E2E Woven Label ${S}`, subCategoryId: sSub.id, attributeIds: [attr.id], uomIds: [kg.id],
    });
    const { data: sItem } = await api.post('/items', {
      categoryId: sCat.id, subCategoryId: sSub.id, itemTypeId: sType.id, uomId: kg.id,
      hsnCode: '5807', defaultAllowance: 0, isActive: true,
      variants: [{ variantName: `Label Jet Black ${S}`, isActive: true, attributes: { [shadeKey]: 'Black' } }],
    });
    shaded = {
      catId: sCat.id, cat: sCat.name, subId: sSub.id, sub: sSub.name, typeId: sType.id, type: sType.name, attrId: attr.id, item: sItem,
    };
  });

  test.afterAll(async () => { await api?.dispose(); });

  test.beforeEach(async ({ page }) => {
    await ensureSessionActive(page);
    page.on('pageerror', (err) => console.log(`[browser:pageerror] ${err.message}`));
  });

  test('Picking a combination that has an item loads nothing: Cancel keeps the new item, without its Item Type', async ({ page }) => {
    let written = false;
    page.on('request', (r) => { if (['PUT', 'POST'].includes(r.method()) && /\/items(\/\d+)?$/.test(r.url())) written = true; });
    await openChain(page, fabric, { hsnCode: '60063200' });

    const dialog = existingDialog(page);
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText(fabric.item.itemCode);
    await expect(dialog).toContainText(`2 variants: Black Jersey ${S}, White Jersey ${S}`);
    await expect(dialog).toContainText('The HSN Code you typed for the new item will be replaced');
    const modal = itemModal(page);
    await expect(modal.locator('.ant-modal-title')).toHaveText('Add Item');

    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toBeHidden();
    await expect(modal.locator('.ant-modal-title')).toHaveText('Add Item');
    await expect(modal.locator('.ant-select:has(#itemTypeId)')).not.toContainText(fabric.type);
    await expect(modal.locator('.ant-select:has(#subCategoryId)')).toContainText(fabric.sub);
    await expect(modal.locator('#hsnCode')).toHaveValue('60063200');
    await expect(modal.getByText(/Item Variants/)).toHaveCount(0);
    expect(written).toBe(false);
  });

  test('Create a separate item: another Item Type is chosen and saved as a new item', async ({ page }) => {
    const { data: free } = await api.post('/item-types', {
      name: `E2E Interlock Var ${S}`, subCategoryId: shaded.subId, attributeIds: [], uomIds: [kg.id],
    });
    await openChain(page, shaded, { hsnCode: '5807' });
    await existingDialog(page).getByRole('button', { name: 'Create a separate item under another Item Type' }).click();
    await expect(existingDialog(page)).toBeHidden();

    const modal = itemModal(page);
    await expect(modal.locator('.ant-modal-title')).toHaveText('Add Item');
    await pick(page, 'itemTypeId', free.name);
    await pick(page, 'uomId', kg.symbol);
    await modal.locator('#defaultAllowance').fill('2');
    await expect(existingDialog(page)).toHaveCount(0);
    const [resp] = await Promise.all([
      page.waitForResponse((r) => r.url().endsWith('/items') && r.request().method() === 'POST'),
      modal.getByRole('button', { name: /Save/ }).click(),
    ]);
    expect(resp.status()).toBeLessThan(300);
    const created = await resp.json();
    expect(created.id).not.toBe(shaded.item.id);
    expect(created.itemTypeId).toBe(free.id);
  });

  test('Edit the existing item: it opens in full, with its variants', async ({ page }) => {
    await openChain(page, fabric);
    await existingDialog(page).getByRole('button', { name: 'Edit the existing item' }).click();
    const modal = itemModal(page);
    await expect(modal.locator('.ant-modal-title')).toHaveText(`Edit Item - ${fabric.item.itemCode}`);
    await expect(modal.getByText('Item Variants (2)')).toBeVisible();
    await expect(modal.getByText(`Black Jersey ${S}`).first()).toBeVisible();
    await expect(modal.getByText(`White Jersey ${S}`).first()).toBeVisible();
    await expect(modal.locator('#hsnCode')).toHaveValue('6006');
    await expect(modal.locator('#hsnCode')).toBeEnabled(); // nothing uses it yet
  });

  test('Add a new variant: the item opens on a blank variant, its own details locked, and saves', async ({ page }) => {
    await openChain(page, fabric);
    await existingDialog(page).getByRole('button', { name: 'Add a new variant to it' }).click();
    const modal = itemModal(page);
    await expect(modal.locator('.ant-modal-title')).toHaveText(`Add Variant - ${fabric.item.itemCode}`);
    await expect(modal.getByText('Item Variants (3)')).toBeVisible();
    await expect(modal.locator('#hsnCode')).toBeDisabled();
    await expect(modal.locator('input[name="variantName"]')).toHaveValue('');
    await expect(modal.locator('input[name="variantName"]')).toBeFocused();

    await modal.locator('input[name="variantName"]').fill(`Charcoal Jersey ${S}`);
    const [resp] = await Promise.all([
      page.waitForResponse((r) => r.url().endsWith(`/items/${fabric.item.id}`) && r.request().method() === 'PUT'),
      modal.getByRole('button', { name: /Update/ }).click(),
    ]);
    expect(resp.status()).toBe(200);
    const saved = await resp.json();
    expect(saved.variants.map((v) => v.variantName).sort()).toEqual(
      [`Black Jersey ${S}`, `Charcoal Jersey ${S}`, `White Jersey ${S}`],
    );
    expect(saved.hsnCode).toBe('6006');
    await expect(modal).toBeHidden();

    // The next Add Item starts clean, not in the mode this one ended in
    await page.getByRole('button', { name: /Add Item/i }).first().click();
    await expect(modal.locator('.ant-modal-title')).toHaveText('Add Item');
  });

  test('A variant name the item already has is refused', async ({ page }) => {
    await openChain(page, fabric);
    await existingDialog(page).getByRole('button', { name: 'Edit the existing item' }).click();
    const modal = itemModal(page);
    await expect(modal.getByText('Item Variants (3)')).toBeVisible();

    let putSent = false;
    page.on('request', (r) => { if (r.method() === 'PUT' && r.url().endsWith(`/items/${fabric.item.id}`)) putSent = true; });
    await modal.getByRole('button', { name: /Add Variant/i }).click();
    await modal.locator('input[name="variantName"]').fill(`  black jersey ${S} `);
    await modal.getByRole('button', { name: /Update/ }).click();

    await expect(page.locator('.ant-message-notice').filter({ hasText: /Duplicate variant name/ })).toBeVisible();
    expect(putSent).toBe(false);
    await expect(modal).toBeVisible();
  });

  test('find-or-create reuses what exists by name, and never attaches by attributes silently', async () => {
    const base = { categoryId: fabric.catId, uomId: kg.id, defaultAllowance: 0 };

    // The same name in another case and spacing → the existing variant.
    const byName = await api.post('/items/find-or-create', {
      ...base, clientRef: 'name', subCategoryId: fabric.subId, itemTypeId: fabric.typeId,
      variant: { variantName: `  WHITE jersey ${S}`, attributes: {} },
    });
    expect(byName.status).toBe(200);
    expect(byName.data.variantCreated).toBe(false);
    expect(byName.data.matchedBy).toBe('NAME');
    expect(byName.data.notice).toContain(fabric.item.itemCode);
    expect(byName.data.variant.variantName).toBe(`White Jersey ${S}`);

    // Near-identical classifier names ("…-s", other case) → the existing sub-category and item type.
    const byClassifier = await api.post('/items/find-or-create', {
      ...base, clientRef: 'classifier',
      newSubCategoryName: `${fabric.sub.toUpperCase()}-s`,
      newItemType: { name: `${fabric.type}-s`, attributeIds: [shaded.attrId], uomIds: [] },
      variant: { variantName: `Black Jersey ${S}`, attributes: {} },
    });
    expect(byClassifier.status, JSON.stringify(byClassifier.data).slice(0, 300)).toBe(200);
    expect(byClassifier.data.classifiersCreated).toEqual([]);
    expect(byClassifier.data.item.id).toBe(fabric.item.id);
    expect(byClassifier.data.variantCreated).toBe(false);

    // The same attribute values under another name → refused, naming the existing variant; confirmed
    // with useExistingVariantId → that variant; another value → a new one.
    const shadedBase = {
      categoryId: shaded.catId, subCategoryId: shaded.subId, itemTypeId: shaded.typeId, uomId: kg.id, defaultAllowance: 0,
    };
    const twin = shaded.item.variants.find((v) => v.variantName === `Label Jet Black ${S}`);
    const sameShadeBody = {
      ...shadedBase, clientRef: 'same', variant: { variantName: `Black Woven Label ${S}`, attributes: { [shadeKey]: ' black ' } },
    };
    const sameShade = await api.post('/items/find-or-create', sameShadeBody);
    expect(sameShade.status).toBe(409);
    expect(sameShade.data.error).toBe('VARIANT_ATTRIBUTE_TWIN');
    expect(sameShade.data.existingVariantId).toBe(twin.id);
    expect(sameShade.data.message).toContain(`Label Jet Black ${S}`);
    expect(sameShade.data.message).toContain(twin.variantCode);

    const confirmed = await api.post('/items/find-or-create', { ...sameShadeBody, useExistingVariantId: twin.id });
    expect(confirmed.status).toBe(200);
    expect(confirmed.data.variantCreated).toBe(false);
    expect(confirmed.data.matchedBy).toBe('ATTRIBUTES');
    expect(confirmed.data.variant.variantName).toBe(`Label Jet Black ${S}`);

    // The caller showed the user another item → refused, nothing saved.
    const otherItem = await api.post('/items/find-or-create', {
      ...shadedBase, clientRef: 'other', expectedItemId: fabric.item.id,
      variant: { variantName: `Label Teal ${S}`, attributes: { [shadeKey]: 'Teal' } },
    });
    expect(otherItem.status).toBe(409);
    expect(otherItem.data.error).toBe('EXPECTED_ITEM_MISMATCH');
    expect(otherItem.data.message).toContain(shaded.item.itemCode);

    const newShade = await api.post('/items/find-or-create', {
      ...shadedBase, clientRef: 'new', variant: { variantName: `Label Navy ${S}`, attributes: { [shadeKey]: 'Navy' } },
    });
    expect(newShade.status).toBe(201);
    expect(newShade.data.variantCreated).toBe(true);
    expect(newShade.data.itemCreated).toBe(false);
    expect(newShade.data.matchedBy).toBe('NONE');
    expect(newShade.data.notice).toContain('not a new item');
    expect(newShade.data.item.id).toBe(shaded.item.id);

    // Still one item per combination.
    const { data: items } = await api.get('/items/search', {
      categoryId: fabric.catId, subCategoryId: fabric.subId, itemTypeId: fabric.typeId, size: 10,
    });
    expect((items.content || items).length).toBe(1);
  });
});
