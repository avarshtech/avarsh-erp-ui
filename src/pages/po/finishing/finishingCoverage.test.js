import { describe, expect, it } from 'vitest';
import { coveringPos, isLiveFinishingPo, ordersOfPage } from './finishingCoverage';

const fpo = (id, orderId, status, ...processes) => ({
  id, orderId, orderNo: `ORD/${orderId}`, styleNo: 'ST', buyer: 'Next PLC', status,
  processes: processes.map((processName) => ({ processName })),
});

describe('finishing coverage (U153)', () => {
  it('does not count a Rejected or Cancelled Finishing PO as covering', () => {
    expect(isLiveFinishingPo(fpo(1, 1, 'REJECTED'))).toBe(false);
    expect(isLiveFinishingPo(fpo(1, 1, 'CANCELLED'))).toBe(false);
    expect(isLiveFinishingPo(fpo(1, 1, 'DRAFT'))).toBe(true);
    const fpos = [fpo(1, 1, 'REJECTED', 'IRONING'), fpo(2, 1, 'APPROVED', 'TRIMMING'), fpo(3, 1, 'PENDING_APPROVAL', 'IRONING')];
    expect(coveringPos(fpos, 'IRONING').map((f) => f.id)).toEqual([3]);
    expect(coveringPos(fpos, 'TRIMMING').map((f) => f.id)).toEqual([2]);
    expect(coveringPos(fpos, 'PACKING')).toEqual([]);
    expect(coveringPos(undefined, 'PACKING')).toEqual([]);
  });

  it('groups a page of Finishing POs by order, in the page\'s order', () => {
    const orders = ordersOfPage([fpo(5, 2, 'DRAFT'), fpo(4, 1, 'DRAFT'), fpo(3, 2, 'APPROVED')]);
    expect(orders.map((o) => [o.orderId, o.fpos.map((f) => f.id)])).toEqual([[2, [5, 3]], [1, [4]]]);
    expect(orders[0]).toMatchObject({ orderNo: 'ORD/2', styleNo: 'ST', buyer: 'Next PLC' });
  });
});
