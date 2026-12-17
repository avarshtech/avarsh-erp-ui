import { memo } from 'react';
import { Alert, Button, Card, Col, Form, Popconfirm, Row, Space, Tag, Tooltip, Typography } from 'antd';
import { WarningOutlined } from '@ant-design/icons';
import RequirementOrderSelect from '../shared/RequirementOrderSelect';
import { getCprEligibleOrders } from '../../../services/bom/cutPanel/cutPanelService';
import StatusTag from '../../../components/StatusTag';
import { REQUIREMENT_STATUS_CONFIG } from '../../../utils/statusConfig';
import { getRequirementStatusLabel } from '../../../utils/requirementStatus';
import { CPR_RECALC_CONFIRM, CPR_VAL, CPR_WRN } from '../../../utils/cutPanelConstants';
import { hasApprovedBom } from '../../../utils/cutPanelCalc';
import { REQUIREMENT_STATUS } from '../../../utils/requirementStatus';
import CprOrderFacts from './CprOrderFacts';
import usePaintedWork from '../../../hooks/usePaintedWork';

const { Text } = Typography;

/**
 * Section 1 — Order and Header (PRD §8.1). The order is the only input; the BOM is the order's own (one per
 * order, shown by number). The order locks once the first line is added; everything else is read-only.
 */
const CprHeaderSection = memo(function CprHeaderSection({
  doc, order, orders, siblings, editable, onSelectOrder, orderLoading, onRecalculate,
}) {
  const locked = !editable || doc.lines.length > 0 || Boolean(doc.id);
  // WRN-05: the BOM changed after this requirement last read it (its version is snapshotted on every save)
  const bomRevised = Boolean(doc.id && order?.bomVersion != null && doc.bomVersion != null && doc.bomVersion !== order.bomVersion);
  const orderRevised = Boolean(doc.id && order && doc.orderQtySnapshot !== order.totalQty);
  const [recalculating, runRecalc] = usePaintedWork();

  return (
    <Card title="Order and Header" size="small" style={{ marginBottom: 16 }}>
      <Form layout="vertical" component="div">
        <Row gutter={16}>
          <Col xs={24} md={10} lg={8}>
            <Form.Item label="Order No." required htmlFor="cpr-order">
              {doc.id || !editable
                ? <Text strong>{doc.orderNo}</Text>
                : (
                  <RequirementOrderSelect
                    id="cpr-order" orders={orders} search={getCprEligibleOrders} selected={order}
                    value={doc.orderId ?? undefined} onChange={onSelectOrder} disabled={locked} loading={orderLoading}
                  />
                )}
            </Form.Item>
          </Col>
          <Col xs={12} md={6} lg={4}>
            <Form.Item label="BOM No.">
              <Text strong>{doc.bomNo || order?.bomNo || '—'}</Text>
            </Form.Item>
          </Col>
          {/* The number exists from the first save; an unsaved requirement shows none */}
          {doc.cprNo && (
            <Col xs={12} md={8} lg={6}>
              <Form.Item label="Cut Panel Requirement No.">
                <Text strong>{doc.cprNo}</Text>
              </Form.Item>
            </Col>
          )}
          <Col xs={24} md={doc.cprNo ? 24 : 8} lg={doc.cprNo ? 6 : 12}>
            <Form.Item label="Status">
              <Space wrap>
                <StatusTag status={doc.status} config={REQUIREMENT_STATUS_CONFIG} getLabel={getRequirementStatusLabel} />
                {bomRevised && <Tooltip title={CPR_WRN.WRN_05}><Tag color="warning" icon={<WarningOutlined />}>BOM revised</Tag></Tooltip>}
                {orderRevised && <Tooltip title={CPR_WRN.WRN_06}><Tag color="warning" icon={<WarningOutlined />}>Order revised</Tag></Tooltip>}
                {/* It replaces every manual quantity edit, so it asks first, as the grid toolbar's does */}
                {orderRevised && editable && (
                  <Popconfirm {...CPR_RECALC_CONFIRM} onConfirm={() => runRecalc(onRecalculate)}>
                    <Button size="small" loading={recalculating}>Recalculate</Button>
                  </Popconfirm>
                )}
              </Space>
            </Form.Item>
          </Col>
        </Row>
      </Form>
      {/* VAL-02 on a draft: an unreleased BOM does not count. A submitted requirement keeps the BOM it was submitted with. */}
      {order && doc.status === REQUIREMENT_STATUS.DRAFT && !hasApprovedBom(order) && (
        <Alert type="error" showIcon title={CPR_VAL.VAL_02} style={{ marginBottom: 12 }} />
      )}
      {siblings.length > 0 && (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 12 }}
          title={`${CPR_WRN.WRN_07} ${siblings.map((s) => `${s.cprNo} (${getRequirementStatusLabel(s.status)})`).join(', ')}`}
        />
      )}
      {order
        ? <CprOrderFacts order={order} doc={doc} />
        : <Text type="secondary">Select an order with an approved BOM to begin.</Text>}
    </Card>
  );
});

export default CprHeaderSection;
