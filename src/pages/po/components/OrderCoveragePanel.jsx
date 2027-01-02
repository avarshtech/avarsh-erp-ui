import { Card, Row, Col, Statistic, Progress, Typography, Alert, Space, Tag } from 'antd';
import { formatCount } from '../../../utils/formatters';

const { Text } = Typography;

/**
 * Order-coverage / over-authorization panel (industry-standard planning guard).
 * Shows how much of the order quantity is already authorized by sibling POs of
 * the same type, how much this PO adds, and what remains — flags over-authorization.
 * plannedQty: the order's quantity with the PO's allowance. The POs' quantities include the allowance, so
 * they are measured against it when given (U146); the bare order quantity otherwise.
 */
const OrderCoveragePanel = ({ orderQty = 0, plannedQty, authorizedQty = 0, thisPoQty = 0, poNumbers = [] }) => {
  const target = plannedQty ?? orderQty;
  const withAllowance = plannedQty != null && plannedQty !== orderQty;
  const committed = authorizedQty + thisPoQty;
  const remaining = target - committed;
  const over = remaining < 0;
  const percent = target ? Math.round((committed / target) * 100) : 0;

  return (
    <Card size="small" style={{ marginBottom: 16, borderRadius: 'var(--radius-md)' }}>
      <Row gutter={16} align="middle">
        <Col xs={12} sm={6}>
          <Statistic title={withAllowance ? 'Order Qty + Allowance' : 'Order Qty'} value={target} />
          {withAllowance && <Text type="secondary" style={{ fontSize: 12 }}>Order qty {formatCount(orderQty)}</Text>}
        </Col>
        <Col xs={12} sm={6}><Statistic title="Already Authorized" value={authorizedQty} styles={{ content: { color: '#1677ff' } }} /></Col>
        <Col xs={12} sm={6}><Statistic title="This PO" value={thisPoQty} styles={{ content: { color: '#722ed1' } }} /></Col>
        <Col xs={12} sm={6}>
          <Statistic title={over ? 'Over by' : 'Remaining'} value={Math.abs(remaining)}
            styles={{ content: { color: over ? '#cf1322' : '#389e0d' } }} />
        </Col>
      </Row>
      <Progress
        percent={Math.min(percent, 100)}
        status={over ? 'exception' : percent === 100 ? 'success' : 'active'}
        format={() => `${percent}%`}
        style={{ marginTop: 8 }}
      />
      {poNumbers.length > 0 && (
        <Space wrap size={4} style={{ marginTop: 8 }}>
          <Text type="secondary" style={{ fontSize: 12 }}>Existing POs for this order:</Text>
          {poNumbers.map((n) => <Tag key={n}>{n}</Tag>)}
        </Space>
      )}
      {over && (
        <Alert
          type="warning"
          showIcon
          style={{ marginTop: 10 }}
          title={`This PO would authorize ${formatCount(Math.abs(remaining))} pcs over the order quantity${withAllowance ? ' with allowance' : ''} of ${formatCount(target)}.`}
        />
      )}
    </Card>
  );
};

export default OrderCoveragePanel;
