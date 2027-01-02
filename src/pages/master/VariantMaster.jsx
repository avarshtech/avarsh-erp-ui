import { useState, useCallback, useRef, useMemo } from 'react';
import MasterSplitView from '../../components/MasterSplitView';
import { Form, Input, Button, Space, App, Tag, Select } from 'antd';
import { SaveOutlined, CloseOutlined, DeleteOutlined, ExclamationCircleOutlined } from '@ant-design/icons';
import { useStore } from '../../context/StoreContext';
import { createAttribute, updateAttribute, deleteAttribute } from '../../services/master/masterDataService';
import { hasPermission } from '../../utils/permissions';
import PermissionGuard from '../../components/PermissionGuard';
import {
  MAX_ATTRIBUTE_OPTIONS, MAX_ATTRIBUTE_OPTION_LENGTH,
  apiKeepsOptions, attributePayload, normaliseOptions, optionsProblem, takesOptions,
} from './item/attributeOptions';

const MODULE_ID = 'master-data';

// Data type options for attribute configuration. Dropdown and Multi-Select keep their option list, and Item
// Master offers it, on an API that stores one (U295). On an API that does not, the options typed here were
// dropped on save, so they cannot be chosen there; they stay listed, so an attribute that already has one
// still shows its type.
const DATA_TYPES = [
  { value: 'string', label: 'Text' },
  { value: 'number', label: 'Number' },
  { value: 'boolean', label: 'Yes/No' },
  { value: 'date', label: 'Date' },
  { value: 'select', label: 'Dropdown' },
  { value: 'multiselect', label: 'Multi-Select' },
];
const DATA_TYPES_WITHOUT_OPTIONS = DATA_TYPES.map((d) => (takesOptions(d.value) ? { ...d, disabled: true } : d));

/** The options' rule: the API's limits, checked on the options as it will keep them. */
const OPTIONS_RULES = [{
  validator: (_, value) => {
    const problem = optionsProblem(value);
    return problem ? Promise.reject(new Error(problem)) : Promise.resolve();
  },
}];

/** The list's search: attribute name. */
const matchesSearch = (item, query) => (item.attributeName || item.name || '').toLowerCase().includes(query);

