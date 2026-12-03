// Node-only: what the HS code picker offers (Export Docs Phase 7) — the master's codes in its order, the code a field
// holds kept among them, and the option that adds a whole 8-digit code the master lacks, disabled without the right.
//   npx vitest run src/components/hscode/hsCodeOptions.test.js
import { describe, test, expect } from 'vitest';
import {
  hsCodeOptions, hsOptionOf, codeToAdd, ADD_OPTION, ADD_HINT,
} from './hsCodeOptions';

const ROWS = [
  { id: 1, code: '61051000', description: 'Men\'s shirts, knitted, of cotton', active: true },
  { id: 2, code: '61059000', description: null, active: true },
];

describe('the codes offered', () => {
  test('are the answer\'s, in its order: the code shows in the field, the description beside it in the list', () => {
    expect(hsCodeOptions(ROWS)).toEqual([
      { value: '61051000', label: '61051000', description: 'Men\'s shirts, knitted, of cotton' },
      { value: '61059000', label: '61059000', description: '' },
    ]);
    expect(hsOptionOf(ROWS[0]).label).toBe('61051000');
  });

  test('the code a field holds stays among them, first, when the answer lacks it (retired, or from before the master)', () => {
    expect(hsCodeOptions(ROWS, { value: '61091000' }).map((o) => o.value)).toEqual(['61091000', '61051000', '61059000']);
    expect(hsCodeOptions(ROWS, { value: '61059000' }).map((o) => o.value)).toEqual(['61051000', '61059000']);
    expect(hsCodeOptions([], { value: '6109' })).toEqual([{ value: '6109', label: '6109', description: '' }]);
  });

  test('no answer yet and nothing held: nothing offered', () => {
    expect(hsCodeOptions(null)).toEqual([]);
  });
});

describe('adding a code', () => {
  test('only a whole 8-digit code can be added, spaces ignored', () => {
    expect(codeToAdd('6109 1000')).toBe('61091000');
    expect(codeToAdd('6109')).toBe('');
    expect(codeToAdd('610910001')).toBe('');
    expect(codeToAdd('shirts')).toBe('');
    expect(codeToAdd(undefined)).toBe('');
  });

  test('a code the answer lacks is offered last, to add', () => {
    const last = hsCodeOptions(ROWS, { addable: '61091000', canAdd: true }).at(-1);
    expect(last).toEqual({
      value: ADD_OPTION, label: '+ Add 61091000 to the HS master', code: '61091000', disabled: false, title: undefined,
    });
  });

  test('without the right it is still shown, disabled, naming the right to ask for', () => {
    expect(hsCodeOptions(ROWS, { addable: '61091000' }).at(-1)).toMatchObject({ disabled: true, title: ADD_HINT });
  });

  test('a code the master already has is never offered to add', () => {
    expect(hsCodeOptions(ROWS, { addable: '61051000', canAdd: true }).some((o) => o.value === ADD_OPTION)).toBe(false);
  });
});
