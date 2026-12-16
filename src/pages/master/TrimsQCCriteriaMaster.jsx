import { useState, useEffect, useCallback, useRef } from 'react';
import MasterSplitView from '../../components/MasterSplitView';
import { Form, Input, Button, Space, Switch, App, Tag } from 'antd';
import { hasPermission } from '../../utils/permissions';
import { SaveOutlined, CloseOutlined, DeleteOutlined, ExclamationCircleOutlined } from '@ant-design/icons';
import {
  getTrimsQCCriteria,
  createTrimsQCCriterion,
  updateTrimsQCCriterion,
  deleteTrimsQCCriterion,
} from '../../services/master/trimsQCCriteriaService';

const MODULE_ID = 'inventory-qc';

const TrimsQCCriteriaMaster = ({ onDirtyChange }) => {
  const { message, modal } = App.useApp();
  const [data, setData] = useState([]);
  const [filteredData, setFilteredData] = useState([]);
  const [loading, setLoading] = useState(false);
  const [selectedId, setSelectedId] = useState(null);
  const [isEditing, setIsEditing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [unsavedChanges, setUnsavedChanges] = useState(false);
  const [form] = Form.useForm();
  const skipDirty = useRef(false);

  // The QC masters are governed by the QC permission, as the API is (U289)
  const canAdd = hasPermission(MODULE_ID, 'add');
  const canUpdate = hasPermission(MODULE_ID, 'update');
  const canDelete = hasPermission(MODULE_ID, 'delete');
  const isReadOnly = Boolean(selectedId) && !canUpdate;

  const markDirty = useCallback((dirty) => { setUnsavedChanges(dirty); onDirtyChange?.(dirty); }, [onDirtyChange]);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const list = await getTrimsQCCriteria();
      setData(list);
      setFilteredData(list);
    } catch {
      message.error('Failed to load criteria');
    } finally {
      setLoading(false);
    }
  }, [message]);

  useEffect(() => { loadData(); }, [loadData]);

  const columns = [
    { title: 'Name', dataIndex: 'name', align: 'center', sorter: (a, b) => (a.name || '').localeCompare(b.name || '') },
    { title: 'Description', dataIndex: 'description', align: 'center', ellipsis: true },
    { title: 'Status', dataIndex: 'active', align: 'center', render: (v) => v ? <Tag color="success">Active</Tag> : <Tag>Inactive</Tag> },
  ];

  const handleAdd = () => {
    skipDirty.current = true;
    setSelectedId(null);
    setIsEditing(true);
    form.resetFields();
    form.setFieldsValue({ active: true });
    markDirty(false);
    setTimeout(() => { skipDirty.current = false; }, 300);
  };

  const handleSelect = (record) => {
    skipDirty.current = true;
    setSelectedId(record.id);
    setIsEditing(true);
    form.setFieldsValue(record);
    markDirty(false);
    setTimeout(() => { skipDirty.current = false; }, 300);
  };

  const handleSave = async (values) => {
    if (selectedId ? !canUpdate : !canAdd) return;
    const name = (values.name || '').trim();
    if (!name) { message.error('Criterion name is required'); return; }
    const exists = data.some((d) => (d.name || '').trim().toLowerCase() === name.toLowerCase() && d.id !== selectedId);
    if (exists) { message.error('Criterion with this name already exists'); return; }

    setSubmitting(true);
    try {
      if (selectedId) {
        // The version read, so the API refuses a save over someone else's newer one
        const version = data.find((d) => d.id === selectedId)?.version;
        const updated = await updateTrimsQCCriterion(selectedId, { ...values, version });
        setData((prev) => prev.map((d) => d.id === selectedId ? updated : d));
        setFilteredData((prev) => prev.map((d) => d.id === selectedId ? updated : d));
        message.success('Criterion updated');
      } else {
        const created = await createTrimsQCCriterion(values);
        setData((prev) => [...prev, created]);
        setFilteredData((prev) => [...prev, created]);
        message.success('Criterion created');
      }
      markDirty(false);
      setIsEditing(false);
      setSelectedId(null);
    } catch {
      message.error('Failed to save criterion');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = () => {
    modal.confirm({
      title: 'Delete Criterion',
      icon: <ExclamationCircleOutlined />,
      content: 'This will permanently delete the criterion. Deletion is blocked if it is already used by QC inspections — use the Active switch to deactivate instead. Continue?',
      okText: 'Delete',
      okType: 'danger',
      onOk: async () => {
        try {
          await deleteTrimsQCCriterion(selectedId);
          await loadData();
          message.success('Criterion deleted');
          handleCancel();
        } catch {
          message.error('Failed to delete criterion');
        }
      },
    });
  };

  const handleCancel = () => {
    setIsEditing(false);
    setSelectedId(null);
    form.resetFields();
    markDirty(false);
  };

  const handleSearch = (value) => {
    const lower = value.toLowerCase();
    setFilteredData(data.filter((item) => item.name?.toLowerCase().includes(lower) || (item.description && item.description.toLowerCase().includes(lower))));
  };

  return (
    <MasterSplitView orderBy="id"
      assistant={{ form, markDirty: () => markDirty(true) }}
      title="Trims QC Criteria"
      subtitle="Quality Control"
      addLabel="Add Criterion"
      data={filteredData}
      columns={columns}
      loading={loading}
      selectedId={selectedId}
      isEditing={isEditing}
      onAdd={canAdd ? handleAdd : undefined}
      onSelectRow={handleSelect}
      onSearch={handleSearch}
      onCloseForm={handleCancel}
      isDirty={unsavedChanges}
      renderForm={() => (
        <div style={{ padding: 24 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 24, borderBottom: '1px solid var(--border-color, #f0f0f0)', paddingBottom: 16 }}>
            <h2 style={{ margin: 0 }}>{selectedId ? (isReadOnly ? 'View Criterion' : 'Edit Criterion') : 'New Criterion'}</h2>
            <Space>
              {selectedId && canDelete && <Button danger onClick={handleDelete} icon={<DeleteOutlined />}>Delete</Button>}
              <Button onClick={handleCancel} icon={<CloseOutlined />}>{isReadOnly ? 'Close' : 'Cancel'}</Button>
              {!isReadOnly && (
                <Button type="primary" onClick={() => form.submit()} icon={<SaveOutlined />} loading={submitting} disabled={selectedId && !unsavedChanges}>
                  Save
                </Button>
              )}
            </Space>
          </div>
          <Form form={form} layout="vertical" onFinish={handleSave} disabled={isReadOnly} onValuesChange={() => { if (!skipDirty.current) markDirty(true); }}>
            <Form.Item name="name" label="Name" rules={[{ required: true, message: 'Please enter criterion name' }]}>
              <Input placeholder="e.g. Pull Strength" size="large" />
            </Form.Item>
            <Form.Item name="description" label="Description">
              <Input.TextArea rows={3} placeholder="Description of the criterion..." />
            </Form.Item>
            <Form.Item name="active" label="Active" valuePropName="checked">
              <Switch />
            </Form.Item>
          </Form>
        </div>
      )}
    />
  );
};

export default TrimsQCCriteriaMaster;
