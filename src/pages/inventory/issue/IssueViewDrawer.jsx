import { useMemo } from 'react';
import { App, Drawer, Table, Divider, Typography, Grid, Row, Col, Tag, Alert, Space } from 'antd';
import { ActionButton } from '../../../components/buttons';
import { formatDate, formatNumber } from '../../../utils/formatters';
import { generateIssueSlipPdf } from '../../../utils/issueSlipPdfGenerator';

const { Text } = Typography;
const { useBreakpoint } = Grid;

const InfoField = ({ label, value }) => (
  <div style={{ marginBottom: 16 }}>
    <Text
      type="secondary"
      style={{ fontSize: 12, textTransform: 'uppercase', letterSpacing: 0.4, display: 'block', marginBottom: 4 }}
    >
      {label}
    </Text>
    <Text strong style={{ fontSize: 14 }}>{value || '—'}</Text>
  </div>
);

const SectionTitle = ({ children }) => (
  <div style={{ marginBottom: 16 }}>
    <Text strong style={{ fontSize: 15 }}>{children}</Text>
    <div style={{ height: 2, background: 'var(--border-color, #e5e7eb)', marginTop: 6, opacity: 0.6 }} />
  </div>
);

const fabricRollColumns = [
  { title: 'Roll #', dataIndex: 'rollNumber', key: 'rollNumber', ellipsis: true, align: 'center' },
  { title: 'Issued Qty', dataIndex: 'issuedQty', key: 'issuedQty', align: 'center', render: (v) => formatNumber(v, 1) },
  { title: 'Shade Lot', dataIndex: 'shadeLot', key: 'shadeLot', ellipsis: true, align: 'center' },
];

const buildAccessoryItemColumns = () => [
  { title: 'Item Code', dataIndex: 'itemCode', key: 'itemCode', ellipsis: true, align: 'center', render: (v, r) => r.variantCode || v || '—' },
  { title: 'Description', dataIndex: 'description', key: 'description', ellipsis: true, align: 'center' },
  // A bulk issue's lines carry no BOM quantity (the API does not store one): '—', not 0 and the whole
  // issue as excess (U225)
  { title: 'BOM Qty', dataIndex: 'bomQty', key: 'bomQty', align: 'center', render: (v) => (v == null ? '—' : formatNumber(v)) },
  { title: 'Issue Qty', dataIndex: 'issuedQty', key: 'issuedQty', align: 'center', render: (v) => formatNumber(v) },
  {
    title: 'Excess / Shortage', key: 'delta', align: 'center',
    render: (_, record) => {
      if (record.bomQty == null) return <Text type="secondary">—</Text>;
      const delta = (record.issuedQty || 0) - (record.bomQty || 0);
      if (delta === 0) return <Text type="secondary">—</Text>;
      const positive = delta > 0;
      const color = positive ? 'var(--success-color)' : 'var(--error-color)';
      const sign = positive ? '+' : '';
      return <Text style={{ color, fontWeight: 600 }}>{sign}{formatNumber(delta)}</Text>;
    },
  },
];

/**
 * What document this issue was raised against. Sample issues ride the same
 * table as the bulk ones, so the record decides the labels: a sample names its
 * sample request and its order, never a Cutting PO or a production unit that
 * it does not have.
 */
const SOURCE_SAMPLE = 'SAMPLE_REQUEST';

