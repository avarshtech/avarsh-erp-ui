import { describe, it, expect } from 'vitest';
import { orderValidationErrors, savedOrderSubmitErrors } from './orderValidation';

const completeOrder = () => ({
  orderType: 'BULK',
  costingId: 'CST/25-26/1001',
  buyerId: 3,
  material: 'Knits',
  component: 'Single',
  paymentTermsId: 2,
  paymentDays: 30,
  fabricDescription: 'Single jersey 180 GSM',
  orderLines: [{
    buyerPoNo: 'PO-1',
    destination: 'Hamburg',
    dispatchDate: '2027-01-15',
    sizePresetId: 7,
    sizePrices: { M: 4.5, S: 4.5 },
    colorRows: [{ colorName: 'Navy', quantities: { S: 100, M: 120 } }],
  }],
});

describe('savedOrderSubmitErrors (the order view\'s Submit)', () => {
  it('passes a complete order', () => {
    expect(savedOrderSubmitErrors(completeOrder())).toEqual([]);
  });

  it('refuses a draft whose sizes have quantities but no price', () => {
    const order = completeOrder();
    order.orderLines[0].sizePrices = { S: 0, M: 0 };
    expect(savedOrderSubmitErrors(order)).toEqual([
      'Line #1: Price is missing for size "S" which has quantity entered',
      'Line #1: Price is missing for size "M" which has quantity entered',
    ]);
  });

  it('passes a size that is priced (apply to all sizes) but ordered none of', () => {
    const order = completeOrder();
    order.orderLines[0].sizePrices = { S: 4.5, M: 4.5, XXL: 4.5 };
    expect(savedOrderSubmitErrors(order)).toEqual([]);
  });

  it('refuses a draft with no size breakdown yet', () => {
    const order = completeOrder();
    order.orderLines[0].sizePresetId = null;
    expect(savedOrderSubmitErrors(order)).toEqual(['Line #1: Size preset is required']);
  });

  it('refuses duplicate buyer PO + destination lines', () => {
    const order = completeOrder();
    order.orderLines.push({ ...order.orderLines[0] });
    expect(savedOrderSubmitErrors(order)[0]).toMatch(/is duplicated/);
  });

  it('stops at missing header details before checking lines', () => {
    const order = completeOrder();
    order.fabricDescription = '';
    order.orderLines = [];
    expect(savedOrderSubmitErrors(order)).toEqual(['Fabric Description is required']);
  });
});

describe('orderValidationErrors (the order form)', () => {
  it('skips the size checks for a draft', () => {
    const header = { orderType: 'SAMPLE', costingId: 'CST/', buyerId: 1, material: 'Knits', component: 'Single', paymentTerms: 1, paymentDays: 10, fabricDescription: 'x' };
    const lines = [{ buyerPoNo: 'P', destination: 'D', dispatchDate: '2027-01-01', sizes: [], sizePrices: {}, colorRows: [] }];
    expect(orderValidationErrors(header, lines, false)).toEqual([]);
    expect(orderValidationErrors(header, lines, true)).toEqual(['Line #1: Size preset is required']);
  });

  it('refuses a costing ID the form has not verified, even with a buyer left from an earlier costing', () => {
    const header = { orderType: 'BULK', costingId: 'CST/26-27/1002', buyerId: 1, material: 'Knits', component: 'Single', paymentTerms: 1, paymentDays: 10, fabricDescription: 'x' };
    const unverified = 'Costing ID has not been verified — click outside the field or press Enter to look it up';
    expect(orderValidationErrors({ ...header, costingVerified: false }, [], false)).toEqual([unverified]);
    expect(orderValidationErrors({ ...header, costingVerified: true }, [], false)).toEqual(['At least one Order Line is required']);
    expect(orderValidationErrors(header, [], false)).toEqual(['At least one Order Line is required']);
    expect(orderValidationErrors({ ...header, buyerId: null, costingVerified: true }, [], false)).toEqual([unverified]);
  });

  it('needs two components for a Multiple order', () => {
    const header = { orderType: 'SAMPLE', costingId: '', buyerId: 1, material: 'Knits', component: 'Multiple', components: [{}], paymentTerms: 1, paymentDays: 10, fabricDescription: 'x' };
    expect(orderValidationErrors(header, [], false)).toEqual(['Please define at least 2 components for Multiple component type']);
  });
});
