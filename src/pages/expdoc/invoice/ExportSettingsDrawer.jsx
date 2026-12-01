import { useState, useEffect, useCallback } from 'react';
import { Alert, App, Button, Col, Drawer, Form, Input, Row, Space, Spin } from 'antd';
import dayjs from 'dayjs';
import FormDatePicker from '../../../components/form/FormDatePicker';
import { formatDate } from '../../../utils/formatters';
import { hasPermission } from '../../../utils/permissions';
import { EXPDOC_MODULE } from '../../../utils/expDocConstants';
import { getExportSettings, updateExportSettings } from '../../../services/expdoc/exportSettingsApi';

const TEXT_FIELDS = ['adCode', 'lutNumber', 'rexNumber', 'aepcRegnNo', 'starExportHouse'];

const toForm = (s) => ({
  ...Object.fromEntries(TEXT_FIELDS.map((key) => [key, s[key] || ''])),
  lutValidTo: s.lutValidTo ? dayjs(s.lutValidTo) : null,
});

/**
 * The exporter's statutory references (owner, 2026-12-01): the ones Company Profile has no columns
 * for, printed under "Other References" on every export document. A finalised invoice keeps the
 * values it was finalised with, so a change here never alters one already made.
 */
const ExportSettingsDrawer = ({ open, onClose }) => {
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const [record, setRecord] = useState(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const canUpdate = hasPermission(EXPDOC_MODULE.INVOICE, 'update');

  // Read afresh on every open: another user may have changed them since
  useEffect(() => {
    if (!open) return undefined;
    let live = true;
    setLoading(true);
    getExportSettings()
      .then((s) => { if (live) setRecord(s); })
      .catch((e) => { if (!e.errorMessage) message.error(e.message || 'Could not load the export settings'); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [open, message]);

  // Filled once both the form and the record are in hand
  useEffect(() => { if (record) form.setFieldsValue(toForm(record)); }, [record, form]);

  const save = useCallback(async () => {
    const values = await form.validateFields();
    const payload = {
      ...Object.fromEntries(TEXT_FIELDS.map((key) => [key, values[key]?.trim() || null])),
      lutValidTo: values.lutValidTo ? values.lutValidTo.format('YYYY-MM-DD') : null,
      version: record.version,
    };
    setSaving(true);
    try {
      setRecord(await updateExportSettings(payload));
      message.success('Export settings saved');
    } catch (e) {
      // axiosInstance already shows the refusal (someone else's change, a date without its LUT)
      if (!e.errorMessage) message.error(e.message || 'Could not save the export settings');
    } finally {
      setSaving(false);
    }
  }, [form, record, message]);

  const lutExpired = record?.lutNumber && record.lutValidTo && dayjs(record.lutValidTo).isBefore(dayjs(), 'day');

  return (
    <Drawer open={open} size={560} title="Export settings" onClose={onClose} destroyOnHidden>
      <Spin spinning={loading}>
        <Space orientation="vertical" size={16} style={{ width: '100%' }}>
          <Alert
            type="info"
            showIcon
            title="Printed under “Other References” on every export document"
            description="A finalised invoice keeps the references it was finalised with. PAN, GST state code, IEC and SWIFT come from Company Profile."
          />
          {lutExpired && (
            <Alert
              type="warning"
              showIcon
              title={`The LUT expired on ${formatDate(record.lutValidTo)}`}
              description="Renew it, then enter the new LUT number and validity here before invoicing under LUT."
            />
          )}
          <Form form={form} layout="vertical" requiredMark={false} disabled={!canUpdate}>
            <Row gutter={12}>
              <Col xs={24} sm={12}>
                <Form.Item name="adCode" label="AD code" rules={[{ max: 30, message: 'At most 30 characters' }]}>
                  <Input maxLength={30} />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12}>
                <Form.Item name="rexNumber" label="REX number" rules={[{ max: 30, message: 'At most 30 characters' }]}>
                  <Input maxLength={30} />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12}>
                <Form.Item name="lutNumber" label="LUT number (ARN)" rules={[{ max: 40, message: 'At most 40 characters' }]}>
                  <Input maxLength={40} />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12}>
                <Form.Item
                  name="lutValidTo"
                  label="LUT valid to"
                  dependencies={['lutNumber']}
                  rules={[({ getFieldValue }) => ({
                    validator: (_, value) => (value && !getFieldValue('lutNumber')?.trim()
                      ? Promise.reject(new Error('Enter the LUT number this date belongs to'))
                      : Promise.resolve()),
                  })]}
                >
                  <FormDatePicker />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12}>
                <Form.Item name="aepcRegnNo" label="AEPC registration no." rules={[{ max: 40, message: 'At most 40 characters' }]}>
                  <Input maxLength={40} />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12}>
                <Form.Item name="starExportHouse" label="Star export house" rules={[{ max: 100, message: 'At most 100 characters' }]}>
                  <Input maxLength={100} />
                </Form.Item>
              </Col>
            </Row>
          </Form>
          {canUpdate && (
            <Button type="primary" loading={saving} disabled={!record} onClick={save}>Save settings</Button>
          )}
        </Space>
      </Spin>
    </Drawer>
  );
};

export default ExportSettingsDrawer;
