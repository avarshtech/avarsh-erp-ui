import {
  useState, useEffect, useCallback, useMemo, useRef,
} from 'react';
import {
  Form, Input, Button, Space, Switch, App, Tag,
} from 'antd';
import { SaveOutlined, CloseOutlined } from '@ant-design/icons';
import MasterSplitView from '../../components/MasterSplitView';
import PermissionGuard from '../../components/PermissionGuard';
import { searchHsCodes, createHsCode, updateHsCode } from '../../services/master/hsCodeService';
import { HS_CODE_PATTERN } from '../../components/hscode/hsCodeOptions';
import { hasPermission } from '../../utils/permissions';
import { toastUnlessHandled } from '../../utils/apiError';

/** The HS code master is kept under Style Master's rights (owner Q3): it has no key of its own. */
const MODULE_ID = 'style-master';

const digitsOnly = (v) => (v || '').replace(/\D/g, '');
const HEADER_STYLE = {
  display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24,
  borderBottom: '1px solid var(--border-color)', paddingBottom: 16,
};
const FORM_PADDING = { padding: 24 };
const TITLE_STYLE = { margin: 0 };
const DESCRIPTION_RULES = [{ max: 200, message: 'At most 200 characters' }];

/** A code that starts with the search, or a description that contains it in any case: the pickers' rule. */
const matches = (row, text) => !text || row.code.startsWith(text)
  || (row.description || '').toLowerCase().includes(text.toLowerCase());

/**
 * HS code master (Export Docs Phase 7, owner Q3): the 8-digit ITC-HS codes a style and an export invoice line take,
 * picked from it on Style Master and on the invoice. It is kept under Style Master's rights.
 *
 * A code is fixed once added. A wrong one is retired and the right one added: a retired code leaves the pickers, while
 * the styles and invoices that hold it keep it. There is no delete. The list is the master's order, by code, and it
 * shows the retired codes too, so one retired by mistake can be restored.
 */
