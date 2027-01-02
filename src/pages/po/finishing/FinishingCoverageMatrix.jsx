import { useEffect, useMemo, useRef, useState } from 'react';
import { Table, Tag, Typography, Space } from 'antd';
import { CheckCircleFilled, CloseCircleFilled } from '@ant-design/icons';
import StatusTag from '../../../components/StatusTag';
import EmptyState from '../../../components/EmptyState';
import { PRODUCTION_PO_STATUS_CONFIG } from '../../../utils/statusConfig';
import { FINISHING_PROCESSES, getStatusLabel } from '../../../utils/productionConstants';
import { getFinishingPosByOrder } from '../../../services/po/production/finishingPoService';
import { coveringPos, ordersOfPage } from './finishingCoverage';

const { Text } = Typography;

// The columns depend on nothing the component holds, so they are built once (U186)
const renderCell = (key) => (_, r) => {
  const covering = coveringPos(r.fpos, key);
  if (!covering.length) return <Tag color="red" icon={<CloseCircleFilled />}>GAP</Tag>;
  return (
    <Space orientation="vertical" size={2}>
      {covering.map((f) => (
        <Space key={f.id} size={4}>
          <CheckCircleFilled style={{ color: '#389e0d' }} />
          <Text style={{ fontSize: 12 }}>{f.isOutsourced ? f.vendorName : 'In-house'}</Text>
          <StatusTag status={f.status} config={PRODUCTION_PO_STATUS_CONFIG} getLabel={getStatusLabel} size="small" />
        </Space>
      ))}
    </Space>
  );
};

const COLUMNS = [
  { title: 'Order', key: 'order', width: 200, fixed: 'left',
    render: (_, r) => (<div><Text strong>{r.orderNo}</Text><br /><Text type="secondary" style={{ fontSize: 12 }}>{r.styleNo} · {r.buyer}</Text></div>) },
  ...FINISHING_PROCESSES.map((p) => ({ title: p.label, key: p.key, width: 170, render: renderCell(p.key) })),
];

/**
 * By-order finishing process-coverage matrix (PRD §6.7 / §12.3).
 * One row per order of the list's current page of Finishing POs; for each of the 4 processes, which PO covers
 * it (vendor / in-house + status) or a red GAP. Coverage is read from all of the order's Finishing POs, not
 * the filtered page, so a filter never shows a false GAP; Rejected and Cancelled POs cover nothing (U153).
 * pagination / onChange: the list's server pager.
 */
const FinishingCoverageMatrix = ({ data = [], loading = false, pagination = false, onChange }) => {
  const orders = useMemo(() => ordersOfPage(data), [data]);
  // For the page it was read for: orderId → all of that order's Finishing POs (an order whose read failed keeps
  // the page's POs). Until the current page's answer is in, the matrix shows as loading.
  const [read, setRead] = useState({ orders: null, byOrder: {} });
  const request = useRef(0);

  useEffect(() => {
    const mine = ++request.current;
    if (!orders.length) return;
    Promise.all(orders.map((o) => getFinishingPosByOrder(o.orderId)
      .then((fpos) => [o.orderId, fpos])
      .catch(() => [o.orderId, null])))
      .then((pairs) => {
        if (mine === request.current) setRead({ orders, byOrder: Object.fromEntries(pairs.filter(([, fpos]) => fpos)) });
      });
  }, [orders]);

  const reading = orders.length > 0 && read.orders !== orders;
  const rows = useMemo(
    () => orders.map((o) => ({ ...o, fpos: (read.orders === orders && read.byOrder[o.orderId]) || o.fpos })),
    [orders, read],
  );

  return (
    <Table
      rowKey="orderId"
      columns={COLUMNS}
      dataSource={rows}
      loading={loading || reading}
      pagination={pagination}
      onChange={onChange}
      size="small"
      scroll={{ x: 880 }}
      locale={{ emptyText: <EmptyState title="No Finishing POs" description="Generate Finishing POs to see per-order process coverage" /> }}
    />
  );
};

export default FinishingCoverageMatrix;
