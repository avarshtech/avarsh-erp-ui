import { describe, expect, it } from 'vitest';
import { existingItemChoices, typedDetails, variantSummary } from './existingItemChoice';

const attributes = [{ id: 1, attributeName: 'Colour' }];
const withVariants = { id: 7, variants: [{ id: 1, variantName: 'Black' }] };
const bare = { id: 7, variants: [] };

describe('existingItemChoices: what a user may do with the item that already holds the combination', () => {
  it('offers editing and a new variant to a user who may update', () => {
    expect(existingItemChoices({ item: withVariants, attributes, canView: true, canUpdate: true })).toEqual({ open: 'edit', addVariant: true });
  });

  it('adds a variant by name to an item whose type has no attributes, but not to one with no variants at all', () => {
    expect(existingItemChoices({ item: withVariants, attributes: [], canUpdate: true }).addVariant).toBe(true);
    expect(existingItemChoices({ item: bare, attributes: [], canUpdate: true }).addVariant).toBe(false);
    expect(existingItemChoices({ item: bare, attributes, canUpdate: true }).addVariant).toBe(true);
  });

  it('only shows the item to a user who may add items but not update them, and nothing without view', () => {
    expect(existingItemChoices({ item: withVariants, attributes, canView: true, canUpdate: false })).toEqual({ open: 'view', addVariant: false });
    expect(existingItemChoices({ item: withVariants, attributes, canView: false, canUpdate: false })).toEqual({ open: null, addVariant: false });
  });
});

describe('typedDetails: what opening the existing item would replace', () => {
  it('names the details typed so far, a zero allowance included', () => {
    expect(typedDetails({ hsnCode: '6006', defaultAllowance: 0, description: '  ' })).toEqual(['HSN Code', 'Allowance']);
  });

  it('is empty when only the combination was chosen', () => {
    expect(typedDetails({ categoryId: '1', subCategoryId: '2', itemTypeId: '3' })).toEqual([]);
    expect(typedDetails()).toEqual([]);
  });
});

describe('variantSummary', () => {
  it('names the active variants and counts the ones not shown', () => {
    expect(variantSummary({ variants: [{ variantName: 'Black' }, { variantName: 'Old', isActive: false }] })).toBe('1 variant: Black');
    expect(variantSummary({ variants: ['A', 'B', 'C', 'D', 'E', 'F'].map((variantName) => ({ variantName })) }))
      .toBe('6 variants: A, B, C, D and 2 more');
    expect(variantSummary({})).toBe('No active variants');
  });
});
