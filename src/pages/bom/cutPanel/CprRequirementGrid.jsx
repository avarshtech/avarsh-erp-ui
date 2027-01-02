import { memo, useCallback, useLayoutEffect, useMemo, useState } from 'react';
import { Card, Table, Typography } from 'antd';
import EmptyState from '../../../components/EmptyState';
import { cprTotals, needsReason } from '../../../utils/cutPanelCalc';
import { gridScroll } from '../../../utils/gridScroll';
import { buildGridColumns } from './cprGridColumns';
import { buildGridRows } from './cprGridRows';
import { LineStoreContext, createLineStore, gridStructureKey, useLiveLines, useStableUntil } from './cprLiveLines';
import CprGridToolbar from './CprGridToolbar';
import CprFabricPanelSummary from './CprFabricPanelSummary';
import { formatCount } from '../../../utils/formatters';

const { Text } = Typography;

// The table is memoised and handed the same props while only line values change, so a keystroke
// re-renders the edited line's cells and the totals row, not the table (U054, cprLiveLines).
const GridTable = memo(Table);
const rowStyle = (r) => ({ style: r.type === 'group' ? { background: 'var(--bg-secondary, #fafafa)' } : undefined });
const checkboxProps = (r) => ({ disabled: r.type !== 'line', name: `select-${r.key}` });
const lineOnlyCheckbox = (checked, r, i, node) => (r.type === 'line' ? node : null);
const GRID_LOCALE = { emptyText: <EmptyState title="No requirement lines yet" description="Pick a fabric, colours, panels and processes above, then Add to Grid." /> };

/** The totals row: every size and the whole CPR, from the lines as they are now. */
const CprTotalsRow = ({ sizes, offset }) => {
  const lines = useLiveLines();
  const totals = useMemo(() => cprTotals(lines, sizes), [lines, sizes]);
  return (
    <Table.Summary.Row>
      <Table.Summary.Cell index={0} colSpan={4 + offset}><strong>Total cut panel requirement</strong></Table.Summary.Cell>
      {sizes.map((s, i) => (
        <Table.Summary.Cell key={s} index={4 + offset + i} align="right"><strong>{formatCount(totals.bySize[s])}</strong></Table.Summary.Cell>
      ))}
      <Table.Summary.Cell index={4 + offset + sizes.length} align="right"><strong>{formatCount(totals.totalQty)}</strong></Table.Summary.Cell>
      <Table.Summary.Cell index={5 + offset + sizes.length} colSpan={2} />
    </Table.Summary.Row>
  );
};

/**
 * Section 3 — Cut Panel Requirement grid (PRD §8.3). Size columns come from the order's
 * size set, never hard-coded; a totals row sums every size and the whole CPR. A long grid
 * scrolls inside a viewport-high body (utils/gridScroll) with the header and the totals row
 * pinned, and Panel and Process frozen on the left while the sizes scroll sideways.
 */
const CprRequirementGrid = memo(function CprRequirementGrid({ doc, order, editable, handlers }) {
  const [collapsed, setCollapsed] = useState(() => new Set());
  const [selectedKeys, setSelectedKeys] = useState([]);

  const toggleGroup = useCallback((gk) => setCollapsed((prev) => {
    const next = new Set(prev);
    if (next.has(gk)) next.delete(gk); else next.add(gk);
    return next;
  }), []);

  // Rows follow the grid's structure; each cell follows its own line in the store.
  const [lineStore] = useState(() => createLineStore(doc.lines));
  useLayoutEffect(() => { lineStore.publish(doc.lines); }, [lineStore, doc.lines]);
  const structuralLines = useStableUntil(doc.lines, gridStructureKey(doc.lines));
  const rows = useMemo(() => buildGridRows(structuralLines, order, doc.orderAllowancePct, collapsed), [structuralLines, order, doc.orderAllowancePct, collapsed]);
  const lineKeys = useMemo(() => rows.filter((r) => r.type === 'line').map((r) => r.key), [rows]);
  // A removed line leaves the selection here (the row's delete button bypasses onChange).
  const selected = useMemo(() => {
    const live = new Set(doc.lines.map((l) => l.key));
    const kept = selectedKeys.filter((k) => live.has(k));
    return kept.length === selectedKeys.length ? selectedKeys : kept;
  }, [selectedKeys, doc.lines]);

  /** Enter in a size cell: the next editable size on the row, then on the rows below (N/A cells have no input). */
  const focusNext = useCallback((key, idx) => {
    for (let r = lineKeys.indexOf(key), i = idx + 1; r >= 0 && r < lineKeys.length; r += 1, i = 0) {
      for (; i < order.sizes.length; i += 1) {
        const input = document.getElementById(`cpr-qty-${lineKeys[r]}-${i}`);
        if (input) { input.focus(); return; }
      }
    }
  }, [order.sizes.length, lineKeys]);

  const columns = useMemo(() => buildGridColumns({
    order, editable, orderAllowancePct: doc.orderAllowancePct, collapsed, focusNext, handlers: { ...handlers, toggleGroup },
  }), [order, editable, doc.orderAllowancePct, collapsed, focusNext, handlers, toggleGroup]);

  const deviating = useMemo(() => doc.lines.filter((l) => needsReason(l, doc.orderAllowancePct)), [doc.lines, doc.orderAllowancePct]);
  const offset = editable ? 1 : 0; // selection column
  const scroll = useMemo(() => gridScroll(760 + order.sizes.length * 90, rows.length), [order.sizes.length, rows.length]);
  const rowSelection = useMemo(() => (editable ? {
    selectedRowKeys: selected,
    onChange: (keys) => setSelectedKeys(keys.filter((k) => lineKeys.includes(k))),
    getCheckboxProps: checkboxProps,
    renderCell: lineOnlyCheckbox,
  } : undefined), [editable, selected, lineKeys]);
  const hasLines = doc.lines.length > 0;
  const summary = useCallback(() => (hasLines ? (
    <Table.Summary fixed={scroll.y ? 'bottom' : false}>
      <CprTotalsRow sizes={order.sizes} offset={offset} />
    </Table.Summary>
  ) : null), [hasLines, scroll.y, order.sizes, offset]);

  return (
    <Card title="Cut Panel Requirement" size="small" style={{ marginBottom: 16 }} extra={<Text type="secondary">{doc.lines.length} line(s)</Text>}>
      <CprFabricPanelSummary lines={doc.lines} />
      {editable && doc.lines.length > 0 && (
        <CprGridToolbar
          defaultAllowance={doc.orderAllowancePct}
          overriddenCount={doc.lines.filter((l) => l.isManualOverride).length}
          selectedCount={selected.length}
          deviation={{ count: deviating.length, withReason: deviating.filter((l) => l.varianceReason?.trim()).length }}
          onRecalcAll={handlers.onRecalcAll}
          onApplyAllowance={handlers.onApplyAllowance}
          onApplyReason={handlers.onApplyReason}
          onRemoveSelected={() => { handlers.onRemoveMany(selected); setSelectedKeys([]); }}
        />
      )}
      <LineStoreContext.Provider value={lineStore}>
        <GridTable
          size="small"
          bordered
          rowKey="key"
          columns={columns}
          dataSource={rows}
          pagination={false}
          scroll={scroll}
          onRow={rowStyle}
          rowSelection={rowSelection}
          locale={GRID_LOCALE}
          summary={summary}
        />
      </LineStoreContext.Provider>
    </Card>
  );
});

export default CprRequirementGrid;
