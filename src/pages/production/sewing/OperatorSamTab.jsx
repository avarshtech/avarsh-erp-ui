import { useCallback, useEffect, useMemo, useState } from 'react';
import { App, Button, Card, Segmented, Table, Space, Tag } from 'antd';
import EmptyState from '../../../components/EmptyState';
import { ActionButton } from '../../../components/buttons';
import useSewingMasters from '../../../hooks/useSewingMasters';
import { hasPermission } from '../../../utils/permissions';
import {
  getOperators, getSamValues, getIncentives, getOrders,
} from '../../../services/production/sewingService';
import SkillMatrixHeatmap from './SkillMatrixHeatmap';
import SewingStatusTag from './SewingStatusTag';
import OperatorDrawer from './OperatorDrawer';
import SamSheetDrawer from './SamSheetDrawer';
import { toastUnlessHandled } from '../../../utils/apiError';

/**
 * PRD 5.1 / 5.2 / 5.3 — operator skills, SAM masters and incentive computation. Operators are enrolled and their
 * skills kept here, and each style's SAM sheet is written here, so the hourly grid has operators to book and
 * "Load from SAM Sheet" has a sheet to load.
 */
const OperatorSamTab = () => {
  const { message } = App.useApp();
  const [view, setView] = useState('Skill Matrix');
  const [operators, setOperators] = useState([]);
  const [samValues, setSamValues] = useState([]);
  const [incentives, setIncentives] = useState([]);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [operatorDrawer, setOperatorDrawer] = useState({ open: false, operator: null });
  const [samDrawer, setSamDrawer] = useState({ open: false, sheet: null });
  const { incentiveSlabs, threshold, labelOf } = useSewingMasters();
  const canAdd = hasPermission('production-sewing', 'add');
  const canUpdate = hasPermission('production-sewing', 'update');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [ops, sam, inc, ord] = await Promise.all([getOperators(), getSamValues(), getIncentives(), getOrders()]);
      setOperators(ops); setSamValues(sam); setIncentives(inc); setOrders(ord || []);
    } catch (e) { toastUnlessHandled(message, e, 'Failed to load operator data'); } finally { setLoading(false); }
  }, [message]);

  useEffect(() => { load(); }, [load]);

  // A new sheet is for a style on a sewing order that has none yet.
  const newSheetStyles = useMemo(() => {
    const sheeted = new Set(samValues.map((s) => s.styleNo));
    return [...new Set(orders.map((o) => o.styleNo).filter((s) => s && !sheeted.has(s)))]
      .sort().map((s) => ({ value: s, label: s }));
  }, [orders, samValues]);

  const enrolledEmployeeIds = useMemo(() => new Set(operators.map((o) => o.employeeId)), [operators]);

  const openSheet = useCallback((styleNo) => {
    setSamDrawer({ open: true, sheet: samValues.find((s) => s.styleNo === styleNo) || null });
  }, [samValues]);

  const samRows = useMemo(() => samValues.flatMap((s) => s.operations.map((o, i) => ({
    key: `${s.styleNo}-${i}`, styleNo: s.styleNo, source: s.source, approvedBy: s.approvedBy, ...o,
    totalSam: s.totalSam, isFirst: i === 0, span: s.operations.length,
  }))), [samValues]);

  const samColumns = useMemo(() => [
    {
      title: 'Style', dataIndex: 'styleNo', width: 130, onCell: (r) => ({ rowSpan: r.isFirst ? r.span : 0 }),
      render: (v) => (canUpdate
        ? <Button type="link" size="small" style={{ padding: 0, fontWeight: 600 }} onClick={() => openSheet(v)}>{v}</Button>
        : <strong>{v}</strong>),
    },
    { title: 'Operation', dataIndex: 'operation', width: 170 },
    { title: 'Machine', dataIndex: 'machine', width: 100, align: 'center', render: (v) => <Tag>{v}</Tag> },
    { title: 'SAM (min)', dataIndex: 'sam', width: 90, align: 'right' },
    { title: 'Garment SAM', dataIndex: 'totalSam', width: 110, align: 'right', onCell: (r) => ({ rowSpan: r.isFirst ? r.span : 0 }), render: (v) => <strong>{v}</strong> },
    { title: 'Source', dataIndex: 'source', width: 140, onCell: (r) => ({ rowSpan: r.isFirst ? r.span : 0 }), render: (v) => (v ? <Tag color="blue">{labelOf('SAM_SOURCE', v)}</Tag> : '—') },
    { title: 'Approved By', dataIndex: 'approvedBy', width: 150, onCell: (r) => ({ rowSpan: r.isFirst ? r.span : 0 }) },
  ], [labelOf, canUpdate, openSheet]);

  const incentiveColumns = useMemo(() => [
    { title: 'Date', dataIndex: 'date', width: 110 },
    { title: 'Line', dataIndex: 'line', width: 90, align: 'center' },
    { title: 'Operator', dataIndex: 'operator', width: 150 },
    { title: 'Output (pcs)', dataIndex: 'output', width: 100, align: 'right' },
    { title: 'Operation', dataIndex: 'operation', width: 150, ellipsis: true, render: (v) => v || '—' },
    { title: 'Efficiency', dataIndex: 'efficiencyPct', width: 100, align: 'center', render: (v) => `${v}%` },
    { title: 'Slab', dataIndex: 'slab', width: 130, align: 'center', render: (v) => v || <span style={{ color: 'var(--text-secondary)' }}>Below base</span> },
    { title: 'Gross ₹', dataIndex: 'gross', width: 90, align: 'right' },
    {
      title: 'DHU Deduction ₹', dataIndex: 'dhuDeduction', width: 130, align: 'right',
      render: (v, r) => (Number(v) ? <span style={{ color: 'var(--error-color)' }}>−{v} <span style={{ color: 'var(--text-secondary)' }}>(DHU {r.lineDhuPct}%)</span></span> : 0),
    },
    { title: 'Net ₹ / day', dataIndex: 'net', width: 100, align: 'right', render: (v) => <strong>{v}</strong> },
  ], []);

  return (
    <Card loading={loading}>
      <Space style={{ marginBottom: 16, justifyContent: 'space-between', width: '100%' }} wrap>
        <Segmented options={['Skill Matrix', 'SAM Values', 'Incentives']} value={view} onChange={setView} />
        {view === 'Skill Matrix' && canAdd && (
          <ActionButton action="create" text="Enrol Operator" onClick={() => setOperatorDrawer({ open: true, operator: null })} />
        )}
        {view === 'SAM Values' && canAdd && (
          <ActionButton action="create" text="New SAM Sheet" onClick={() => setSamDrawer({ open: true, sheet: null })} />
        )}
        {view === 'Incentives' && (
          <span style={{ color: 'var(--text-secondary)' }}>
            Slabs: {incentiveSlabs.map((s) => `${s.name} → ₹${s.amount}`).join('  ·  ')}
            &nbsp;| DHU &gt; {threshold('DHU_THRESHOLD_PCT', 5)}% deducts {threshold('INCENTIVE_DHU_DEDUCT_PCT', 20)}%
          </span>
        )}
      </Space>
      {view === 'Skill Matrix' && <SkillMatrixHeatmap operators={operators} />}
      {view === 'SAM Values' && (
        <Table rowKey="key" size="small" columns={samColumns} dataSource={samRows} pagination={false} scroll={{ x: 900 }}
          locale={{ emptyText: <EmptyState title="No SAM values" description="Maintain SAM per style and operation" /> }} />
      )}
      {view === 'Incentives' && (
        <Table rowKey={(r) => `${r.date}-${r.lineId}-${r.operatorId}-${r.operation}`} size="small" columns={incentiveColumns} dataSource={incentives}
          pagination={false} scroll={{ x: 950 }}
          locale={{ emptyText: <EmptyState title="No incentive data" description="Incentives compute from hourly production" /> }} />
      )}
      {view === 'Skill Matrix' && (
        <Space style={{ marginTop: 12 }} wrap>
          <span style={{ color: 'var(--text-secondary)' }}>Operator status:</span>
          {operators.map((o) => (
            <Space key={o.id} size={4}>
              {canUpdate
                ? <Button type="link" size="small" style={{ padding: 0 }} onClick={() => setOperatorDrawer({ open: true, operator: o })}>{o.code}</Button>
                : <span>{o.code}</span>}
              <SewingStatusTag status={o.status} />
            </Space>
          ))}
        </Space>
      )}
      <OperatorDrawer open={operatorDrawer.open} operator={operatorDrawer.operator} enrolledEmployeeIds={enrolledEmployeeIds}
        onClose={() => setOperatorDrawer({ open: false, operator: null })}
        onSaved={() => { setOperatorDrawer({ open: false, operator: null }); load(); }} />
      <SamSheetDrawer open={samDrawer.open} sheet={samDrawer.sheet} styleOptions={newSheetStyles}
        onClose={() => setSamDrawer({ open: false, sheet: null })}
        onSaved={() => { setSamDrawer({ open: false, sheet: null }); load(); }} />
    </Card>
  );
};

export default OperatorSamTab;
