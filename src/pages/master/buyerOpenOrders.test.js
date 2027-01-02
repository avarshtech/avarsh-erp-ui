// Node-only: a buyer is deactivated only when none of its orders is still open or in progress (owner
// decision on review U290). Completed and cancelled orders do not count; another buyer's orders that the
// name search also matched do not count.
//   npx vitest run src/pages/master/buyerOpenOrders.test.js
import {
  describe, test, expect, vi, beforeEach,
} from 'vitest';

const orders = vi.hoisted(() => ({ searchOrders: vi.fn() }));
vi.mock('../../services/orders/orderService', () => orders);

const { openOrdersOf, findOpenOrders, describeOrders } = await import('./buyerOpenOrders.js');

const row = (id, buyerId, status) => ({ id, orderNo: `SG/26-27/${1000 + id}`, buyerId, status });

beforeEach(() => vi.resetAllMocks());

describe('openOrdersOf', () => {
  test('every status but Completed and Cancelled holds the buyer', () => {
    const list = ['DRAFT', 'CONFIRMED', 'REFER_BACK_REQUESTED', 'REFERRED_BACK', 'CANCEL_REQUESTED', 'IN_PRODUCTION',
      'COMPLETED', 'CANCELLED'].map((s, i) => row(i + 1, 4, s));
    expect(openOrdersOf(list, 4).map((o) => o.status)).toEqual(
      ['DRAFT', 'CONFIRMED', 'REFER_BACK_REQUESTED', 'REFERRED_BACK', 'CANCEL_REQUESTED', 'IN_PRODUCTION'],
    );
  });

  test('only this buyer\'s orders count, matched by id whatever its type', () => {
    expect(openOrdersOf([row(1, 4, 'CONFIRMED'), row(2, 40, 'CONFIRMED'), row(3, '4', 'DRAFT')], 4).map((o) => o.id))
      .toEqual([1, 3]);
    expect(openOrdersOf(null, 4)).toEqual([]);
  });
});

describe('findOpenOrders', () => {
  test('searches by the buyer\'s name quietly and keeps the buyer\'s open orders', async () => {
    orders.searchOrders.mockResolvedValue({ content: [row(1, 4, 'COMPLETED'), row(2, 4, 'IN_PRODUCTION'), row(3, 9, 'DRAFT')] });
    const open = await findOpenOrders({ id: 4, name: 'H&M' });
    expect(open.map((o) => o.id)).toEqual([2]);
    expect(orders.searchOrders).toHaveBeenCalledWith(
      { search: 'H&M', size: 500, sort: 'id', direction: 'desc' },
      { silent: true },
    );
  });
});

describe('describeOrders', () => {
  test('names up to three orders, then counts the rest', () => {
    expect(describeOrders([row(1, 4, 'DRAFT')])).toBe('SG/26-27/1001');
    expect(describeOrders([1, 2, 3, 4, 5].map((i) => row(i, 4, 'DRAFT'))))
      .toBe('SG/26-27/1001, SG/26-27/1002, SG/26-27/1003 and 2 more');
  });
});
