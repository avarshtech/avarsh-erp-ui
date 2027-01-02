import { useState, useEffect } from 'react';
import { Card, Table, Tag, Typography } from 'antd';
import { useNavigate } from 'react-router-dom';
import StatusTag from '../../components/StatusTag';
import { SR_STATUS_CONFIG } from '../../utils/statusConfig';
import {
  getSrStatusLabel, SR_STATUS, getEffectiveDispatchDeadline, getEffectiveBuyerApprovalDeadline,
} from '../../utils/sampleRequestConstants';
import { hasModuleAccess } from '../../utils/permissions';
import { formatAmount } from '../../utils/formatters';
import { listByOrderNo } from '../../services/sample-request/sampleRequestService';
import DaysRemainingTag from './DaysRemainingTag';

const { Text } = Typography;

/**
 * Sample Requests summary on the Order detail: type, status and latest
 * deadline per SR, plus the total courier cost tracked against the order
 * (summed once per dispatch). Renders nothing when the module is inaccessible
 * or the order has no SRs — OrderView is unchanged for everyone else.
 */
const OrderSampleRequestSummaryCard = ({ orderNo }) => {
  const [state, setState] = useState({ rows: [], totalCourierCost: 0, loaded: false });
  const enabled = hasModuleAccess('sample-requests');

  useEffect(() => {
    if (!enabled || !orderNo) return;
    listByOrderNo(orderNo)
      .then(({ content, totalCourierCost }) => setState({ rows: content, totalCourierCost, loaded: true }))
      .catch(() => setState({ rows: [], totalCourierCost: 0, loaded: true }));
  }, [enabled, orderNo]);

  const navigate = useNavigate();
  if (!enabled || !state.loaded || state.rows.length === 0) return null;

  const columns = [
    {
      title: 'SR Number', dataIndex: 'srNo', key: 'srNo', width: 150,
      render: (v, r) => (
        <Text
          strong style={{ color: 'var(--primary-color)', cursor: 'pointer' }}
          onClick={() => navigate(`/sample-requests/list?viewId=${r.id}`)}
        >
          {v}
        </Text>
      ),
    },
    {
      title: 'Sample Type', dataIndex: 'sampleTypeName', key: 'sampleTypeName', width: 170,
      render: (v) => <Tag color="purple" style={{ whiteSpace: 'nowrap', marginInlineEnd: 0 }}>{v}</Tag>,
    },
    {
      // Without this an order sampled in several colours shows rows that differ
      // only by SR number, which reads as duplicated data rather than a set.
      title: 'Colourway', dataIndex: 'colourName', key: 'colourName', width: 140,
      render: (v) => (v
        ? <Tag style={{ whiteSpace: 'nowrap', marginInlineEnd: 0 }}>{v}</Tag>
        : <Text type="secondary">—</Text>),
    },
    {
      title: 'Status', dataIndex: 'status', key: 'status', width: 175,
      render: (s) => (
        <span style={{ whiteSpace: 'nowrap' }}>
          <StatusTag status={s} config={SR_STATUS_CONFIG} getLabel={getSrStatusLabel} />
        </span>
      ),
    },
    {
      title: 'Latest Deadline', key: 'deadline', width: 210,
      // Counts from the re-agreed deadline once there is one — the date the sample is tracking to
      render: (_, r) => {
        const date = r.status === SR_STATUS.DISPATCHED
          ? getEffectiveBuyerApprovalDeadline(r)
          : getEffectiveDispatchDeadline(r);
        return <DaysRemainingTag date={date} showDate />;
      },
    },
  ];

  return (
    <Card
      size="small"
      title="Sample Requests"
      style={{ marginTop: 16 }}
      extra={state.totalCourierCost > 0 && (
        <Text type="secondary" style={{ fontSize: 12 }}>
          Sample courier cost against this order: <Text strong>{formatAmount(state.totalCourierCost)}</Text>
        </Text>
      )}
    >
      <Table
        rowKey="id"
        size="small"
        bordered
        columns={columns}
        dataSource={state.rows}
        pagination={false}
        scroll={{ x: 890 }}
      />
    </Card>
  );
};

export default OrderSampleRequestSummaryCard;
