// Node-only: what the screens and the template preview print beside a shipment's own fields (decorateShipment).
//   npx vitest run src/services/expdoc/shipmentAdapter.test.js
import { describe, test, expect } from 'vitest';
import { decorateShipment } from './shipmentAdapter';
// Export Docs Phase 8, step D only: the function this one replaces. E deletes this import, and the comparison below,
// with expDocMockShipments.
import { decorate } from './expDocMockShipments';

/** Frozen all the way down, so code that changed the record it was given would fail here. */
const frozen = (value) => {
  Object.values(value).forEach((v) => { if (v && typeof v === 'object') frozen(v); });
  return Object.freeze(value);
};

const SHIPMENT = frozen({
  id: 5,
  shipmentNo: 'SHP/26-27/1005',
  status: 'OPEN',
  buyerId: 7,
  buyerName: 'JOMO BV',
  consignee: { name: 'JOMO BV', lines: ['Keizersgracht 1', 'Amsterdam'] },
  notify: { name: 'Rotterdam Forwarding BV', lines: ['Rotterdam'] },
  orders: [
    { orderId: 1, orderNo: 'SG/26-27/1042' },
    { orderId: 2, orderNo: null },
    { orderId: 3, orderNo: 'SG/26-27/1043' },
  ],
  containerNos: ['MSCU1234567', 'MSCU7654321'],
});

const BARE = frozen({ id: 6, shipmentNo: 'SHP/26-27/1006' });

describe('decorateShipment', () => {
  test('adds the order numbers and the container count to the record', () => {
    expect(decorateShipment(SHIPMENT)).toEqual({
      ...SHIPMENT,
      orderNos: ['SG/26-27/1042', 'SG/26-27/1043'],
      containerCount: 2,
    });
  });

  test('a record without consignee, notify party, orders or containers reads null, none and 0', () => {
    expect(decorateShipment(BARE)).toEqual({
      id: 6, shipmentNo: 'SHP/26-27/1006', consignee: null, notify: null, orderNos: [], containerCount: 0,
    });
  });

  test('is a copy: changing its fields, orders or containers leaves the record as it was', () => {
    const decorated = decorateShipment(SHIPMENT);
    decorated.status = 'CLOSED';
    decorated.orders.length = 0;
    decorated.containerNos.push('TGHU0000000');

    expect(SHIPMENT.status).toBe('OPEN');
    expect(SHIPMENT.orders).toHaveLength(3);
    expect(SHIPMENT.containerNos).toHaveLength(2);
  });

  test('no shipment stays no shipment', () => {
    expect(decorateShipment(null)).toBeNull();
    expect(decorateShipment(undefined)).toBeUndefined();
  });
});

describe('Export Docs Phase 8, step D only (E deletes this with expDocMockShipments)', () => {
  test.each([
    ['a full record', SHIPMENT],
    ['a bare record', BARE],
    ['no record', null],
  ])('%s: the same as the decorate it replaces', (_, shipment) => {
    expect(decorateShipment(shipment)).toStrictEqual(decorate(shipment));
  });
});
