import { colourKey } from '../../../services/expdoc/expDocMockCommon';

/**
 * The buyer's EANs on an order (Export Docs Phase 3a), as the EANs window edits them: one per colour row and size.
 * The server (EanRules) is the authority and checks everything again on save; this marks the same mistakes, in the
 * same words, as they are typed.
 *
 * A grid is one block per order line: its PO, destination, sizes, and colour rows. Values are what the user typed,
 * keyed `values[colorRowId][size]`; a cell key is `${colorRowId}|${size}`.
 */

export const EXCEL = 'Excel turned this into a number: format the EAN column as text and copy it again.';

const PO_RULE = 'a PO has one EAN per colour and size.';
const ITEM_RULE = 'an EAN stands for one colour and size.';

/** The EAN as it is kept: spaces dropped anywhere; '' when blank. */
export const normaliseGtin = (raw) => String(raw ?? '').replace(/\s+/g, '');

/** The GS1 mod-10 check digit of the data digits: from the right they weigh 3, 1, 3, ... */
export const checkDigit = (data) => {
  let sum = 0;
  let three = true;
  for (let i = data.length - 1; i >= 0; i -= 1) {
    const digit = Number(data[i]);
    sum += three ? digit * 3 : digit;
    three = !three;
  }
  return (10 - (sum % 10)) % 10;
};

/** What is wrong with one normalised EAN on its own, or null: a printable UPC-A (12 digits) or EAN-13 (13). */
export const gtinError = (ean) => {
  if (!ean) return null;
  if (/^\d+(\.\d+)?[eE][+-]?\d+$/.test(ean)) return EXCEL;
  if (!/^\d+$/.test(ean)) return `${ean} is not an EAN: an EAN has digits only.`;
  if (ean.length !== 12 && ean.length !== 13) {
    return `${ean} has ${ean.length} digits: only 12-digit (UPC-A) and 13-digit (EAN-13) codes can be printed on stickers for now.`;
  }
  const expected = checkDigit(ean.slice(0, -1));
  if (Number(ean.at(-1)) !== expected) {
    return `The check digit of ${ean} is wrong: a code starting ${ean.slice(0, -1)} ends in ${expected}.`;
  }
  return null;
};

export const cellKey = (colorRowId, size) => `${colorRowId}|${size}`;

const trimmed = (text) => String(text ?? '').trim();

/** "PO 4501 · Hamburg", "no PO" without one: the server's wording. */
export const poLabel = (buyerPoNo, destination) => {
  const po = trimmed(buyerPoNo);
  const place = trimmed(destination);
  const label = po ? `PO ${po}` : 'no PO';
  return place ? `${label} · ${place}` : label;
};

/** A line's sizes: those it prices, then any its colour rows give quantities for, as the order view lists them. */
const lineSizes = (line) => {
  const sizes = Object.keys(line.sizePrices || {});
  (line.colorRows || []).forEach((row) => Object.keys(row.quantities || {}).forEach((size) => {
    if (!sizes.includes(size)) sizes.push(size);
  }));
  return sizes;
};

/** The order as the window edits it, one block per line, in line order. */
export const gridOf = (order) => (order?.orderLines || []).map((line, index) => ({
  lineNo: index + 1,
  buyerPoNo: line.buyerPoNo || '',
  destination: line.destination || '',
  label: poLabel(line.buyerPoNo, line.destination),
  sizes: lineSizes(line),
  rows: (line.colorRows || []).map((row) => ({
    colorRowId: row.id,
    colorName: row.colorName || '',
    quantities: row.quantities || {},
  })),
}));

/** The values the window starts from: the order's EANs per colour row. */
export const valuesOf = (order) => {
  const out = {};
  (order?.orderLines || []).forEach((line) => (line.colorRows || []).forEach((row) => {
    out[row.id] = { ...(row.eans || {}) };
  }));
  return out;
};

/** A colour row's EANs as the server takes them: normalised, blanks left out. */
export const eansToSend = (rowValues = {}) => Object.fromEntries(Object.entries(rowValues)
  .map(([size, text]) => [size, normaliseGtin(text)])
  .filter(([, ean]) => ean));

const sameMap = (a = {}, b = {}) => {
  const left = Object.entries(a).sort();
  const right = Object.entries(b).sort();
  return left.length === right.length && left.every(([k, v], i) => right[i][0] === k && right[i][1] === v);
};

/** The colour rows whose EANs differ from the order's, as PUT /orders/{id}/eans lists them. */
export const changedColours = (order, values) => {
  const before = valuesOf(order);
  return Object.keys(values)
    .filter((id) => !sameMap(eansToSend(before[id]), eansToSend(values[id])))
    .map((id) => ({ colorRowId: Number(id), eans: eansToSend(values[id]) }));
};

const name = (row) => trimmed(row.colorName) || 'a colour without a name';
const place = (block, row, size) => `${name(row)} ${size} (${block.label})`;

/**
 * Every cell's first problem, keyed by cell: its shape, then the two order-wide rules. A clash marks both cells, as
 * the server's does.
 */
