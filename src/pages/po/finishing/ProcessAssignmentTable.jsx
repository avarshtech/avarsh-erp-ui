import { useCallback, useMemo } from 'react';
import { Table, Radio, Select, Typography, Tag } from 'antd';
import { FINISHING_PROCESSES, getProcessLabel } from '../../../utils/productionConstants';

const { Text } = Typography;
const NO_VENDORS = [];
const NOTHING_COVERED = {};

/**
 * Process assignment grid (PRD §6.7 step 2). Each of the 4 finishing processes
 * is set to In-house, Outsourced or Not needed; outsourced rows pick a vendor.
 * assignments: [{ processKey, mode: 'INHOUSE'|'OUTSOURCE'|'NONE', vendorId }].
 * covered: { processKey: finishingPoNo } for processes already on a live Finishing PO of the
 * order; those stay Not needed, as the server will not cover a process twice.
 */
const ProcessAssignmentTable = ({ assignments, onChange, vendors = NO_VENDORS, covered = NOTHING_COVERED }) => {
  const update = useCallback((key, patch) =>
    onChange(assignments.map((a) => (a.processKey === key ? { ...a, ...patch } : a))), [assignments, onChange]);
  const vendorOptions = useMemo(() => vendors.map((v) => ({ value: v.id, label: v.name })), [vendors]);

  // Rebuilt only when an assignment, the vendors or the covered processes change (U186)
  const columns = useMemo(() => [
    { title: 'Process', dataIndex: 'processKey', width: 280,
      render: (key) => {
        const p = FINISHING_PROCESSES.find((x) => x.key === key);
        return (
          <div>
            <Tag color="blue">{p?.sequence}</Tag>
            <Text strong>{getProcessLabel(key)}</Text>
            <div><Text type="secondary" style={{ fontSize: 12 }}>{p?.description}</Text></div>
          </div>
        );
      } },
    { title: 'Assigned To', key: 'mode', width: 330,
      render: (_, r) => (
        <>
          <Radio.Group
            name={`mode-${r.processKey}`}
            aria-label={`${getProcessLabel(r.processKey)} assigned to`}
            optionType="button"
            value={r.mode}
            disabled={Boolean(covered[r.processKey])}
            onChange={(e) => update(r.processKey, { mode: e.target.value, vendorId: e.target.value === 'OUTSOURCE' ? r.vendorId : null })}
            options={[{ value: 'INHOUSE', label: 'In-house' }, { value: 'OUTSOURCE', label: 'Outsource' }, { value: 'NONE', label: 'Not needed' }]}
          />
          {covered[r.processKey] && (
            <div><Text type="secondary" style={{ fontSize: 11 }}>Already on {covered[r.processKey]}</Text></div>
          )}
        </>
      ) },
    { title: 'Vendor', key: 'vendor', width: 240,
      render: (_, r) => (
        <>
          <Select
            name={`vendor-${r.processKey}`}
            aria-label={`${getProcessLabel(r.processKey)} vendor`}
            style={{ width: '100%' }}
            placeholder="Select vendor"
            disabled={r.mode !== 'OUTSOURCE'}
            value={r.vendorId || undefined}
            onChange={(v) => update(r.processKey, { vendorId: v })}
            options={vendorOptions}
            notFoundContent="No finishing vendors configured"
          />
          {r.mode === 'OUTSOURCE' && !r.vendorId && (
            <Text type="danger" style={{ fontSize: 11 }}>Pick a vendor</Text>
          )}
        </>
      ) },
  ], [update, covered, vendorOptions]);

  return (
    <Table
      rowKey="processKey"
      columns={columns}
      dataSource={assignments}
      pagination={false}
      size="small"
    />
  );
};

export default ProcessAssignmentTable;
