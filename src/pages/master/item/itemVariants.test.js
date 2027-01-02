/**
 * Removing an Item Master variant tab.
 *   npx vitest run src/pages/master/item/itemVariants.test.js
 */
import { describe, test, expect } from 'vitest';
import { removeVariant } from './itemVariants';

describe('removeVariant', () => {
  test('dropping the first of two unsaved variants selects the one left, at its new place', () => {
    const { variants, activeIndex } = removeVariant([{ variantName: 'A' }, { variantName: 'B' }], 0);
    expect(variants).toEqual([{ variantName: 'B' }]);
    expect(activeIndex).toBe(0);
    expect(variants[activeIndex]).toBeDefined();
  });

  test('a saved variant is kept, marked inactive, and the first active one is selected', () => {
    const list = [{ id: 1, isActive: true }, { variantName: 'new' }, { id: 2 }];
    const { variants, activeIndex } = removeVariant(list, 0);
    expect(variants).toHaveLength(3);
    expect(variants[0]).toEqual({ id: 1, isActive: false });
    expect(activeIndex).toBe(1);
  });

  test('inactive variants before the removed one are skipped', () => {
    const list = [{ id: 1, isActive: false }, { variantName: 'x' }, { id: 3 }];
    const { variants, activeIndex } = removeVariant(list, 1);
    expect(variants).toEqual([{ id: 1, isActive: false }, { id: 3 }]);
    expect(activeIndex).toBe(1);
  });

  test('does not change the given list', () => {
    const list = [{ id: 1 }, { id: 2 }];
    removeVariant(list, 0);
    expect(list).toEqual([{ id: 1 }, { id: 2 }]);
  });

  test('an index past the end changes nothing', () => {
    const list = [{ id: 1 }];
    expect(removeVariant(list, 5)).toEqual({ variants: list, activeIndex: 0 });
  });
});
