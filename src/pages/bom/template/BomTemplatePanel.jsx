import { useMemo } from 'react';
import { Button, Col, Radio, Row, Space, Switch, Table, Tag, Tooltip, Typography } from 'antd';
import { PlusOutlined } from '@ant-design/icons';
import { SECTIONS, linesOf, pendingComponents, unchosenComponents } from './bomTemplate';

const { Text } = Typography;

/**
 * The generic BOM template on Create / Edit BOM (BOM CR R1, R2): the Fabric and Trims components,
 * each marked Available or Not available for the order, with the items added for it. An Available
 * component with no item yet is pending; "Show pending only" narrows the lists to those.
 */
const BomTemplatePanel = ({
  components, selections, lines, pendingOnly, onPendingOnlyChange, onSelect, onSelectRest, onAddItem, canEdit,
}) => {
  const pending = useMemo(() => pendingComponents(components, selections, lines), [components, selections, lines]);
  const unchosen = useMemo(() => unchosenComponents(components, selections), [components, selections]);
  const pendingCodes = useMemo(() => new Set(pending.map((c) => c.code)), [pending]);

  const columns = useMemo(() => [
    { title: 'No.', dataIndex: 'seq', width: 52, align: 'center' },
    {
      title: 'Component',
      dataIndex: 'name',
      render: (name, c) => (
        <Space size={4} wrap>
          <Text>{name}</Text>
          {pendingCodes.has(c.code) && <Tag color="orange">Pending</Tag>}
        </Space>
      ),
    },
    {
      title: 'Availability',
      width: 210,
      render: (_, c) => {
        const linked = linesOf(lines, c.code).length > 0;
        return (
          <Radio.Group
            name={`bom-template-${c.code}`}
            size="small"
            value={selections?.[c.code]}
            onChange={(e) => onSelect(c.code, e.target.value)}
            disabled={!canEdit}
          >
            <Radio value>Available</Radio>
            <Tooltip title={linked ? 'Remove its items first' : undefined}>
              <Radio value={false} disabled={linked}>Not available</Radio>
            </Tooltip>
          </Radio.Group>
        );
      },
    },
    {
      title: 'Items',
      width: 230,
      render: (_, c) => {
        const linked = linesOf(lines, c.code);
        return (
          <Space size={4} wrap>
            {linked.map((l) => (
              <Tag key={l.key} color={l.itemId ? 'green' : 'default'}>{l.itemName || l.itemCode || 'Item not chosen'}</Tag>
            ))}
            {selections?.[c.code] === true && (
              <Button
                size="small"
                type="link"
                icon={<PlusOutlined />}
                onClick={() => onAddItem(c)}
                disabled={!canEdit}
                aria-label={`Add item for ${c.name}`}
              >
                Add item
              </Button>
            )}
          </Space>
        );
      },
    },
  ], [lines, selections, pendingCodes, canEdit, onSelect, onAddItem]);

  return (
    <div data-testid="bom-template-panel" style={{ marginBottom: 16 }}>
      <Space wrap style={{ marginBottom: 8, width: '100%', justifyContent: 'space-between' }}>
        <Space wrap>
          <Text strong>BOM Template</Text>
          <Tag color={pending.length ? 'orange' : 'green'} data-testid="bom-pending-count">
            Pending components: {pending.length}
          </Tag>
          {unchosen.length > 0 && <Tag data-testid="bom-unchosen-count">Not chosen: {unchosen.length}</Tag>}
        </Space>
        <Space wrap>
          <Button size="small" onClick={() => onSelectRest(true)} disabled={!canEdit || !unchosen.length}>
            Mark the rest Available
          </Button>
          <Button size="small" onClick={() => onSelectRest(false)} disabled={!canEdit || !unchosen.length}>
            Mark the rest Not available
          </Button>
          <Space size={6}>
            <Switch
              size="small"
              checked={pendingOnly}
              onChange={onPendingOnlyChange}
              aria-label="Show pending only"
              data-testid="bom-pending-only"
            />
            <Text>Show pending only</Text>
          </Space>
        </Space>
      </Space>
      <Row gutter={[16, 16]}>
        {SECTIONS.map((s) => {
          const rows = (components || []).filter((c) => c.section === s.key && (!pendingOnly || pendingCodes.has(c.code)));
          return (
            <Col key={s.key} xs={24} xl={12}>
              <Table
                title={() => <Text strong>{s.title}</Text>}
                dataSource={rows}
                columns={columns}
                rowKey="code"
                size="small"
                bordered
                pagination={false}
                scroll={{ y: 320 }}
                onRow={(c) => ({ 'data-testid': `bom-template-${c.code}` })}
                locale={{ emptyText: pendingOnly ? `No pending ${s.title.toLowerCase()} components` : 'No components' }}
              />
            </Col>
          );
        })}
      </Row>
    </div>
  );
};

export default BomTemplatePanel;
