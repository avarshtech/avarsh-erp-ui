import { useEffect, useState } from 'react';
import { Button, Form, Input, InputNumber, Space, Typography } from 'antd';
import { LinkOutlined } from '@ant-design/icons';
import { formatNumber } from '../../../utils/formatters';
import OrderSelect from './OrderSelect';

const { Text } = Typography;

/**
 * Inline "map N units of this line to order X" form, rendered inside the
 * expanded row of a PO line. Quantity defaults to whatever is still open.
 */
const AllocationAdder = ({ line, onAdd }) => {
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);

  // After a partial mapping the new open quantity arrives with the parent's next render, after
  // handleFinish has already reset the form to the old one; default the box to the new figure.
  useEffect(() => {
    form.setFieldsValue({ qty: line.unmappedQty });
  }, [form, line.unmappedQty]);

  const handleFinish = async (values) => {
    setSaving(true);
    try {
      await onAdd({ poLineItemId: line.id, ...values });
      form.resetFields();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Form
      form={form}
      layout="inline"
      size="small"
      onFinish={handleFinish}
      initialValues={{ qty: line.unmappedQty }}
      style={{ padding: '8px 0 4px', rowGap: 8 }}
    >
      <Form.Item name="orderId" rules={[{ required: true, message: 'Pick an order' }]} style={{ marginBottom: 0 }}>
        <OrderSelect
          disabled={saving}
          poLineItemId={line.id}
          lineLabel={[line.itemCode, line.variantCode].filter(Boolean).join(' ')}
        />
      </Form.Item>
      <Form.Item
        name="qty"
        rules={[
          { required: true, message: 'Qty required' },
          { type: 'number', min: 0.001, max: line.unmappedQty, message: `Max ${formatNumber(line.unmappedQty, 3)} ${line.uom}` },
        ]}
        style={{ marginBottom: 0 }}
      >
        <InputNumber min={0} max={line.unmappedQty} step={1} precision={3} disabled={saving} style={{ width: 150 }} suffix={line.uom} />
      </Form.Item>
      <Form.Item name="remarks" style={{ marginBottom: 0 }}>
        {/* 500 matches the column, so an over-long remark is felt here rather than
            coming back as a database constraint violation. */}
        <Input placeholder="Remarks (optional)" disabled={saving} style={{ width: 220 }} maxLength={500} allowClear />
      </Form.Item>
      <Form.Item style={{ marginBottom: 0 }}>
        <Space>
          <Button type="primary" htmlType="submit" icon={<LinkOutlined />} loading={saving}>Map</Button>
          <Text type="secondary" style={{ fontSize: 12 }}>
            Open: {formatNumber(line.unmappedQty, 3)} {line.uom}
          </Text>
        </Space>
      </Form.Item>
    </Form>
  );
};

export default AllocationAdder;
