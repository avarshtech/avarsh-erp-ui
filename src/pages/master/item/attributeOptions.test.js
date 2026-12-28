/**
 * Dropdown and Multi-Select attribute options (U295): kept as the API keeps them, sent only to an API that keeps
 * them, and a variant's Multi-Select value read back into its options.
 *   npx vitest run src/pages/master/item/attributeOptions.test.js
 */
import { describe, test, expect } from 'vitest';
import {
  apiKeepsOptions, attributePayload, joinMultiValue, normaliseOptions, optionsByAttributeId, optionsProblem,
  splitMultiValue, takesOptions,
} from './attributeOptions';

describe('normaliseOptions', () => {
  test('trimmed, blanks dropped, each kept once ignoring case, in the order given (as the API keeps them)', () => {
    expect(normaliseOptions(['  Cotton ', '', 'Polyester', 'cotton', '   ', 'Linen', 'POLYESTER']))
      .toEqual(['Cotton', 'Polyester', 'Linen']);
  });

  test('no options is none', () => {
    expect(normaliseOptions(null)).toEqual([]);
    expect(normaliseOptions(undefined)).toEqual([]);
  });
});

describe('optionsProblem', () => {
  test('at most 200 options, counted once each', () => {
    const many = Array.from({ length: 201 }, (_, i) => `Option ${i}`);
    expect(optionsProblem(many)).toBe('An attribute has at most 200 options.');
    expect(optionsProblem(many.slice(0, 200))).toBeNull();
    expect(optionsProblem([...many.slice(0, 200), 'option 0'])).toBeNull();
  });

  test('each option up to 100 characters, once trimmed', () => {
    expect(optionsProblem(['x'.repeat(101)])).toBe('An attribute option is at most 100 characters.');
    expect(optionsProblem([`  ${'x'.repeat(100)}  `])).toBeNull();
  });
});

describe('apiKeepsOptions', () => {
  test('a list whose records carry the options field, even as null, comes from an API that keeps them', () => {
    expect(apiKeepsOptions([{ id: 1, attributeName: 'GSM', dataType: 'number', options: null }])).toBe(true);
  });

  test("today's API sends no such field: Dropdown and Multi-Select stay off", () => {
    expect(apiKeepsOptions([{ id: 1, attributeName: 'GSM', dataType: 'number' }])).toBe(false);
    expect(apiKeepsOptions([])).toBe(false);
    expect(apiKeepsOptions(undefined)).toBe(false);
  });
});

describe('attributePayload', () => {
  test('a Dropdown or Multi-Select sends its options, as the API keeps them', () => {
    expect(attributePayload({ attributeName: 'Closure', dataType: 'select', options: [' Zip', 'Button', 'zip'] }, true))
      .toEqual({ attributeName: 'Closure', dataType: 'select', options: ['Zip', 'Button'] });
    expect(attributePayload({ attributeName: 'Trim', dataType: 'multiselect' }, true))
      .toEqual({ attributeName: 'Trim', dataType: 'multiselect', options: [] });
  });

  test('any other type sends none', () => {
    expect(attributePayload({ attributeName: 'GSM', dataType: 'number', options: ['left over'] }, true))
      .toEqual({ attributeName: 'GSM', dataType: 'number' });
  });

  test("an API without options gets today's body", () => {
    expect(attributePayload({ attributeName: 'Closure', dataType: 'select', options: ['Zip'] }, false))
      .toEqual({ attributeName: 'Closure', dataType: 'select' });
  });
});

describe('takesOptions', () => {
  test('Dropdown and Multi-Select, however the type is cased', () => {
    expect(['select', 'multiselect', ' Select '].map(takesOptions)).toEqual([true, true, true]);
    expect(['string', 'number', 'boolean', 'date', '', null].map(takesOptions)).toEqual([false, false, false, false, false, false]);
  });
});

describe('optionsByAttributeId', () => {
  test("each attribute's options by id; one without any has none", () => {
    const byId = optionsByAttributeId([{ id: 4, options: ['S', 'M'] }, { id: 5, options: null }, { id: 6 }]);
    expect(byId.get(4)).toEqual(['S', 'M']);
    expect(byId.get(5)).toEqual([]);
    expect(byId.get(6)).toEqual([]);
    expect(byId.get(7)).toBeUndefined();
  });
});

describe('Multi-Select values', () => {
  const OPTIONS = ['Zip', 'Button', '60% Cotton, 40% Poly'];

  test('kept as one string, the picks joined with ", "', () => {
    expect(joinMultiValue(['Zip', 'Button'])).toBe('Zip, Button');
    expect(joinMultiValue([])).toBe('');
  });

  test("in the options' order whatever order they were picked in, so the same picks read the same", () => {
    expect(joinMultiValue(['Button', 'Zip'], OPTIONS)).toBe('Zip, Button');
    expect(joinMultiValue(['Hook', 'Button', 'Zip'], OPTIONS)).toBe('Zip, Button, Hook');
  });

  test('read back into the options picked, an option holding a comma kept whole', () => {
    expect(splitMultiValue('Zip, Button', OPTIONS)).toEqual(['Zip', 'Button']);
    expect(splitMultiValue(joinMultiValue(['60% Cotton, 40% Poly', 'Zip']), OPTIONS)).toEqual(['60% Cotton, 40% Poly', 'Zip']);
  });

  test('text typed before the attribute had options is split at its commas', () => {
    expect(splitMultiValue('Velcro,  Snap ,', OPTIONS)).toEqual(['Velcro', 'Snap']);
    expect(splitMultiValue('Hook', OPTIONS)).toEqual(['Hook']);
  });

  test('no value is no picks', () => {
    expect(splitMultiValue('', OPTIONS)).toEqual([]);
    expect(splitMultiValue(undefined, OPTIONS)).toEqual([]);
    expect(splitMultiValue(['Zip', 'zip'], OPTIONS)).toEqual(['Zip']);
  });
});
