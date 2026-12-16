// A value in an AI answer's table always reaches the page as text (U323).
//   npx vitest run src/pages/reports/aiCellText.test.js
import { describe, test, expect } from 'vitest';
import { aiCellText } from './aiCellText';

describe('aiCellText', () => {
  test('true and false show as words instead of a blank cell', () => {
    expect(aiCellText(true)).toBe('true');
    expect(aiCellText(false)).toBe('false');
  });

  test('a Postgres JSON column shows its JSON text instead of crashing the page', () => {
    expect(aiCellText({ type: 'jsonb', value: '{"po":["view"]}', null: false })).toBe('{"po":["view"]}');
    expect(aiCellText({ type: 'jsonb', value: null, null: true })).toBe('');
  });

  test('other objects and arrays show as JSON', () => {
    expect(aiCellText({ a: 1, b: 'x' })).toBe('{"a":1,"b":"x"}');
    expect(aiCellText(['S', 'M'])).toBe('["S","M"]');
    expect(aiCellText({ type: 'note', text: 'kept' })).toBe('{"type":"note","text":"kept"}');
  });

  test('text stays as it is', () => {
    expect(aiCellText('Zara (Inditex)')).toBe('Zara (Inditex)');
    expect(aiCellText('2026-10-12')).toBe('2026-10-12');
  });
});
