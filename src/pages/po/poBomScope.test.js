import { describe, expect, it } from 'vitest';
import { itemOnBom, orderLabel, toBomScope, variantsOnBom } from './poBomScope';

const scope = toBomScope({ variantIds: [11, 12], itemIds: [1], ordersWithoutBom: ['ORD/2'] });
const fabric = { id: 1, itemCode: 'FAB-SJ-001' };
const navy = { id: 11 };
const black = { id: 12 };
const white = { id: 13 };

describe('poBomScope', () => {
  it('offers only the variants the orders\' BOMs use', () => {
    expect(variantsOnBom(fabric, [navy, black, white], scope, ['ORD/1'])).toEqual({
      variants: [navy, black], refusal: null,
    });
  });

  it('refuses an item none of whose variants is on the BOM, naming the item and the orders', () => {
    const { variants, refusal } = variantsOnBom(fabric, [white], scope, ['ORD/1', 'ORD/2']);
    expect(variants).toEqual([]);
    expect(refusal).toMatch(/^FAB-SJ-001 is not on the BOM of ORD\/1, ORD\/2\./);
  });

  it('says so when the orders\' BOMs list nothing yet', () => {
    const { refusal } = variantsOnBom(fabric, [white], toBomScope({ ordersWithoutBom: ['ORD/2'] }), ['ORD/2']);
    expect(refusal).toMatch(/^ORD\/2 has no BOM materials yet\./);
  });

  it('leaves an item with no active variant to the existing message, and offers everything without a scope', () => {
    expect(variantsOnBom(fabric, [], scope, ['ORD/1'])).toEqual({ variants: [], refusal: null });
    expect(variantsOnBom(fabric, [white], null, ['ORD/1'])).toEqual({ variants: [white], refusal: null });
  });

  it('greys out items that are on no BOM of the orders', () => {
    expect(itemOnBom(fabric, scope)).toBe(true);
    expect(itemOnBom({ id: 9 }, scope)).toBe(false);
    expect(itemOnBom({ id: 9 }, null)).toBe(true);
  });

  it('joins order numbers for a message', () => {
    expect(orderLabel(['ORD/1', null, 'ORD/2'])).toBe('ORD/1, ORD/2');
  });
});
