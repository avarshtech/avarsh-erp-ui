import { useEffect, useState } from 'react';
import { Row, Col, Form, Input, Radio, DatePicker } from 'antd';
import { FormSelect } from '../../../components/form';
import { DATE_INPUT_FORMATS } from '../../../utils/uiConstants';
import { PROCESSING_UNIT_TYPE, PROCESSING_UNIT_OPTIONS, PO_TYPE } from '../../../utils/productionConstants';
import { getProcessingUnits, getVendors } from '../../../services/po/production/productionLookupService';

/**
 * Header Unit/Vendor selector (PRD §4.6 / §5.4) — a radio toggle that loads the
 * matching list (in-house unit units vs. outsource vendors) plus a planned
 * delivery date. Bound to the parent Form via field names; must sit inside a Form.
 */
const ProcessingUnitSelector = ({ poType = PO_TYPE.CUTTING, disabled = false }) => {
  const form = Form.useFormInstance();
  const unitType = Form.useWatch('processingUnitType', form) || PROCESSING_UNIT_TYPE.UNIT;
  // The branch the PO is made at (set by the form once it is known) narrows the
  // in-house unit list to that branch's units; vendors are company-wide.
  const branchId = Form.useWatch('branchId', form);
  const [options, setOptions] = useState([]);

  useEffect(() => {
    let active = true;
    const fetcher = unitType === PROCESSING_UNIT_TYPE.VENDOR
      ? getVendors(poType)
      : getProcessingUnits('UNIT', branchId);
    fetcher.then((list) => {
      if (!active) return;
      setOptions((list || []).map((u) => ({ value: u.id, label: u.name })));
    });
    return () => { active = false; };
  }, [unitType, poType, branchId]);

  const handleUnitChange = (value, option) => {
    form.setFieldValue('processingUnitName', option?.label || '');
  };

  return (
    <Row gutter={[16, 16]}>
      <Col xs={24}>
        <Form.Item name="processingUnitType" label="Processing By" initialValue={PROCESSING_UNIT_TYPE.UNIT}>
          <Radio.Group
            optionType="button"
            buttonStyle="solid"
            disabled={disabled}
            options={PROCESSING_UNIT_OPTIONS}
            onChange={() => {
              form.setFieldsValue({ processingUnitId: undefined, processingUnitName: '' });
            }}
          />
        </Form.Item>
      </Col>
      <Col xs={24} md={12}>
        <Form.Item
          name="processingUnitId"
          label={unitType === PROCESSING_UNIT_TYPE.VENDOR ? 'Vendor' : 'Unit'}
          rules={[{ required: true, message: 'Select a processing unit' }]}
        >
          <FormSelect
            placeholder={unitType === PROCESSING_UNIT_TYPE.VENDOR ? 'Select vendor' : 'Select unit'}
            options={options}
            disabled={disabled}
            onChange={handleUnitChange}
          />
        </Form.Item>
        <Form.Item name="processingUnitName" hidden><Input /></Form.Item>
      </Col>
      <Col xs={24} md={12}>
        <Form.Item
          name="plannedDeliveryDate"
          label="Planned Delivery Date"
          rules={[{ required: true, message: 'Select a delivery date' }]}
        >
          <DatePicker format={DATE_INPUT_FORMATS} style={{ width: '100%' }} disabled={disabled} />
        </Form.Item>
      </Col>
    </Row>
  );
};

export default ProcessingUnitSelector;
