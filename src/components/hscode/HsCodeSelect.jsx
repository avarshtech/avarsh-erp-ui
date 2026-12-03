import { useState, useCallback } from 'react';
import {
  App, Form, Input, Modal, Select, Space, Spin, Typography,
} from 'antd';
import { createHsCode } from '../../services/master/hsCodeService';
import { hasPermission } from '../../utils/permissions';
import { toastUnlessHandled } from '../../utils/apiError';
import useHsCodeOptions from './useHsCodeOptions';
import { ADD_OPTION, HS_CODE_PATTERN } from './hsCodeOptions';

const { Text } = Typography;

/** The HS code master is kept under Style Master's rights (owner Q3): it has no key of its own. */
const MODULE_ID = 'style-master';
const FULL_WIDTH = { width: '100%' };
const CODE_RULES = [
  { required: true, message: 'Enter the 8-digit ITC-HS code' },
  { pattern: HS_CODE_PATTERN, message: 'Enter the 8-digit ITC-HS code' },
];
const DESCRIPTION_RULES = [{ max: 200, message: 'At most 200 characters' }];
const digitsOnly = (v) => (v || '').replace(/\D/g, '');

const renderCode = ({ data }) => (data.value === ADD_OPTION ? data.label : (
  <Space size={6}>
    <span>{data.value}</span>
    {data.description && <Text type="secondary">{data.description}</Text>}
  </Space>
));

const emptyText = ({ loading, failed }, canAdd) => {
  if (loading) return <Spin size="small" />;
  if (failed) return 'HS codes could not be loaded';
  return canAdd
    ? 'No code matches. Type all 8 digits to add one.'
    : 'No code matches: type the start of a code or a word of its description';
};

/** Adds a code to the master, starting from the one typed; `onAdded` gets the saved code. */
const AddHsCodeModal = ({ code, onAdded, onCancel }) => {
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);

  const save = useCallback(async () => {
    const values = await form.validateFields();
    setSaving(true);
    try {
      const saved = await createHsCode(values);
      message.success(`HS code ${saved.code} added to the master`);
      onAdded(saved);
    } catch (e) {
      // axiosInstance has already shown the refusal (a code the master has, one that is not 8 digits)
      toastUnlessHandled(message, e, 'Could not add the HS code');
      setSaving(false);
    }
  }, [form, message, onAdded]);

  return (
    <Modal open title="Add an HS code" okText="Add code" onOk={save} confirmLoading={saving} onCancel={onCancel} destroyOnHidden>
      {/* Named, so its field ids (addHsCode_code ...) never repeat those of the form it opens over: Style Master has a description too */}
      <Form form={form} name="addHsCode" layout="vertical" requiredMark={false} initialValues={{ code, description: '' }}>
        <Form.Item name="code" label="HS code (ITC-HS)" normalize={digitsOnly} rules={CODE_RULES}>
          <Input maxLength={8} inputMode="numeric" />
        </Form.Item>
        <Form.Item name="description" label="Description" rules={DESCRIPTION_RULES}>
          <Input maxLength={200} placeholder="What the code covers, as the tariff words it" />
        </Form.Item>
        <Text type="secondary">A code is fixed once added: a wrong one is retired in Master Data and the right one added.</Text>
      </Form>
    </Modal>
  );
};

/**
 * The HS code picker of Style Master and of export invoice lines (Export Docs Phase 7, owner Q3): the master's active
 * 8-digit codes, searched on the server by the start of a code or a word of its description. A code the field already
 * holds keeps showing even when retired. A whole 8-digit code the master lacks is offered to add, to users with
 * "Style Master → Add"; anyone else sees the option disabled, naming that right.
 *
 * Controlled (`value`, `onChange(code | null)`), and it forwards `id`, so it sits in a Form.Item or a grid cell alike.
 */
const HsCodeSelect = ({
  id, value, onChange, size, status, disabled, placeholder = 'Search the HS master', style, 'aria-label': ariaLabel,
}) => {
  const canAdd = hasPermission(MODULE_ID, 'add');
  const {
    options, loading, failed, onSearch, onOpenChange, refresh,
  } = useHsCodeOptions({ value: value || null, canAdd });
  const [adding, setAdding] = useState(null);

  const change = useCallback((next, option) => {
    if (next === ADD_OPTION) {
      setAdding(option?.code ?? null);
      return;
    }
    onChange?.(next ?? null);
  }, [onChange]);

  const added = useCallback((saved) => {
    setAdding(null);
    refresh();
    onChange?.(saved.code);
  }, [refresh, onChange]);

  const cancelAdding = useCallback(() => setAdding(null), []);

  return (
    <>
      <Select
        id={id}
        aria-label={ariaLabel}
        // Always controlled, so picking the add option never shows it as the value: null is empty
        value={value || null}
        onChange={change}
        options={options}
        loading={loading}
        showSearch={{ filterOption: false, onSearch }}
        onOpenChange={onOpenChange}
        optionRender={renderCode}
        notFoundContent={emptyText({ loading, failed }, canAdd)}
        placeholder={placeholder}
        allowClear
        size={size}
        status={status}
        disabled={disabled}
        popupMatchSelectWidth={360}
        style={style ?? FULL_WIDTH}
      />
      {adding && <AddHsCodeModal code={adding} onAdded={added} onCancel={cancelAdding} />}
    </>
  );
};

export default HsCodeSelect;
