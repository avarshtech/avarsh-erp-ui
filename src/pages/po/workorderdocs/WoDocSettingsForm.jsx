import { useMemo } from 'react';
import { Button, Col, Form, Input, InputNumber, Row, Select, Space, Table, Tag, Typography } from 'antd';
import { DeleteOutlined, PlusOutlined } from '@ant-design/icons';
import { WO_CELL_LAYOUT_OPTIONS, WO_QUANTITY_BASIS_OPTIONS, WO_SEVERITY_TAG } from '../../../utils/workOrderDocConstants';

const YES_NO = [{ value: true, label: 'Yes' }, { value: false, label: 'No' }];
const SEVERITY_OPTIONS = Object.entries(WO_SEVERITY_TAG).map(([value, t]) => ({ value, label: t.label }));
const APPLIES = { BOTH: 'Both', WOP: 'Work Order Print', TC: 'Trims Card' };

/** Role or classification to an allowance %, as editable rows. */
const PctRows = ({ name, keyLabel, disabled }) => (
  <Form.List name={name}>
    {(fields, { add, remove }) => (
      <>
        {fields.map((f) => (
          <Space key={f.key} align="baseline" style={{ display: 'flex' }}>
            <Form.Item name={[f.name, 'key']} style={{ marginBottom: 8 }}>
              <Input placeholder={keyLabel} style={{ width: 260 }} disabled={disabled} />
            </Form.Item>
            <Form.Item name={[f.name, 'pct']} style={{ marginBottom: 8 }}>
              <InputNumber min={0} max={100} precision={2} suffix="%" style={{ width: 120 }} disabled={disabled} />
            </Form.Item>
            {!disabled && <Button type="text" icon={<DeleteOutlined />} aria-label="Remove" onClick={() => remove(f.name)} />}
          </Space>
        ))}
        {!disabled && <Button type="dashed" icon={<PlusOutlined />} onClick={() => add({})}>Add {keyLabel.toLowerCase()}</Button>}
      </>
    )}
  </Form.List>
);

/**
 * The settings fields (S8). For a buyer every field may be left blank to keep the company's value, and the
 * placeholders say what that value is.
 */
