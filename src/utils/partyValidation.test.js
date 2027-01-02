/**
 * Party name rule of the Supplier master.
 *   npx vitest run src/utils/partyValidation.test.js
 */
import { describe, test, expect } from 'vitest';
import { PARTY_NAME_REGEX } from './partyValidation';

describe('PARTY_NAME_REGEX', () => {
  test.each([
    'K.P.R. Mill Ltd',
    'Sri Murugan Textiles & Co',
    'ABC Fabrics (P) Ltd',
    '3M India',
    "O'Neil Trims",
    'Annai Exports, Tiruppur',
    'Fabric-House / Unit 2',
    'Plain Name',
  ])('accepts %s', (name) => {
    expect(PARTY_NAME_REGEX.test(name)).toBe(true);
  });

  test.each([
    '',
    '   ',
    '...',
    '& - /',
    'Name@Mail',
    'Name; DROP',
    'Fabrics #1',
  ])('refuses %j', (name) => {
    expect(PARTY_NAME_REGEX.test(name)).toBe(false);
  });
});
