// Node-only: the browser store Export Docs retired (Phases 1–8) stays retired. No file under src/, scripts/ or e2e/
// is named after one of its modules or imports one, and the storage keys it left in browsers are named only where
// they are removed (utils/retiredStorage.js and its test).
//   npx vitest run src/services/expdoc/expDocRetired.test.js
import { describe, test, expect } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { RETIRED_STORAGE_KEYS } from '../../utils/retiredStorage';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const SCANNED = ['src', 'scripts', 'e2e'];
const SOURCE = /\.(js|jsx|mjs|cjs)$/;

/**
 * The retired modules: the mocks, the store and its number helpers, every mirror of the server's records (shipments,
 * packing lists, invoices, sticker runs, Carton Packing entries), the shipment bridge, the documents client and the
 * environment flag.
 */
const RETIRED = new RegExp(`^(${[
  'expDocMock\\w*', 'expDocStore', 'expDocDocNumbers', 'expDoc\\w*Mirror', 'expDocShipmentBridge',
  'expDocDocumentApi', 'expDocEnv',
].join('|')})$`);

/** A path's module name: its last segment, without `.test` and without its extension. */
const moduleName = (p) => path.basename(p).replace(SOURCE, '').replace(/\.test$/, '');

const isRetired = (p) => RETIRED.test(moduleName(p));

/** Every module a source imports, re-exports, mocks or requires, static or dynamic. */
const SPECIFIER = new RegExp(`(?:${[
  '\\bfrom\\s*', '\\bimport\\s*\\(\\s*', '\\bimport\\s+', '\\bvi\\.(?:mock|doMock|unmock|importActual|importMock)\\(\\s*',
  '\\brequire\\(\\s*',
].join('|')})['"]([^'"]+)['"]`, 'g');
const specifiers = (text) => [...text.matchAll(SPECIFIER)].map((m) => m[1]);

const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  const full = path.join(dir, entry.name);
  if (entry.isDirectory()) return entry.name === 'node_modules' ? [] : walk(full);
  return SOURCE.test(entry.name) ? [full] : [];
});

/** This file names the retired modules to prove the guard finds them, so it is the one file not scanned for imports. */
const SELF = 'src/services/expdoc/expDocRetired.test.js';

const FILES = SCANNED.flatMap((dir) => walk(path.join(ROOT, dir)))
  .map((full) => ({ file: path.relative(ROOT, full).split(path.sep).join('/'), text: readFileSync(full, 'utf8') }));

/** Where a retired key may be named: the module that removes them, and its test. */
const KEY_OWNERS = new Set(['src/utils/retiredStorage.js', 'src/utils/retiredStorage.test.js']);

describe('the guard itself', () => {
  test('reads the whole tree: the app, the parity dumps and the e2e specs', () => {
    const files = FILES.map((f) => f.file);
    expect(files.length).toBeGreaterThan(400);
    expect(files).toEqual(expect.arrayContaining([
      SELF, 'src/services/expdoc/expDocService.js', 'src/utils/retiredStorage.js', 'scripts/expdoc-parity/validation.dump.js',
      'e2e/fixtures.js',
    ]));
  });

  test.each([
    ['./expDocMockData.js', true],
    ['../services/expdoc/expDocMockCommon', true],
    ['./expDocStore', true],
    ['./expDocDocNumbers.js', true],
    ['./expDocShipmentMirror.js', true],
    ['./expDocPlMirror', true],
    ['./expDocInvoiceMirror.js', true],
    ['./expDocPackingMirror', true],
    ['./expDocShipmentBridge', true],
    ['./expDocDocumentApi', true],
    ['../../utils/expDocEnv.js', true],
    ['src/services/expdoc/expDocStore.test.js', true],
    ['./expDocTemplateStore', false],
    ['./expDocSample', false],
    ['./expDocSampleEntries.js', false],
    ['./expDocStickerTemplates', false],
    ['./expDocReadAdapter', false],
  ])('%s is retired: %s', (p, retired) => {
    expect(isRetired(p)).toBe(retired);
  });

  test('finds an import in each of its forms', () => {
    const text = [
      "import { a } from './expDocStore';",
      "import './expDocEnv.js';",
      "const m = await import('./expDocMockSamples.js');",
      "vi.mock('./expDocShipmentMirror.js', () => ({}));",
      "vi.doMock('./expDocPlMirror.js', () => ({}));",
      "const d = await vi.importActual('./expDocDocNumbers.js');",
      "export { b } from './expDocDocumentApi';",
      "export * from './expDocShipmentBridge';",
      "const c = require('./expDocMockCommon');",
    ].join('\n');
    expect(specifiers(text).filter(isRetired)).toHaveLength(9);
  });
});

describe('the retired browser store', () => {
  test('no file is named after one of its modules', () => {
    expect(FILES.map((f) => f.file).filter(isRetired)).toEqual([]);
  });

  test('no file imports one of its modules', () => {
    const offenders = FILES.filter(({ file }) => file !== SELF)
      .flatMap(({ file, text }) => specifiers(text).filter(isRetired).map((s) => `${file} -> ${s}`));
    expect(offenders).toEqual([]);
  });

  test('its storage keys are named only where they are removed', () => {
    expect(RETIRED_STORAGE_KEYS.length).toBeGreaterThan(0);
    const offenders = FILES.filter(({ file }) => !KEY_OWNERS.has(file))
      .flatMap(({ file, text }) => RETIRED_STORAGE_KEYS.filter((key) => text.includes(key)).map((key) => `${file}: ${key}`));
    expect(offenders).toEqual([]);
  });
});
