import { describe, expect, it } from 'vitest';
import {
  EXCEL, cellKey, changedColours, checkDigit, countFilled, eanCount, fillBlanksFrom, gridOf, gtinError,
  normaliseGtin, orderEanErrors, parseClipboard, placePaste, serverErrorsOf, valuesOf,
} from './orderEanModel';

const M_NAVY = '8712345001018';
const L_NAVY = '8712345001025';
const XL_NAVY = '8712345001032';
const S_RED = '8712345002015';

const order = () => ({
  id: 10,
  version: 3,
  orderNo: 'SG/26-27/1001',
  status: 'CONFIRMED',
  orderLines: [
    {
      id: 1, buyerPoNo: '4501', destination: 'Rotterdam', sizePrices: { S: 8.75, M: 8.75 },
      colorRows: [
        { id: 101, colorName: 'NAVY', quantities: { S: 10, M: 10, L: 0 }, eans: { M: M_NAVY } },
        { id: 102, colorName: 'Red', quantities: { S: 5, M: 0 } },
      ],
    },
    {
      id: 2, buyerPoNo: '4502', destination: '', sizePrices: { S: 8.75, M: 8.75 },
      colorRows: [{ id: 201, colorName: 'Navy', quantities: { S: 4, M: 4 } }],
    },
  ],
});

describe('one EAN on its own, worded as the server words it', () => {
  it('keeps UPC-A and EAN-13 codes with valid check digits, leading zeros and all', () => {
    expect(gtinError(M_NAVY)).toBeNull();
    expect(gtinError('036000291452')).toBeNull();
    expect(gtinError('0036000291452')).toBeNull();
    expect(normaliseGtin(' 0036000 291452 ')).toBe('0036000291452');
    expect(checkDigit('400638133393')).toBe(1);
  });

  it('names a wrong check digit, other lengths, letters and Excel number notation', () => {
    expect(gtinError('8712345001019')).toBe('The check digit of 8712345001019 is wrong: a code starting 871234500101 ends in 8.');
    expect(gtinError('96385074')).toBe('96385074 has 8 digits: only 12-digit (UPC-A) and 13-digit (EAN-13) codes can be printed on stickers for now.');
    expect(gtinError('87123450010A8')).toBe('87123450010A8 is not an EAN: an EAN has digits only.');
    expect(gtinError('8.71235E+12')).toBe(EXCEL);
    expect(gtinError('')).toBeNull();
  });
});

describe('the grid', () => {
  it('has one block per line: its PO, and its priced sizes, then the sizes only its quantities name', () => {
    const grid = gridOf(order());
    expect(grid.map((b) => b.label)).toEqual(['PO 4501 · Rotterdam', 'PO 4502']);
    expect(grid[0].sizes).toEqual(['S', 'M', 'L']);
    expect(grid[0].rows.map((r) => r.colorRowId)).toEqual([101, 102]);
    expect(valuesOf(order())[101]).toEqual({ M: M_NAVY });
  });

  it('sends only the colour rows that changed, their EANs normalised and blanks left out', () => {
    const values = valuesOf(order());
    expect(changedColours(order(), values)).toEqual([]);
    values[101] = { M: M_NAVY, S: '  ' };
    values[201] = { M: '8712345 001018' };
    expect(changedColours(order(), values)).toEqual([{ colorRowId: 201, eans: { M: M_NAVY } }]);
    values[101] = { M: '' };
    expect(changedColours(order(), values)).toContainEqual({ colorRowId: 101, eans: {} });
  });

  it('counts the ordered colour sizes that have an EAN', () => {
    expect(eanCount(order())).toEqual({ filled: 1, needed: 5 });
    const grid = gridOf(order());
    expect(countFilled(grid, { 101: { S: M_NAVY, M: L_NAVY }, 201: { S: XL_NAVY } })).toEqual({ filled: 3, needed: 5 });
  });
});

