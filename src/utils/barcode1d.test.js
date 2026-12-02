import { describe, expect, it } from 'vitest';
import { barcodeSvg, gtin12AsEan13 } from './barcode1d';
import { lineContent } from './expDocStickerParts';
import { STICKER_LINE_KIND } from './expDocConstants';

const UPC_A = '036000291452';
const EAN_13 = '4006381333931';
const OPTS = { heightMm: 12, showText: true };

describe('a buyer’s UPC-A on an EAN-13 line (Phase 3a)', () => {
  it('becomes the EAN-13 of the same item: a leading 0, the check digit unchanged', () => {
    expect(gtin12AsEan13(UPC_A)).toBe(`0${UPC_A}`);
  });

  it('leaves 13 digits, other values, and 12 digits that are not a UPC-A as they are', () => {
    expect(gtin12AsEan13(EAN_13)).toBe(EAN_13);
    // A template's 12 data digits: its last digit is not the GTIN-12 check digit (that would be 5)
    expect(gtin12AsEan13('871234500101')).toBe('871234500101');
    expect(gtin12AsEan13('')).toBe('');
    expect(gtin12AsEan13(null)).toBeNull();
  });
});

describe('a sticker’s per-size EAN line', () => {
  const line = {
    kind: STICKER_LINE_KIND.BARCODE,
    binding: 'carton.eanBySize',
    barcode: { symbology: 'EAN13', perSize: true, heightMm: 12 },
  };

  it('prints a size’s UPC-A as its own code, not one with a check digit appended', () => {
    const own = barcodeSvg('EAN13', `0${UPC_A}`, OPTS);
    const appended = barcodeSvg('EAN13', UPC_A, OPTS);
    expect(own).not.toBe(appended);

    const { html } = lineContent(line, { carton: { sizes: ['M'], eanBySize: { M: UPC_A } } });
    expect(html).toContain(own);
    expect(html).not.toContain(appended);
    expect(html).not.toContain('Barcode unavailable');
  });

  it('prints an EAN-13 as it is', () => {
    const { html } = lineContent(line, { carton: { sizes: ['M'], eanBySize: { M: EAN_13 } } });
    expect(html).toContain(barcodeSvg('EAN13', EAN_13, OPTS));
  });
});