const IssueViewDrawer = ({ open, onClose, record, type }) => {
  const { message } = App.useApp();
  const screens = useBreakpoint();
  const isFabric = type === 'fabric';
  const isSample = record?.sourceType === SOURCE_SAMPLE;
  // lg+ gets a roomier drawer so the Items table (Item Code + Description +
  // 3 qty columns) doesn't clip the rightmost header. Tablet stays at 820.
  const drawerWidth = screens.lg ? 900 : screens.md ? 820 : '100%';

  const accessoryItemColumns = useMemo(() => buildAccessoryItemColumns(), []);

  if (!record) return null;

  const cancelled = record.status === 'CANCELLED';

  // A blocked pop-up is said, not left to look like nothing happened (U247)
  const printSlip = async () => {
    if ((await generateIssueSlipPdf(record, isFabric ? 'fabric' : 'accessories')) === false) {
      message.warning('Allow pop-ups to print the issue slip');
    }
  };

  return (
    <Drawer
      title={
        <Space size={10}>
          <span>{record.issueNumber}</span>
          {cancelled
            ? <Tag color="default" style={{ textDecoration: 'line-through' }}>Cancelled</Tag>
            : <Tag color="success">Completed</Tag>}
        </Space>
      }
      open={open}
      onClose={onClose}
      size={drawerWidth}
      footer={
        <div style={{ display: 'flex', justifyContent: cancelled ? 'flex-end' : 'space-between', alignItems: 'center' }}>
          {!cancelled && (
            <ActionButton
              action="print"
              text="Print Issue Slip"
              onClick={printSlip}
            />
          )}
          <ActionButton action="close" text="Close" onClick={onClose} />
        </div>
      }
    >
      {cancelled && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 20 }}
          title={`Cancelled${record.cancelledBy ? ` by ${record.cancelledBy}` : ''}${record.cancelledAt ? ` on ${formatDate(record.cancelledAt)}` : ''} — issued quantities were restored to stock.`}
          description={record.cancelReason ? `Reason: ${record.cancelReason}` : null}
        />
      )}
      <SectionTitle>Issue Information</SectionTitle>
      <Row gutter={[24, 0]}>
        <Col xs={24} sm={12}>
          <InfoField
            label={isSample ? 'Sample Request' : (isFabric ? 'Cutting PO' : 'Work Order')}
            value={isSample ? record.sampleRequestNo : (isFabric ? record.cuttingPO : record.workOrder)}
          />
        </Col>
        {isSample ? (
          <Col xs={24} sm={12}>
            <InfoField label="Order" value={record.orderNo} />
          </Col>
        ) : isFabric && (
          <Col xs={24} sm={12}>
            <InfoField label="PO Line" value={record.cuttingPOLine} />
          </Col>
        )}
        <Col xs={24} sm={12}>
          <InfoField label="Style" value={record.style} />
        </Col>
        {isFabric && (
          <Col xs={24} sm={12}>
            <InfoField label="Fabric" value={record.fabric} />
          </Col>
        )}
        {/* A sample is made in the sampling room, not on a production line */}
        {!isSample && (
          <Col xs={24} sm={12}>
            <InfoField label="Production Unit" value={record.productionUnit} />
          </Col>
        )}
        <Col xs={24} sm={12}>
          <InfoField label="Issue Date" value={formatDate(record.issueDate)} />
        </Col>
        <Col xs={24} sm={12}>
          <InfoField label="Issued By" value={record.issuedBy} />
        </Col>
        <Col xs={24} sm={12}>
          <InfoField label="Received By" value={record.receivedBy} />
        </Col>
      </Row>

      <Divider style={{ margin: '8px 0 20px' }} />

      {isFabric && (
        <>
          <SectionTitle>BOM Summary</SectionTitle>
          <Row gutter={[24, 0]}>
            <Col xs={24} sm={12}>
              <InfoField label="BOM Required" value={`${formatNumber(record.bomRequired, 1)} ${record.uom || 'kg'}`} />
            </Col>
            <Col xs={24} sm={12}>
              <InfoField label="Total Issued" value={`${formatNumber(record.totalWeight, 1)} ${record.uom || 'kg'}`} />
            </Col>
          </Row>

          <Divider style={{ margin: '8px 0 20px' }} />

          <SectionTitle>Rolls ({record.rollsIssued || 0})</SectionTitle>
          {record.rolls && record.rolls.length > 0 ? (
            <Table rowKey="rollId" columns={fabricRollColumns} dataSource={record.rolls} pagination={false} size="small" />
          ) : (
            <Text type="secondary">Roll details not available in list view</Text>
          )}
        </>
      )}

      {!isFabric && (
        <>
          <SectionTitle>Issue Summary</SectionTitle>
          <Row gutter={[24, 0]}>
            <Col xs={24} sm={12}>
              <InfoField label="Total Items" value={record.itemsCount || 0} />
            </Col>
            <Col xs={24} sm={12}>
              <InfoField label="Total Qty" value={formatNumber(record.totalQty)} />
            </Col>
          </Row>

          <Divider style={{ margin: '8px 0 20px' }} />

          <SectionTitle>Items</SectionTitle>
          {record.items && record.items.length > 0 ? (
            <Table rowKey="itemCode" columns={accessoryItemColumns} dataSource={record.items} pagination={false} size="small" tableLayout="auto" />
          ) : (
            <Text type="secondary">Item details not available in list view</Text>
          )}
        </>
      )}

      {record.remarks && (
        <>
          <Divider />
          <Text type="secondary">Remarks: </Text>
          <Text>{record.remarks}</Text>
        </>
      )}
    </Drawer>
  );
};

export default IssueViewDrawer;
