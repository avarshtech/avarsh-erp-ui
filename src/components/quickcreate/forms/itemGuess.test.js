import { describe, expect, it } from 'vitest';
import { attributeKey, guessAttributes, guessClassifiers } from './itemGuess';

const type = (id, name, extra = {}) => ({ id, name, ...extra });

const trims = {
  name: 'Trims',
  subCategories: [
    { id: 1, name: 'TESTMUSE20261218Packing', itemTypes: [type(11, 'TESTMUSE20261218PolybagType')] },
    { id: 2, name: 'Packing', itemTypes: [type(21, 'Polybag'), type(22, 'Carton'), type(23, 'Carton Box', { isActive: false })] },
    { id: 3, name: 'Woven', itemTypes: [type(31, 'Main Label'), type(32, 'Size Label')] },
    { id: 4, name: 'Printed', itemTypes: [type(41, 'Label')] },
    { id: 5, name: 'Sewing', itemTypes: [type(51, 'Thread')] },
  ],
};

const fabric = {
  name: 'Fabric',
  subCategories: [
    { id: 6, name: 'Knitted', itemTypes: [type(61, 'Single Jersey'), type(62, 'Jersey'), type(63, 'Rib 1x1')] },
    { id: 7, name: 'Woven', itemTypes: [type(71, 'Poplin')] },
  ],
};

describe('guessClassifiers', () => {
  it('guesses nothing from words shared only in passing (test, muse, a date)', () => {
    expect(guessClassifiers(trims, 'TEST-MUSE-20261218 Carton Brown')?.type?.id).toBe(22);
    expect(guessClassifiers(trims, 'TEST MUSE 20261218 polybag type thing')?.sub?.id).not.toBe(1);
    expect(guessClassifiers(fabric, 'TEST-MUSE-20261218 Interlock 220 GSM')).toBeNull();
  });

  it('never puts a carton on the polybag type that only shares a word with it', () => {
    const guess = guessClassifiers(trims, 'TEST-MUSE-20261218 Carton');
    expect(guess.type.name).toBe('Carton');
    expect(guess.sub.name).toBe('Packing');
  });

  it('takes a type only when every word of its name is in the text', () => {
    expect(guessClassifiers(fabric, '180 GSM single jersey black')?.type?.id).toBe(61);
    // "Main Label" needs "main" too; "label" alone names only the Printed sub-category's Label
    expect(guessClassifiers(trims, 'label black')?.type?.id).toBe(41);
    expect(guessClassifiers(trims, 'main label woven')?.type?.id).toBe(31);
  });

  it('keeps to a sub-category the text names, guessing it alone when none of its types is named', () => {
    const guess = guessClassifiers(trims, 'woven label black');
    expect(guess.sub.id).toBe(3);
    expect(guess.type).toBeNull();
  });

  it('prefers the longer full name, and the type whose sub-category is named too', () => {
    expect(guessClassifiers(fabric, 'single jersey')?.type?.name).toBe('Single Jersey');
    expect(guessClassifiers(fabric, 'jersey navy')?.type?.name).toBe('Jersey');
    expect(guessClassifiers(fabric, 'Rib 1x1 black')?.type?.id).toBe(63);
  });

  it('reads a plural as the singular name', () => {
    expect(guessClassifiers(trims, 'sewing threads black 40s/2')?.type?.id).toBe(51);
  });

  it('skips an inactive type', () => {
    expect(guessClassifiers(trims, 'carton box 5 ply')?.type?.id).toBe(22);
  });

  it('guesses a sub-category alone when only it is named in full', () => {
    const guess = guessClassifiers(fabric, 'knitted interlock 220');
    expect(guess.sub.id).toBe(6);
    expect(guess.type).toBeNull();
  });

  it('guesses nothing when two types in different sub-categories are named equally', () => {
    const tie = {
      subCategories: [
        { id: 1, name: 'Cotton', itemTypes: [type(11, 'Thread')] },
        { id: 2, name: 'Polyester', itemTypes: [type(21, 'Thread')] },
      ],
    };
    expect(guessClassifiers(tie, 'thread black')).toBeNull();
    expect(guessClassifiers(tie, 'polyester thread black')?.sub?.id).toBe(2);
  });

  it('keeps the shared sub-category when two of its types tie', () => {
    const tie = { subCategories: [{ id: 1, name: 'Elastic', itemTypes: [type(11, 'Flat Tape'), type(12, 'Tape Flat')] }] };
    const guess = guessClassifiers(tie, 'flat tape 20mm');
    expect(guess.sub.id).toBe(1);
    expect(guess.type).toBeNull();
  });

  it('handles a missing category or empty text', () => {
    expect(guessClassifiers(undefined, 'anything')).toBeNull();
    expect(guessClassifiers(fabric, '')).toBeNull();
  });
});

describe('guessAttributes', () => {
  it('reads the stated GSM and colour', () => {
    const attrs = [{ id: 1, attributeName: 'GSM' }, { id: 2, attributeName: 'Colour' }];
    expect(guessAttributes(attrs, '180 GSM single jersey black')).toEqual({ 1: '180', 2: 'Black' });
  });
});

describe('attributeKey', () => {
  it("follows Item Master's camel case", () => {
    expect(attributeKey('GSM')).toBe('gsm');
    expect(attributeKey('Fabric Type')).toBe('fabricType');
  });
});