const WoDocSettingsForm = ({ form, initialValues, rules = [], company, buyer, disabled }) => {
  const inherit = (v) => (buyer ? `As company: ${Array.isArray(v) ? v.join(', ') : v ?? 'not set'}` : undefined);
  const yn = (v) => (buyer ? `As company: ${v ? 'Yes' : 'No'}` : undefined);

  const ruleColumns = useMemo(() => [
    { title: 'Rule', dataIndex: 'code', width: 80 },
    { title: 'Check', dataIndex: 'title' },
    { title: 'Document', dataIndex: 'applies', width: 150, render: (a) => APPLIES[a] || a },
    { title: 'Default', dataIndex: 'defaultSeverity', width: 100, render: (s) => <Tag color={WO_SEVERITY_TAG[s]?.color}>{WO_SEVERITY_TAG[s]?.label}</Tag> },
    { title: buyer ? 'For this buyer' : 'Company', key: 'sev', width: 170,
      render: (_, r) => (
        <Form.Item name={['ruleSeverities', r.code]} style={{ marginBottom: 0 }}>
          <Select allowClear disabled={disabled} options={SEVERITY_OPTIONS} aria-label={`${r.code} severity`}
            placeholder={buyer ? WO_SEVERITY_TAG[company?.ruleSeverities?.[r.code] || r.defaultSeverity]?.label : 'Default'} />
        </Form.Item>
      ) },
  ], [buyer, company, disabled]);

  return (
    <Form form={form} layout="vertical" disabled={disabled} initialValues={initialValues}>
      <Typography.Title level={5}>Quantities and allowances</Typography.Title>
      <Row gutter={16}>
        <Col xs={24} md={8}><Form.Item name="quantityBasis" label="Work quantities out on"><Select allowClear={buyer} options={WO_QUANTITY_BASIS_OPTIONS} placeholder={inherit(company?.quantityBasis)} /></Form.Item></Col>
        <Col xs={24} md={8}><Form.Item name="fabricAllowancePct" label="Fabric allowance (company default)"><InputNumber min={0} max={100} precision={2} suffix="%" style={{ width: '100%' }} placeholder={inherit(company?.fabricAllowancePct)} /></Form.Item></Col>
        <Col xs={24} md={8}><Form.Item name="trimAllowancePct" label="Trim allowance (company default)"><InputNumber min={0} max={100} precision={2} suffix="%" style={{ width: '100%' }} placeholder={inherit(company?.trimAllowancePct)} /></Form.Item></Col>
        <Col xs={24} md={8}><Form.Item name="additionalAllowanceOnIncluded" label="Add fabric allowance when CAD wastage is included"><Select allowClear={buyer} options={YES_NO} placeholder={yn(company?.additionalAllowanceOnIncluded)} /></Form.Item></Col>
        <Col xs={24} md={16}><Form.Item name="bomConsumptionRoles" label="Fabric roles that use the BOM consumption (no CAD marker)"><Select mode="tags" placeholder={inherit(company?.bomConsumptionRoles)} /></Form.Item></Col>
        <Col xs={24} md={16}><Form.Item name="countableUnits" label="Units counted in whole pieces (totals round up)"><Select mode="tags" placeholder={inherit(company?.countableUnits)} /></Form.Item></Col>
      </Row>
      <Row gutter={16}>
        <Col xs={24} lg={12}><Form.Item label="Fabric allowance by role"><PctRows name="fabricAllowanceByRole" keyLabel="Role" disabled={disabled} /></Form.Item></Col>
        <Col xs={24} lg={12}><Form.Item label="Trim allowance by classification"><PctRows name="trimAllowanceByClassification" keyLabel="Classification" disabled={disabled} /></Form.Item></Col>
      </Row>

      <Typography.Title level={5}>Printing and sign-off</Typography.Title>
      <Row gutter={16}>
        <Col xs={24} md={8}><Form.Item name="cellLayout" label="Trims Card layout"><Select allowClear={buyer} options={WO_CELL_LAYOUT_OPTIONS} placeholder={inherit(company?.cellLayout)} /></Form.Item></Col>
        <Col xs={24} md={8}><Form.Item name="physicalSampleBox" label="Physical sample box on Trims Card"><Select allowClear={buyer} options={YES_NO} placeholder={yn(company?.physicalSampleBox)} /></Form.Item></Col>
        <Col xs={24} md={8}><Form.Item name="minImagePx" label="Smallest image side (px)"><InputNumber min={50} max={4000} precision={0} style={{ width: '100%' }} placeholder={inherit(company?.minImagePx)} /></Form.Item></Col>
        <Col xs={24} md={8}><Form.Item name="checkStep" label="Checked step before approval"><Select allowClear={buyer} options={YES_NO} placeholder={yn(company?.checkStep)} /></Form.Item></Col>
        <Col xs={24} md={8}><Form.Item name="allowSelfApproval" label="Preparer may approve own document"><Select allowClear={buyer} options={YES_NO} placeholder={yn(company?.allowSelfApproval)} /></Form.Item></Col>
      </Row>
      <Row gutter={16}>
        <Col xs={24} md={8}><Form.Item name="preparedLabel" label="Prepared label"><Input maxLength={40} placeholder={inherit(company?.preparedLabel)} /></Form.Item></Col>
        <Col xs={24} md={8}><Form.Item name="checkedLabel" label="Checked label"><Input maxLength={40} placeholder={inherit(company?.checkedLabel)} /></Form.Item></Col>
        <Col xs={24} md={8}><Form.Item name="approvedLabel" label="Approved label"><Input maxLength={40} placeholder={inherit(company?.approvedLabel)} /></Form.Item></Col>
      </Row>

      <Typography.Title level={5}>Readiness rules</Typography.Title>
      <Table size="small" rowKey="code" columns={ruleColumns} dataSource={rules} pagination={false} scroll={{ y: 520 }} />
    </Form>
  );
};

export default WoDocSettingsForm;
