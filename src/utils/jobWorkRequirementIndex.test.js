import { describe, expect, it } from 'vitest';
import { requirementIndex } from './jobWorkRequirementIndex';
import { liveCell } from './cutPanelPoCalc';
import { gpoLiveCell } from './garmentProcessPoCalc';
import { cellId, gprCell, REQUIREMENT_SOURCE } from './jobWorkAllocation';

const cprCell = (line, size, figures) => ({ cellId: cellId(REQUIREMENT_SOURCE.CPR, 7, line, size), ...figures });

describe('requirementIndex (a requirement of the PO context, indexed once)', () => {
  const req = {
    usage: { cells: [cprCell('A', 'M', { required: 10 }), cprCell('A', 'M', { required: 99 }), cprCell('B', 'L', { required: 5 })] },
    doc: { lines: [{ key: 'A', sequenceNo: 1 }, { key: 'B', sequenceNo: 2 }] },
  };

  it('finds cells by cellId and lines by key, the first entry winning as Array.find did', () => {
    const ix = requirementIndex(req);
    expect(ix.cells.get(cellId(REQUIREMENT_SOURCE.CPR, 7, 'A', 'M')).required).toBe(10);
    expect(ix.lines.get('B').sequenceNo).toBe(2);
    expect(ix.cells.get('missing')).toBeUndefined();
  });

  it('builds the index once per requirement object', () => {
    expect(requirementIndex(req)).toBe(requirementIndex(req));
    expect(requirementIndex({ ...req })).not.toBe(requirementIndex(req));
  });
});

describe('liveCell (Cut Panel PO line → its requirement cell now)', () => {
  const state = {
    7: {
      usage: { cells: [cprCell('A', 'M', { required: 10, allocated: 4 })] },
      doc: { lines: [{ key: 'A', sequenceNo: 3 }] },
    },
  };

  it('answers the cell with the line’s sequence', () => {
    expect(liveCell({ cprId: 7, cprLineKey: 'A', size: 'M' }, state)).toEqual({
      cellId: cellId(REQUIREMENT_SOURCE.CPR, 7, 'A', 'M'), required: 10, allocated: 4, sequenceNo: 3,
    });
  });

  it('answers null for a requirement, line or size that is not there', () => {
    expect(liveCell({ cprId: 8, cprLineKey: 'A', size: 'M' }, state)).toBeNull();
    expect(liveCell({ cprId: 7, cprLineKey: 'Z', size: 'M' }, state)).toBeNull();
    expect(liveCell({ cprId: 7, cprLineKey: 'A', size: 'XL' }, state)).toBeNull();
  });
});

describe('gpoLiveCell (Garment Process PO line → its requirement cell now)', () => {
  const id = cellId(REQUIREMENT_SOURCE.GPR, 3, 'P1', gprCell('Navy', 'M'));
  const state = {
    3: {
      usage: { cells: [{ cellId: id, required: 50, allocated: 20 }] },
      doc: { lines: [{ key: 'P1', seqNo: 2, processName: 'Washing' }] },
    },
  };

  it('answers the cell with the line’s sequence and process', () => {
    expect(gpoLiveCell({ gprId: 3, gprLineKey: 'P1', color: 'Navy', size: 'M' }, state)).toEqual({
      cellId: id, required: 50, allocated: 20, seqNo: 2, processLabel: 'Washing',
    });
  });

  it('answers null for a colour or size that is not on the requirement', () => {
    expect(gpoLiveCell({ gprId: 3, gprLineKey: 'P1', color: 'Navy', size: 'XL' }, state)).toBeNull();
  });
});
