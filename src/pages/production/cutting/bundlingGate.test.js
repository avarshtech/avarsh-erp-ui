// Node-only: the TMB gate of the Generate Bundles drawer (BR-FR-06-07, finding U259) - the bundling preview's
// answer when it gives one, else the lays judged against the Cut PO's own checks, as before.
//   npx vitest run src/pages/production/cutting/bundlingGate.test.js
import { describe, test, expect } from 'vitest';
import { bundlingTmbGate, previewAnswersTmb } from './bundlingGate';

const REPORT = { cutPo: { id: 7 }, lays: [{ layAuditId: 1, layRef: 'LAY-001' }, { layAuditId: 2, layRef: 'LAY-002' }] };
const PASSED_ONE = [{ id: 10, layAuditId: 1, status: 'PASSED' }];
const REASON = 'Bundles cannot be generated yet: every cut lay must pass its Top-Middle-Bottom check before its '
  + 'pieces are bundled (BR-FR-06-07). Waiting on LAY-002 (no check).';

describe('previewAnswersTmb', () => {
  test("the API's preview since U259 answers, an empty list included; an older one's does not", () => {
    expect(previewAnswersTmb({ rows: [], laysAwaitingTmb: [] })).toBe(true);
    expect(previewAnswersTmb({ rows: [] })).toBe(false);
    expect(previewAnswersTmb(null)).toBe(false);
  });
});

describe('bundlingTmbGate', () => {
  test("the preview's reason blocks the run and is what the drawer shows", () => {
    const gate = bundlingTmbGate({
      cutPoId: 7, preview: { laysAwaitingTmb: ['LAY-002'], blockedReason: REASON }, report: null, checks: undefined,
    });
    expect(gate).toMatchObject({ blocked: true, reason: REASON, awaiting: ['LAY-002'], fromPreview: true });
  });

  test("the preview decides even where the Cut PO's own checks would hold the run (the newest 200 missed a pass)", () => {
    const gate = bundlingTmbGate({
      cutPoId: 7, preview: { laysAwaitingTmb: [], blockedReason: null }, report: REPORT, checks: PASSED_ONE,
    });
    expect(gate).toMatchObject({ blocked: false, reason: null, awaiting: [] });
  });

  test('lays named without a reason (the server only reports them) do not block', () => {
    const gate = bundlingTmbGate({ cutPoId: 7, preview: { laysAwaitingTmb: ['LAY-002'] }, report: null });
    expect(gate).toMatchObject({ blocked: false, reason: null, awaiting: ['LAY-002'] });
  });

  test('while the preview is out the run waits, whatever the checks say', () => {
    expect(bundlingTmbGate({ cutPoId: 7, preview: undefined, report: REPORT, checks: [] }))
      .toMatchObject({ blocked: true, awaiting: null, reason: null });
  });

  test("an older API's preview: the lays are judged against the Cut PO's own checks, as before", () => {
    const gate = bundlingTmbGate({ cutPoId: 7, preview: { rows: [] }, report: REPORT, checks: PASSED_ONE });
    expect(gate).toMatchObject({ blocked: true, reason: null, awaiting: ['LAY-002'], fromPreview: false });
    const passed = [...PASSED_ONE, { id: 11, layAuditId: 2, status: 'PASSED' }];
    expect(bundlingTmbGate({ cutPoId: 7, preview: { rows: [] }, report: REPORT, checks: passed }))
      .toMatchObject({ blocked: false, awaiting: [] });
  });

  test('a failed preview falls back too; checks not read yet, or another Cut PO\'s report, wait', () => {
    expect(bundlingTmbGate({ cutPoId: 7, preview: null, report: REPORT, checks: PASSED_ONE }).awaiting)
      .toEqual(['LAY-002']);
    expect(bundlingTmbGate({ cutPoId: 7, preview: null, report: REPORT, checks: undefined }))
      .toMatchObject({ blocked: true, awaiting: null });
    expect(bundlingTmbGate({ cutPoId: 8, preview: null, report: REPORT, checks: [] }))
      .toMatchObject({ blocked: true, awaiting: null });
  });

  test('checks that could not be read block the run and say so', () => {
    expect(bundlingTmbGate({ cutPoId: 7, preview: { rows: [] }, report: REPORT, checks: null }))
      .toMatchObject({ blocked: true, unreadable: true, awaiting: null });
  });

  test('no Cut PO picked: nothing to hold', () => {
    expect(bundlingTmbGate({ cutPoId: null })).toMatchObject({ blocked: false, awaiting: [] });
  });
});