const VariantMaster = ({ onDirtyChange }) => {
  const { message, modal } = App.useApp();
  const { attributes, addItem, updateItem, removeItem } = useStore();
  const [selectedId, setSelectedId] = useState(null);
  const [isEditing, setIsEditing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [unsavedChanges, setUnsavedChanges] = useState(false);
  const markDirty = useCallback((dirty) => { setUnsavedChanges(dirty); onDirtyChange?.(dirty); }, [onDirtyChange]);
  const [form] = Form.useForm();
  const skipDirty = useRef(false);
  // Dropdown and Multi-Select only where the API keeps their options: its attribute list carries the field (U295)
  const keepsOptions = useMemo(() => apiKeepsOptions(attributes), [attributes]);
  const dataType = Form.useWatch('dataType', form);

  // Check permissions
  const canAdd = hasPermission(MODULE_ID, 'add');
  const canUpdate = hasPermission(MODULE_ID, 'update');
  const canDelete = hasPermission(MODULE_ID, 'delete');
  const canView = hasPermission(MODULE_ID, 'view');

  const columns = useMemo(() => [
    { 
      title: 'Name', 
      dataIndex: 'attributeName', 
      sorter: (a, b) => (a.attributeName || '').localeCompare(b.attributeName || ''),
      render: (text, record) => text || record.name 
    },
    { 
      title: 'Data Type', 
      dataIndex: 'dataType', 
      render: (type) => {
        const found = DATA_TYPES.find(d => d.value === type);
        return <Tag color="blue">{found?.label || type || '-'}</Tag>;
      }
    },
  ], []);

  const handleAdd = () => {
    if (!canAdd) {
      message.warning('You do not have permission to add attributes');
      return;
    }
    skipDirty.current = true;
    setSelectedId(null);
    setIsEditing(true);
    form.resetFields();
    form.setFieldsValue({ dataType: 'string' });
    markDirty(false);
    setTimeout(() => { skipDirty.current = false; }, 300);
  };

  const handleSelect = (record) => {
    if (!canView && !canUpdate) {
      message.warning('You do not have permission to view attribute details');
      return;
    }
    skipDirty.current = true;
    setSelectedId(record.id);
    setIsEditing(true);
    form.setFieldsValue({
      ...record,
      attributeName: record.attributeName || record.name,
      options: normaliseOptions(record.options),
    });
    markDirty(false);
    setTimeout(() => { skipDirty.current = false; }, 300);
  };

  const handleSave = async (values) => {
    if (selectedId && !canUpdate) {
      message.warning('You do not have permission to update attributes');
      return;
    }
    if (!selectedId && !canAdd) {
      message.warning('You do not have permission to add attributes');
      return;
    }

    // Duplicate attribute/variant name validation
    const name = (values.attributeName || values.name || '').trim().toLowerCase();
    if (!name) {
      message.error('Attribute name is required');
      return;
    }
    const exists = attributes.some(a => ((a.attributeName || a.name || '').trim().toLowerCase() === name) && a.id !== selectedId);
    if (exists) {
      message.error('Attribute with this name already exists');
      return;
    }

    setSubmitting(true);
    try {
      if (selectedId) {
        const selectedRecord = attributes.find(a => a.id === selectedId);
        const response = await updateAttribute(selectedId, {
          ...attributePayload(values, keepsOptions), version: selectedRecord?.version,
        });
        const updatedItem = response?.data || { id: selectedId, ...values };
        updateItem('attributes', selectedId, updatedItem);
        message.success('Attribute updated successfully');
      } else {
        const response = await createAttribute(attributePayload(values, keepsOptions));
        const newItem = response?.data || { id: Date.now(), ...values };
        addItem('attributes', newItem);
        setSelectedId(newItem.id);
        message.success('Attribute created successfully');
      }
      markDirty(false);
      setIsEditing(false);
      setSelectedId(null);
    } catch (error) {
      // Error toast already shown by axiosInstance interceptor
      console.error('Failed to save attribute:', error);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = () => {
    if (!canDelete) {
      message.warning('You do not have permission to delete attributes');
      return;
    }

    modal.confirm({
      title: 'Delete Attribute',
      icon: <ExclamationCircleOutlined />,
      content: 'Are you sure you want to delete this attribute? This action cannot be undone.',
      okText: 'Delete',
      okType: 'danger',
      cancelText: 'Cancel',
      onOk: async () => {
        try {
          await deleteAttribute(selectedId);
          removeItem('attributes', selectedId);
          message.success('Attribute deleted successfully');
          handleCancel();
        } catch (error) {
          // Error toast already shown by axiosInstance interceptor
          console.error('Failed to delete attribute:', error);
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

  const isReadOnly = selectedId && !canUpdate;

  return (
    <MasterSplitView orderBy="id"
      assistant={{ form, markDirty: () => markDirty(true) }}
      title="Variants / Attributes"
      subtitle="Item"
      addLabel="Add Attribute"
      data={attributes}
      columns={columns}
      selectedId={selectedId}
      isEditing={isEditing}
      onAdd={canAdd ? handleAdd : undefined}
      onSelectRow={handleSelect}
      searchFilter={matchesSearch}
      onCloseForm={handleCancel}
      isDirty={unsavedChanges}
      renderForm={() => (
          <div style={{ padding: 24 }}>
            <div className="master-form-header" style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: 24,
              borderBottom: '1px solid #f0f0f0',
              paddingBottom: 16
            }}>
              <h2 style={{ margin: 0 }}>
                {selectedId ? (isReadOnly ? 'View Attribute' : 'Edit Attribute') : 'New Attribute'}
              </h2>
              <Space>
                {selectedId && canDelete && (
                  <Button danger onClick={handleDelete} icon={<DeleteOutlined />}>
                    Delete
                  </Button>
                )}
                <Button onClick={handleCancel} icon={<CloseOutlined />}>
                  {isReadOnly ? 'Close' : 'Cancel'}
                </Button>
                {!isReadOnly && (
                  <PermissionGuard module={MODULE_ID} operation={selectedId ? 'update' : 'add'}>
                    <Button
                      type="primary"
                      onClick={() => form.submit()}
                      icon={<SaveOutlined />}
                      loading={submitting}
                      disabled={selectedId && !unsavedChanges}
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
                name="attributeName" 
                label="Attribute Name" 
                rules={[{ required: true, message: 'Please enter attribute name' }]}
              >
                <Input placeholder="e.g. Color, Size" size="large" />
              </Form.Item>
              <Form.Item 
                name="dataType" 
                label="Data Type" 
                rules={[{ required: true, message: 'Please select data type' }]}
              >
                <Select
                  placeholder="Select data type"
                  size="large"
                  options={keepsOptions ? DATA_TYPES : DATA_TYPES_WITHOUT_OPTIONS}
                />
              </Form.Item>
              {keepsOptions && takesOptions(dataType) && (
                <Form.Item
                  name="options"
                  label="Options"
                  rules={OPTIONS_RULES}
                  normalize={normaliseOptions}
                  extra={`Type an option and press Enter. At most ${MAX_ATTRIBUTE_OPTIONS} options, each up to ${MAX_ATTRIBUTE_OPTION_LENGTH} characters.`}
                >
                  <Select mode="tags" size="large" open={false} placeholder="e.g. Cotton, Polyester" />
                </Form.Item>
              )}
            </Form>
          </div>
      )}
    />
  );
};

export default VariantMaster;