export const orderEanErrors = (grid, values) => {
  const out = {};
  const mark = (key, text) => { if (!out[key]) out[key] = text; };
  const byEan = new Map();
  const byPoItem = new Map();
  grid.forEach((block) => block.rows.forEach((row) => block.sizes.forEach((size) => {
    const ean = normaliseGtin(values[row.colorRowId]?.[size]);
    if (!ean) return;
    const key = cellKey(row.colorRowId, size);
    const shape = gtinError(ean);
    if (shape) {
      mark(key, shape);
      return;
    }
    const item = `${colourKey(row.colorName)}|${size}`;
    const here = { block, row, size, item, ean, key };
    const first = byEan.get(ean);
    if (!first) byEan.set(ean, here);
    else if (first.item !== item) {
      mark(key, `${ean} is also on ${place(first.block, first.row, first.size)}: ${ITEM_RULE}`);
      mark(first.key, `${ean} is also on ${place(block, row, size)}: ${ITEM_RULE}`);
    }
    const poItem = `${trimmed(block.buyerPoNo)}|${trimmed(block.destination)}|${item}`;
    const samePo = byPoItem.get(poItem);
    if (!samePo) byPoItem.set(poItem, here);
    else if (samePo.ean !== ean) {
      mark(key, `another ${name(row)} row on ${block.label} gives ${size} the EAN ${samePo.ean}: ${PO_RULE}`);
      mark(samePo.key, `another ${name(samePo.row)} row on ${block.label} gives ${size} the EAN ${ean}: ${PO_RULE}`);
    }
  })));
  return out;
};

/** The server's refusal (422 RULE_VIOLATION) as cell messages; a problem about a whole row marks each of its cells. */
export const serverErrorsOf = (error, grid) => {
  const errors = error?.response?.data?.errors;
  if (!Array.isArray(errors)) return {};
  const out = {};
  errors.forEach(({ colorRowId, size, message }) => {
    if (size != null) {
      out[cellKey(colorRowId, size)] = message;
      return;
    }
    grid.forEach((block) => {
      if (block.rows.some((row) => row.colorRowId === colorRowId)) {
        block.sizes.forEach((s) => { out[cellKey(colorRowId, s)] = message; });
      }
    });
  });
  return out;
};

/** A spreadsheet block: rows on newlines, cells on tabs; the newline Excel ends a copy with is dropped. */
export const parseClipboard = (text) => {
  const lines = String(text ?? '').replace(/\r\n?/g, '\n').split('\n');
  if (lines.length > 1 && lines.at(-1) === '') lines.pop();
  return lines.map((line) => line.split('\t'));
};

/**
 * Where a pasted block goes in one line's table. A block of three columns whose middle one names the line's sizes is
 * a list (Colour, Size, EAN) and is placed by colour and size; a header row is skipped. Anything else fills from the
 * focused cell, right across the sizes and down the colour rows. Cells that fit nowhere are listed, never dropped
 * without a word.
 */
export const placePaste = (block, anchor, cells) => {
  const changes = [];
  const unplaced = [];
  const sizeRows = cells.filter((row) => row.length === 3 && block.sizes.includes(trimmed(row[1])));
  const isList = cells.every((row) => row.length === 3) && sizeRows.length > 0 && sizeRows.length >= cells.length - 1;
  if (isList) {
    cells.forEach((row, index) => {
      const [colour, size, ean] = row.map(trimmed);
      if (!block.sizes.includes(size)) {
        if (index > 0 || sizeRows.length === cells.length) unplaced.push(`${colour} ${size}: not a size of this line`);
        return;
      }
      const target = block.rows.find((r) => colourKey(r.colorName) === colourKey(colour));
      if (!target) unplaced.push(`${colour} ${size}: no ${colour} row on this line`);
      else changes.push({ colorRowId: target.colorRowId, size, value: ean });
    });
    return { changes, unplaced };
  }
  let outside = 0;
  cells.forEach((row, r) => row.forEach((value, c) => {
    const target = block.rows[anchor.rowIndex + r];
    const size = block.sizes[anchor.sizeIndex + c];
    if (!target || size === undefined) {
      if (trimmed(value)) outside += 1;
      return;
    }
    changes.push({ colorRowId: target.colorRowId, size, value: trimmed(value) });
  }));
  if (outside > 0) unplaced.push(`${outside} ${outside === 1 ? 'cell falls' : 'cells fall'} outside this line's colours and sizes`);
  return { changes, unplaced };
};

/** "Same as line N": each blank cell of `block` takes the EAN `from` gives its colour and size. */
export const fillBlanksFrom = (block, from, values) => {
  const changes = [];
  block.rows.forEach((row) => {
    const source = from.rows.find((r) => colourKey(r.colorName) === colourKey(row.colorName));
    if (!source) return;
    block.sizes.forEach((size) => {
      const theirs = normaliseGtin(values[source.colorRowId]?.[size]);
      if (theirs && !normaliseGtin(values[row.colorRowId]?.[size])) changes.push({ colorRowId: row.colorRowId, size, value: theirs });
    });
  });
  return changes;
};

/** How many ordered colour sizes (quantity above 0) have an EAN in `values`. */
export const countFilled = (grid, values) => {
  let filled = 0;
  let needed = 0;
  grid.forEach((block) => block.rows.forEach((row) => block.sizes.forEach((size) => {
    if (!(Number(row.quantities[size]) > 0)) return;
    needed += 1;
    if (normaliseGtin(values[row.colorRowId]?.[size])) filled += 1;
  })));
  return { filled, needed };
};

/** The same count for an order as it is saved: the order view's "EANs 24/32". */
export const eanCount = (order) => countFilled(gridOf(order), valuesOf(order));
