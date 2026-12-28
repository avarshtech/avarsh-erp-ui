import { useCallback, useEffect, useMemo, useRef } from 'react';
import { Table, InputNumber, Tag, Typography, Alert } from 'antd';
import { numericInputProps } from '../../../utils/inputHelpers';
import EmptyState from '../../../components/EmptyState';
import { computeVariancePercent, getVarianceStatus, VARIANCE_THRESHOLD } from '../../../utils/productionConstants';
import { withCad } from './fabricCads';

const { Text } = Typography;

// Per-piece consumption is in the BOM's unit (Gms); totals are stated in the unit the
// stock is held in (Kg), so they compare with the Fabric Stock tab. r.plannedQty is the pieces the row is cut for:
// the PO's pieces of its colour on a colour's fabric line, else the PO's total (B3).
const total = (perPc, r) => ((perPc || 0) * (r.plannedQty || 0)) / (r.uomDivisor || 1);
const withUom = (value, uom) => (
  <>{value}{uom && <Text type="secondary" style={{ fontSize: 11, marginLeft: 4 }}>{uom}</Text>}</>
);

/**
 * BOM vs CAD consumption comparison (PRD §4.3). mode: 'editable' (Cutting PO — CAD entered/uploaded) or
 * 'view' (read-only). A work order inherits its cutting PO's consumption and has no comparison of its own.
 */
const ConsumptionComparisonPanel = ({ rows = [], mode = 'editable', onChange }) => {
  const cadEditable = mode === 'editable';
  // The rows and handler as last rendered, so a CAD edit always starts from the latest rows while the
  // columns below stay the same across keystrokes (U186)
  const latest = useRef({ rows, onChange });
  useEffect(() => { latest.current = { rows, onChange }; });
  const handleCad = useCallback((index, value) => {
    const { rows: current, onChange: notify } = latest.current;
    notify?.(withCad(current, index, value));
  }, []);

  const columns = useMemo(() => {
    // Every fabric row takes a CAD figure of its own (U127): the rib's and the collar's are saved by their BOM
    // line, so the variance, the requirement and the reservation read each line's own figure. The first row's is
    // the main fabric's, the PO's one figure: it also goes on the other rows of that item that have none of their
    // own - the body fabric in each colour (B3) - as the API applies it.
    return [
      { title: 'Fabric Item', key: 'item', width: 220,
        render: (_, r) => (<div><Text strong>{r.variantCode || r.itemCode}</Text><br /><Text type="secondary" style={{ fontSize: 12 }}>{r.variantName || r.itemName}</Text></div>) },
      { title: 'BOM /Pc', dataIndex: 'bomPerPc', width: 110, align: 'right', render: (v, r) => withUom((v || 0).toFixed(3), r.perPcUom) },
      { title: 'CAD /Pc', key: 'cad', width: 150, align: 'right',
        render: (_, r, index) => cadEditable
          ? <InputNumber size="small" name={`cadPerPc-${r.key}`} aria-label={`CAD per piece ${r.variantCode || r.itemCode}`} min={0} precision={3} value={r.cadPerPc} onChange={(v) => handleCad(index, v)} style={{ width: 110 }} suffix={r.perPcUom} {...numericInputProps} />
          : withUom((r.cadPerPc || 0).toFixed(3), r.perPcUom) },
      { title: 'Variance %', key: 'variance', width: 120, align: 'right',
        render: (_, r) => {
          const v = computeVariancePercent(r.cadPerPc, r.bomPerPc);
          const s = getVarianceStatus(v);
          return <Text style={{ color: s.textColor, fontWeight: 600 }}>{v >= 0 ? '+' : ''}{v.toFixed(2)}%</Text>;
        } },
      { title: 'Status', key: 'status', width: 150, align: 'center',
        render: (_, r) => {
          const s = getVarianceStatus(computeVariancePercent(r.cadPerPc, r.bomPerPc));
          return <Tag color={s.tagColor}>{s.label}</Tag>;
        } },
      { title: 'Total BOM', key: 'tbom', width: 130, align: 'right', render: (_, r) => withUom(total(r.bomPerPc, r).toFixed(2), r.reqUom) },
      { title: 'Total CAD', key: 'tcad', width: 130, align: 'right', render: (_, r) => withUom(<Text strong>{total(r.cadPerPc, r).toFixed(2)}</Text>, r.reqUom) },
    ];
  }, [cadEditable, handleCad]);

  const hasEscalation = rows.some((r) => Math.abs(computeVariancePercent(r.cadPerPc, r.bomPerPc)) > VARIANCE_THRESHOLD.YELLOW);

  return (
    <div>
      {hasEscalation && (
        <Alert
          type="error"
          showIcon
          style={{ marginBottom: 12 }}
          title="Consumption variance exceeds 5%"
          description="One or more fabric items have CAD consumption more than 5% off BOM. This requires escalation and Production Manager review — Merchandiser will be notified on submission (PRD §4.3 / §7.4)."
        />
      )}
      <Table
        rowKey="key"
        columns={columns}
        dataSource={rows}
        pagination={false}
        size="small"
        scroll={{ x: 900 }}
        locale={{ emptyText: <EmptyState title="No BOM items to compare" description="Select an order and BOM to see fabric consumption vs CAD" /> }}
      />
    </div>
  );
};

export default ConsumptionComparisonPanel;