const HsCodeMaster = ({ onDirtyChange }) => {
  const { message } = App.useApp();
  const [data, setData] = useState([]);
  const [searchText, setSearchText] = useState('');
  const [loading, setLoading] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [isEditing, setIsEditing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [unsavedChanges, setUnsavedChanges] = useState(false);
  const [form] = Form.useForm();
  const skipDirty = useRef(false);

  const canAdd = hasPermission(MODULE_ID, 'add');
  const canUpdate = hasPermission(MODULE_ID, 'update');

  const markDirty = useCallback((dirty) => { setUnsavedChanges(dirty); onDirtyChange?.(dirty); }, [onDirtyChange]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      setData(await searchHsCodes({ includeRetired: true }));
    } catch (e) {
      toastUnlessHandled(message, e, 'Failed to load HS codes');
    } finally {
      setLoading(false);
    }
  }, [message]);

  useEffect(() => { loadData(); }, [loadData]);

  const filteredData = useMemo(() => data.filter((row) => matches(row, searchText.trim())), [data, searchText]);

  const columns = useMemo(() => [
    { title: 'HS Code', dataIndex: 'code', width: 130, sorter: (a, b) => a.code.localeCompare(b.code) },
    { title: 'Description', dataIndex: 'description', ellipsis: true, render: (v) => v || '—' },
    {
      title: 'Status',
      dataIndex: 'active',
      align: 'center',
      width: 100,
      render: (v) => (v ? <Tag color="success">Active</Tag> : <Tag>Retired</Tag>),
    },
  ], []);

  const selectedRecord = useMemo(() => data.find((row) => row.id === selectedId) || null, [data, selectedId]);

  const openForm = useCallback((record) => {
    skipDirty.current = true;
    setSelectedId(record?.id ?? null);
    setIsEditing(true);
    if (record) form.setFieldsValue({ code: record.code, description: record.description || '', active: record.active });
    else { form.resetFields(); form.setFieldsValue({ code: '', description: '', active: true }); }
    markDirty(false);
    setTimeout(() => { skipDirty.current = false; }, 300);
  }, [form, markDirty]);

  const handleAdd = useCallback(() => openForm(null), [openForm]);

  const handleCancel = useCallback(() => {
    setIsEditing(false);
    setSelectedId(null);
    form.resetFields();
    markDirty(false);
  }, [form, markDirty]);

  const handleSave = useCallback(async (values) => {
    setSubmitting(true);
    try {
      if (selectedRecord) {
        await updateHsCode(selectedRecord.id, {
          description: values.description, active: values.active !== false, version: selectedRecord.version,
        });
      } else {
        await createHsCode({ code: values.code, description: values.description });
      }
      message.success(selectedRecord ? 'HS code updated' : 'HS code added');
      await loadData();
      handleCancel();
    } catch (e) {
      toastUnlessHandled(message, e, 'Failed to save the HS code');
    } finally {
      setSubmitting(false);
    }
  }, [selectedRecord, loadData, handleCancel, message]);

  // Refused inline before anything is sent; the server refuses a duplicate too
  const codeRules = useMemo(() => [
    { required: true, message: 'Enter the 8-digit ITC-HS code' },
    { pattern: HS_CODE_PATTERN, message: 'Enter the 8-digit ITC-HS code' },
    {
      validator: (_, v) => (!selectedRecord && data.some((row) => row.code === v)
        ? Promise.reject(new Error(`HS code ${v} is in the master already`))
        : Promise.resolve()),
    },
  ], [data, selectedRecord]);

  const isReadOnly = !!selectedRecord && !canUpdate;

  return (
    <MasterSplitView
      assistant={{ form, markDirty: () => markDirty(true) }}
      title="HS Codes"
      subtitle="Style Management"
      addLabel="Add HS Code"
      data={filteredData}
      columns={columns}
      loading={loading}
      selectedId={selectedId}
      isEditing={isEditing}
      onAdd={canAdd ? handleAdd : undefined}
      onSelectRow={openForm}
      onSearch={setSearchText}
      onCloseForm={handleCancel}
      isDirty={unsavedChanges}
      searchPlaceholder="Search by code or description..."
      renderForm={() => (
        <div style={FORM_PADDING}>
          <div className="master-form-header" style={HEADER_STYLE}>
            <h2 style={TITLE_STYLE}>{selectedRecord ? (isReadOnly ? 'View HS Code' : 'Edit HS Code') : 'New HS Code'}</h2>
            <Space>
              <Button onClick={handleCancel} icon={<CloseOutlined />}>{isReadOnly ? 'Close' : 'Cancel'}</Button>
              {!isReadOnly && (
                <PermissionGuard module={MODULE_ID} operation={selectedRecord ? 'update' : 'add'}>
                  <Button
                    type="primary"
                    onClick={() => form.submit()}
                    icon={<SaveOutlined />}
                    loading={submitting}
                    disabled={!!selectedRecord && !unsavedChanges}
                  >
                    Save Changes
                  </Button>
                </PermissionGuard>
              )}
            </Space>
          </div>
          <Form
            form={form}
            layout="vertical"
            onFinish={handleSave}
            disabled={isReadOnly}
            onValuesChange={() => { if (!skipDirty.current) markDirty(true); }}
          >
            <Form.Item
              name="code"
              label="HS Code (ITC-HS)"
              normalize={digitsOnly}
              rules={selectedRecord ? undefined : codeRules}
              extra={selectedRecord
                ? 'A code is fixed once added. A wrong one is retired here and the right one added.'
                : 'The 8-digit ITC-HS code. It cannot be changed once added.'}
            >
              <Input placeholder="e.g. 61091000" size="large" maxLength={8} inputMode="numeric" disabled={!!selectedRecord} />
            </Form.Item>
            <Form.Item name="description" label="Description" rules={DESCRIPTION_RULES}>
              <Input placeholder="What the code covers, as the tariff words it" maxLength={200} />
            </Form.Item>
            {selectedRecord && (
              <Form.Item
                name="active"
                label="Active"
                valuePropName="checked"
                extra="A retired code leaves the pickers. Styles and invoices that hold it keep it, and an invoice holding it still finalises."
              >
                <Switch />
              </Form.Item>
            )}
          </Form>
        </div>
      )}
    />
  );
};

export default HsCodeMaster;