describe('the order-wide rules', () => {
  const grid = gridOf(order());

  it('one EAN stands for one colour and size: both cells of a clash are marked', () => {
    const errors = orderEanErrors(grid, { 101: { S: M_NAVY, M: M_NAVY } });
    expect(errors[cellKey(101, 'M')]).toBe(`${M_NAVY} is also on NAVY S (PO 4501 · Rotterdam): an EAN stands for one colour and size.`);
    expect(errors[cellKey(101, 'S')]).toBe(`${M_NAVY} is also on NAVY M (PO 4501 · Rotterdam): an EAN stands for one colour and size.`);
  });

  it('two POs may share a colour and size’s EAN, or give it different ones', () => {
    expect(orderEanErrors(grid, { 101: { M: M_NAVY }, 201: { M: M_NAVY } })).toEqual({});
    expect(orderEanErrors(grid, { 101: { M: M_NAVY }, 201: { M: L_NAVY } })).toEqual({});
  });

  it('one PO has one EAN per colour and size, colours compared as the packing lists compare them', () => {
    const twice = gridOf({
      orderLines: [{
        buyerPoNo: '4501', sizePrices: { M: 1 },
        colorRows: [{ id: 1, colorName: 'Classic Blue 19-4052', quantities: {} }, { id: 2, colorName: '19-4052', quantities: {} }],
      }],
    });
    const errors = orderEanErrors(twice, { 1: { M: M_NAVY }, 2: { M: XL_NAVY } });
    expect(errors[cellKey(2, 'M')]).toBe(`another 19-4052 row on PO 4501 gives M the EAN ${M_NAVY}: a PO has one EAN per colour and size.`);
    expect(errors[cellKey(1, 'M')]).toContain(`gives M the EAN ${XL_NAVY}`);
  });

  it('a malformed EAN is marked on its own cell only', () => {
    expect(orderEanErrors(grid, { 102: { S: '96385074' } })).toEqual({ [cellKey(102, 'S')]: expect.stringContaining('has 8 digits') });
  });

  it('the server’s refusal marks its cells, and a whole-row problem every cell of the row', () => {
    const refusal = { response: { data: { errors: [
      { colorRowId: 101, size: 'M', message: 'NAVY M: wrong' },
      { colorRowId: 102, size: null, message: 'Red: too many' },
    ] } } };
    const errors = serverErrorsOf(refusal, grid);
    expect(errors[cellKey(101, 'M')]).toBe('NAVY M: wrong');
    expect(['S', 'M', 'L'].map((s) => errors[cellKey(102, s)])).toEqual(['Red: too many', 'Red: too many', 'Red: too many']);
    expect(serverErrorsOf(new Error('offline'), grid)).toEqual({});
  });
});

describe('pasting from a spreadsheet', () => {
  const block = gridOf(order())[0];

  it('reads rows and tab-separated cells, without the newline Excel ends a copy with', () => {
    expect(parseClipboard('a\tb\r\nc\td\r\n')).toEqual([['a', 'b'], ['c', 'd']]);
  });

  it('fills a block from the cell it is pasted into, and counts what falls outside', () => {
    const { changes, unplaced } = placePaste(block, { rowIndex: 0, sizeIndex: 1 }, [[M_NAVY, L_NAVY, XL_NAVY], [S_RED]]);
    expect(changes).toEqual([
      { colorRowId: 101, size: 'M', value: M_NAVY },
      { colorRowId: 101, size: 'L', value: L_NAVY },
      { colorRowId: 102, size: 'M', value: S_RED },
    ]);
    expect(unplaced).toEqual(["1 cell falls outside this line's colours and sizes"]);
  });

  it('places a three-column list by colour and size, past its header, and lists what it cannot place', () => {
    const { changes, unplaced } = placePaste(block, { rowIndex: 1, sizeIndex: 2 }, [
      ['Colour', 'Size', 'EAN'],
      ['navy', 'S', XL_NAVY],
      ['Red', 'S', S_RED],
      ['Green', 'M', M_NAVY],
    ]);
    expect(changes).toEqual([
      { colorRowId: 101, size: 'S', value: XL_NAVY },
      { colorRowId: 102, size: 'S', value: S_RED },
    ]);
    expect(unplaced).toEqual(['Green M: no Green row on this line']);
  });
});

describe('same as another line', () => {
  it('fills only the blank cells, matched by colour', () => {
    const [first, second] = gridOf(order());
    const values = { 101: { S: S_RED, M: M_NAVY }, 201: { M: L_NAVY } };
    expect(fillBlanksFrom(second, first, values)).toEqual([{ colorRowId: 201, size: 'S', value: S_RED }]);
  });
});
