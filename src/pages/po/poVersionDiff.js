/**
 * What changed between two submitted versions of a Supplier PO, as short lines for the version
 * history. Pure.
 *
 * `current` and `previous` are the API's versions ({ snapshot }: a PurchaseOrderDTO as it stood at
 * that submit). The header (supplier, PO and delivery dates, T&C, total, remarks) and each line are
 * compared. Lines are matched by id, which the form sends back on every save (U122); a version
 * whose lines carry no id is matched by position. Before, only the header and the line count were
 * compared, so a resubmit that swapped a line's variant read as unchanged (U213).
 */
import { formatAmount, formatCurrency } from '../../utils/formatters';
import { text, num, day } from './poResubmit';

const lineLabel = (line, index) =>
  line.variantCode || line.itemCode || line.variantName || line.itemName || `Line ${index + 1}`;

const qty = (v) => formatAmount(num(v));

/** Pairs each current line with its previous self (or null when new), and lists the lines dropped. */
const matchLines = (currentLines, previousLines) => {
  const byId = currentLines.every((l) => l?.id != null) && previousLines.every((l) => l?.id != null);
  if (!byId) {
    return {
      pairs: currentLines.map((line, i) => [line, previousLines[i] ?? null, i]),
      removed: previousLines.slice(currentLines.length),
    };
  }
  const previousById = new Map(previousLines.map((l) => [text(l.id), l]));
  const currentIds = new Set(currentLines.map((l) => text(l.id)));
  return {
    pairs: currentLines.map((line, i) => [line, previousById.get(text(line.id)) ?? null, i]),
    removed: previousLines.filter((l) => !currentIds.has(text(l.id))),
  };
};

const lineChanges = (currentLines, previousLines) => {
  const changes = [];
  const { pairs, removed } = matchLines(currentLines, previousLines);
  pairs.forEach(([cur, prev, i]) => {
    const label = lineLabel(cur, i);
    if (!prev) {
      changes.push(`Added ${label}`);
      return;
    }
    if (text(cur.variantId) !== text(prev.variantId) || text(cur.itemId) !== text(prev.itemId)) {
      changes.push(`Item: ${lineLabel(prev, i)} → ${label}`);
    }
    if (num(cur.quantity) !== num(prev.quantity)) changes.push(`${label}: qty ${qty(prev.quantity)} → ${qty(cur.quantity)}`);
    if (num(cur.unitPrice) !== num(prev.unitPrice)) {
      changes.push(`${label}: rate ${formatCurrency(num(prev.unitPrice))} → ${formatCurrency(num(cur.unitPrice))}`);
    }
  });
  removed.forEach((line) => changes.push(`Removed ${lineLabel(line, previousLines.indexOf(line))}`));
  return changes;
};

export const poVersionChanges = (current, previous) => {
  const cs = current?.snapshot;
  const ps = previous?.snapshot;
  if (!cs || !ps) return [];
  const changes = [];

  if (cs.supplierName !== ps.supplierName) changes.push(`Supplier: ${ps.supplierName} → ${cs.supplierName}`);
  if (day(cs.poDate) !== day(ps.poDate)) changes.push(`PO Date: ${day(ps.poDate) || '-'} → ${day(cs.poDate) || '-'}`);
  if (day(cs.deliveryDate) !== day(ps.deliveryDate)) {
    changes.push(`Delivery: ${day(ps.deliveryDate) || '-'} → ${day(cs.deliveryDate) || '-'}`);
  }
  if (String(cs.grandTotal) !== String(ps.grandTotal)) {
    changes.push(`Total: ${formatCurrency(ps.grandTotal)} → ${formatCurrency(cs.grandTotal)}`);
  }

  const curLines = cs.lineItems || [];
  const prevLines = ps.lineItems || [];
  if (curLines.length !== prevLines.length) changes.push(`Items: ${prevLines.length} → ${curLines.length}`);
  changes.push(...lineChanges(curLines, prevLines));

  if (text(cs.termsConditionsId) !== text(ps.termsConditionsId)) {
    changes.push(`T&C: ${ps.termsConditionsTitle || '-'} → ${cs.termsConditionsTitle || '-'}`);
  }
  if (cs.remarks !== ps.remarks) changes.push('Remarks updated');

  return changes;
};
