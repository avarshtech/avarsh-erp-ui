import { useState } from 'react';
import { App, Form, InputNumber, Modal, Radio, Typography } from 'antd';
import { setWorkOrderCadWastage } from '../../../services/po/production/workOrderService';
import { toastUnlessHandled } from '../../../utils/apiError';
import { CAD_WASTAGE_BASIS_OPTIONS } from '../../../utils/workOrderDocConstants';

/**
 * Whether the CAD marker's consumption already includes wastage (VAL-12). It is recorded on the Work Order, even an
 * approved one, because it only says how the marker figure was made; mounted per open so the form starts fresh.
 */
const CadWastageModal = ({ workOrderId, basis, pct, onClose, onSaved }) => {
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const [busy, setBusy] = useState(false);
  const chosen = Form.useWatch('cadWastageBasis', form);

  const save = async () => {
    const v = await form.validateFields();
    setBusy(true);
    try {
      await setWorkOrderCadWastage(workOrderId, {
        cadWastageBasis: v.cadWastageBasis, cadWastagePct: v.cadWastageBasis === 'INCLUDED' ? v.cadWastagePct : null,
      });
      message.success('CAD wastage basis saved');
      onSaved();
    } catch (e) {
      toastUnlessHandled(message, e, 'Could not save the CAD wastage basis');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="CAD wastage basis" open onCancel={onClose} onOk={save} okText="Save" okButtonProps={{ loading: busy }}>
      <Typography.Paragraph type="secondary">
        Included: the marker consumption already carries the wastage, so the fabric allowance is not added again.
      </Typography.Paragraph>
      <Form form={form} layout="vertical" initialValues={{ cadWastageBasis: basis, cadWastagePct: pct }}>
        <Form.Item name="cadWastageBasis" label="Basis" rules={[{ required: true, message: 'Choose the basis' }]}>
          <Radio.Group options={CAD_WASTAGE_BASIS_OPTIONS} />
        </Form.Item>
        {chosen === 'INCLUDED' && (
          <Form.Item name="cadWastagePct" label="Wastage included (%)"
            rules={[{ required: true, message: 'Give the wastage % the CAD consumption includes' }]}>
            <InputNumber min={0.01} max={100} precision={2} suffix="%" style={{ width: 160 }} />
          </Form.Item>
        )}
      </Form>
    </Modal>
  );
};

export default CadWastageModal;
