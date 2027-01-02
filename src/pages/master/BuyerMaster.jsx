import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import {
  Card,
  Table,
  Button,
  Space,
  Input,
  Tag,
  Modal,
  Form,
  Row,
  Col,
  App,
  Typography,
  Drawer,
  Descriptions,
  Divider,
  Select,
  DatePicker,
  Popconfirm,
} from 'antd';
import {
  PlusOutlined,
  SearchOutlined,
  EyeOutlined,
  BankOutlined,
  EnvironmentOutlined,
  SafetyCertificateOutlined,
  CheckCircleOutlined,
} from '@ant-design/icons';
import { ActionButton, DeleteConfirm } from '../../components/buttons';
import StatusBadge from '../../components/StatusBadge';
import EmptyState from '../../components/EmptyState';
import dayjs from 'dayjs';
import { getActiveUnits } from '../../services/master/unitService';
import {
  getBuyers,
  getBuyerById,
  createBuyer,
  updateBuyer,
  deleteBuyer,
} from '../../services/master/buyerService';
import { hasPermission, isAdminRole, getCurrentUser } from '../../utils/permissions';
import { useStore } from '../../context/StoreContext';
import { useMasterAssistant } from './genie/masterGenieContext';
import { COUNTRIES, getCountryISO2 } from '../../utils/countries';
import { lookupPostalCode } from '../../services/master/locationService';
import { findOpenOrders, describeOrders } from './buyerOpenOrders';
import { toastUnlessHandled } from '../../utils/apiError';
import { DATE_INPUT_FORMATS } from '../../utils/uiConstants';

/** Enter or Space opens the buyer, as a click does. */
const onActivate = (open) => (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault();
    open();
  }
};

const { Text, Title } = Typography;

const sortNewestFirst = (list) => list.slice().sort((a, b) => Number(b.id || 0) - Number(a.id || 0));
const isActiveBuyer = (b) => b?.active !== false;

// Validation patterns
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SWIFT_REGEX = /^[A-Z]{6}[A-Z0-9]{2}([A-Z0-9]{3})?$/;

// Input normalizers — strip special chars on type
const lettersOnly = (val) => val?.replace(/[^a-zA-Z\s.'-]/g, '') || '';
const postalCodeOnly = (val) => val?.replace(/[^a-zA-Z0-9\s-]/g, '') || '';
const phoneOnly = (val) => val?.replace(/[^0-9+\-\s()]/g, '') || '';
const nameWithSpecial = (val) => val?.replace(/[^a-zA-Z0-9\s.&',-]/g, '') || '';

const BuyerMaster = () => {
  const { message, modal } = App.useApp();
  // Store context
  const {
    buyers: storeBuyers,
    setData,
    setLoading: setStoreLoading,
    addItem,
    updateItem,
    removeItem,
    invalidateCache,
  } = useStore();

  // State
  const [buyers, setBuyers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [modalVisible, setModalVisible] = useState(false);
  const [editingBuyer, setEditingBuyer] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [unsavedChanges, setUnsavedChanges] = useState(false);
  const [viewDrawerVisible, setViewDrawerVisible] = useState(false);
  const [viewingBuyer, setViewingBuyer] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [form] = Form.useForm();

  // Shipping locations state (managed outside Form)
  const [shippingLocations, setShippingLocations] = useState([]);
  const [locationModalVisible, setLocationModalVisible] = useState(false);
  const [editingLocation, setEditingLocation] = useState(null);
  // Units the buyer has audited and approved (warn-only list); units come from HR
  const [approvedUnits, setApprovedUnits] = useState([]);
  const [units, setUnits] = useState([]);
  const approvedKey = useRef(0);
  useEffect(() => {
    getActiveUnits().then((r) => setUnits(Array.isArray(r) ? r : [])).catch(() => {});
  }, []);
  const unitOptions = useMemo(() => units.map((f) => ({ value: f.id, label: f.unitName })), [units]);
  const unitName = useCallback((id) => units.find((f) => f.id === id)?.unitName || `#${id}`, [units]);
  const [locationForm] = Form.useForm();

  // Permissions
  const canView = hasPermission('buyer-info', 'view');
  const canAdd = hasPermission('buyer-info', 'add');
  const canUpdate = hasPermission('buyer-info', 'update');
  const canDelete = hasPermission('buyer-info', 'delete');
  const isAdmin = isAdminRole(getCurrentUser()?.role);
  // Email/phone are sensitive — non-admins only ever see the masked value
  // returned by the API, and can't edit it (API ignores the submitted value too).
  const sensitiveFieldsLocked = !!editingBuyer && !isAdmin;

  // The master lists every buyer, inactive ones too, so a deactivated buyer can be activated again
  // (U290). The shared store feeds buyer pickers, so it gets the active buyers only.
  const fetchBuyers = useCallback(async () => {
    if (storeBuyers.length > 0) setBuyers((cur) => (cur.length ? cur : sortNewestFirst(storeBuyers)));
    setLoading(true);
    setStoreLoading('buyers', true);
    try {
      const response = await getBuyers({ includeInactive: true });
      const list = Array.isArray(response) ? response : response?.content || response?.data || [];
      const data = sortNewestFirst(Array.isArray(list) ? list : []);
      setBuyers(data);
      setData('buyers', data.filter(isActiveBuyer));
    } catch (e) {
      toastUnlessHandled(message, e, 'Failed to load buyers');
      setBuyers([]);
    } finally {
      setLoading(false);
      setStoreLoading('buyers', false);
    }
  }, [storeBuyers, setData, setStoreLoading]);

  useEffect(() => {
    fetchBuyers();
  }, []);

  // Filtered data based on search
  const filteredBuyers = useMemo(() => {
    if (!searchText.trim()) return buyers;
    const search = searchText.toLowerCase();
    return buyers.filter(
      (b) =>
        b.name?.toLowerCase().includes(search) ||
        b.email?.toLowerCase().includes(search) ||
        b.phone?.includes(search) ||
        b.contactPerson?.toLowerCase().includes(search)
    );
  }, [buyers, searchText]);

  // Handle View
  const handleView = (record) => {
    setViewingBuyer(record);
    setViewDrawerVisible(true);
  };

  // Handle Add
  const handleAdd = () => {
    setEditingBuyer(null);
    form.resetFields();
    form.setFieldsValue({ active: true });
    setShippingLocations([]);
    setApprovedUnits([]);
    setModalVisible(true);
    setUnsavedChanges(false);
  };

  // Handle Edit
  const handleEdit = (record) => {
    setEditingBuyer(record);
    setApprovedUnits((record.approvedUnits || []).map((u, idx) => ({ ...u, key: u.id || `unit_${idx}` })));
    form.setFieldsValue({ ...record });
    setShippingLocations(
      (record.shippingLocations || []).map((loc, idx) => ({
        ...loc,
        key: loc.id || `loc_${idx}_${Date.now()}`,
      }))
    );
    setModalVisible(true);
    setUnsavedChanges(false);
  };

  // Deactivate: offered only while none of the buyer's orders is open or in progress (owner decision,
  // U290). The API's delete sets the buyer inactive; it stays in this list as Inactive and leaves every
  // picker. A look-up that fails leaves the decision to the API, which checks again.
  const setBuyerActive = (id, active) => setBuyers((prev) => prev.map((b) => (
    Number(b.id) === Number(id) ? { ...b, active } : b
  )));

  const handleDelete = async (record) => {
    setDeletingId(record.id);
    try {
      const open = await findOpenOrders(record).catch(() => []);
      if (open.length > 0) {
        modal.warning({
          title: `${record.name} has open orders`,
          content: `Complete or cancel ${open.length === 1 ? 'its open order' : `its ${open.length} open orders`} `
            + `(${describeOrders(open)}) before deactivating this buyer.`,
        });
        return;
      }
      await deleteBuyer(record.id);
      removeItem('buyers', record.id);
      setBuyerActive(record.id, false);
      if (viewingBuyer && Number(viewingBuyer.id) === Number(record.id)) setViewingBuyer({ ...viewingBuyer, active: false });
      message.success('Buyer deactivated');
    } catch (error) {
      // Error toast already shown by axiosInstance interceptor
      console.error('Failed to deactivate buyer:', error);
    } finally {
      setDeletingId(null);
    }
  };

  // Activate: the buyer is read afresh (its deactivation moved its version on) and saved back as it is,
  // active again; it returns to every picker
  const handleActivate = async (record) => {
    setDeletingId(record.id);
    try {
      const current = (await getBuyerById(record.id)) || record;
      const response = await updateBuyer({
        ...current,
        active: true,
        approvedUnits: (current.approvedUnits || []).filter((u) => u.unitId),
        shippingLocations: (current.shippingLocations || []).map((loc) => ({ ...loc, active: loc.active !== false })),
      });
      const saved = { ...current, ...(response?.data || response || {}), active: true };
      setBuyers((prev) => prev.map((b) => (Number(b.id) === Number(record.id) ? saved : b)));
      addItem('buyers', saved);
      if (viewingBuyer && Number(viewingBuyer.id) === Number(record.id)) setViewingBuyer(saved);
      message.success('Buyer activated');
    } catch {
      // The axiosInstance interceptor has already shown the error
    } finally {
      setDeletingId(null);
    }
  };

  // Form submit
  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();

      // Validate at least one shipping location
      if (shippingLocations.length === 0) {
        message.warning('Please add at least one shipping location');
        return;
      }

      setSubmitting(true);

      const buyerData = {
        ...values,
        // The buyer's own state: a hard-coded true reactivated an inactive buyer on any edit (U290)
        active: editingBuyer ? editingBuyer.active !== false : true,
        swiftCode: values.swiftCode?.toUpperCase() || null,
        approvedUnits: approvedUnits.filter((u) => u.unitId).map(({ key, ...u }) => u),
        shippingLocations: shippingLocations.map(({ key, ...loc }) => ({
          ...loc,
          active: loc.active !== false,
        })),
      };

      if (editingBuyer) {
        const response = await updateBuyer({ ...buyerData, id: editingBuyer.id, version: editingBuyer.version });
        const updatedBuyer = response?.data || response || { ...buyerData, id: editingBuyer.id };
        // Pickers hold active buyers only: an inactive buyer's edit stays out of the shared store
        if (isActiveBuyer(updatedBuyer)) updateItem('buyers', editingBuyer.id, updatedBuyer);
        setBuyers((prev) => {
          const arr = Array.isArray(prev) ? prev.slice() : [];
          const exists = arr.some((b) => Number(b.id) === Number(updatedBuyer.id));
          if (exists) {
            return arr
              .map((b) => (Number(b.id) === Number(updatedBuyer.id) ? updatedBuyer : b))
              .sort((a, b) => Number(b.id || 0) - Number(a.id || 0));
          }
          arr.unshift(updatedBuyer);
          return arr.sort((a, b) => Number(b.id || 0) - Number(a.id || 0));
        });
        if (viewingBuyer && Number(viewingBuyer.id) === Number(editingBuyer.id)) {
          setViewingBuyer(updatedBuyer);
        }
        message.success('Buyer updated successfully');
      } else {
        const response = await createBuyer(buyerData);
        const newBuyer = response?.data || response || { ...buyerData, id: Date.now() };
        addItem('buyers', newBuyer);
        setBuyers((prev) => {
          const arr = Array.isArray(prev) ? prev.slice() : [];
          arr.unshift(newBuyer);
          return arr.sort((a, b) => Number(b.id || 0) - Number(a.id || 0));
        });
        message.success('Buyer added successfully');
      }

      // Invalidate cache and refresh
      try { invalidateCache && invalidateCache('buyers'); } catch { /* ignore */ }
      try { await fetchBuyers(); } catch { /* ignore */ }

      setModalVisible(false);
      form.resetFields();
      setEditingBuyer(null);
      setShippingLocations([]);
    setApprovedUnits([]);
    } catch (error) {
      if (error?.errorFields) return;
      // Error toast already shown by axiosInstance interceptor
      console.error('Failed to save buyer:', error);
    } finally {
      setSubmitting(false);
    }
  };

  const doCloseModal = () => {
    setModalVisible(false);
  };

  const handleAfterClose = () => {
    setEditingBuyer(null);
    form.resetFields();
    setShippingLocations([]);
    setApprovedUnits([]);
    setUnsavedChanges(false);
  };

  const handleModalClose = () => {
    if (unsavedChanges) {
      modal.confirm({
        title: 'Unsaved changes',
        content: 'You have unsaved changes. Discard and close?',
        okText: 'Discard',
        cancelText: 'Continue Editing',
        onOk: () => doCloseModal(),
      });
      return;
    }
    doCloseModal();
  };

  // --- Shipping Location CRUD ---
  const handleAddLocation = () => {
    setEditingLocation(null);
    locationForm.resetFields();
    setLocationModalVisible(true);
  };

  const handleEditLocation = (loc) => {
    setEditingLocation(loc);
    locationForm.setFieldsValue({ ...loc });
    setLocationModalVisible(true);
  };

  const handleDeleteLocation = (key) => {
    setShippingLocations((prev) => prev.filter((l) => l.key !== key));
    setUnsavedChanges(true);
  };

  const handleLocationSubmit = async () => {
    try {
      const values = await locationForm.validateFields();
      if (editingLocation) {
        setShippingLocations((prev) =>
          prev.map((l) => (l.key === editingLocation.key ? { ...l, ...values } : l))
        );
      } else {
        setShippingLocations((prev) => [
          ...prev,
          { ...values, key: `loc_${Date.now()}`, active: true },
        ]);
      }
      setLocationModalVisible(false);
      setUnsavedChanges(true);
    } catch {
      // validation error
    }
  };

  // Handle postal code blur in location form - auto-fill city/state
  const handleLocationPostalCodeBlur = async (e) => {
    const postalCode = e.target.value?.trim();
    const country = locationForm.getFieldValue('country');
    if (!postalCode || !country) return;
    const iso2 = getCountryISO2(country);
    if (!iso2) return;
    try {
      const result = await lookupPostalCode(iso2, postalCode);
      if (result) {
        locationForm.setFieldsValue({ city: result.city, state: result.state });
      }
    } catch {
      message.info('Postal code lookup is temporarily unavailable. Please enter city and state manually.');
    }
  };

  // Check if buyer has bank details
  const hasBankDetails = (buyer) => buyer?.bankName || buyer?.swiftCode;

  // Table columns
  const columns = [
    {
      title: 'Buyer Name',
      dataIndex: 'name',
      key: 'name',
      width: 220,
      sorter: (a, b) => (a.name || '').localeCompare(b.name || ''),
      ellipsis: true,
      render: (name, record) => (
        <Text strong role="button" tabIndex={0} aria-label={`View ${name}`} style={{ color: 'var(--primary-color)', cursor: 'pointer' }}
          onClick={() => handleView(record)} onKeyDown={onActivate(() => handleView(record))}>{name}</Text>
      ),
    },
    {
      title: 'Contact Person',
      dataIndex: 'contactPerson',
      key: 'contactPerson',
      width: 160,
      ellipsis: true,
      render: (val) => val || '-',
    },
    {
      title: 'Email',
      dataIndex: 'email',
      key: 'email',
      width: 220,
      ellipsis: true,
    },
    {
      title: 'Phone',
      dataIndex: 'phone',
      key: 'phone',
      width: 140,
      ellipsis: true,
      render: (val) => val || '-',
    },
    {
      title: 'Locations',
      key: 'locations',
      width: 100,
      align: 'center',
      render: (_, record) => {
        const count = record.shippingLocations?.length || 0;
        return count > 0 ? (
          <Tag icon={<EnvironmentOutlined />} color="blue">{count}</Tag>
        ) : (
          <Text type="secondary">0</Text>
        );
      },
    },
    {
      title: 'Status',
      dataIndex: 'active',
      key: 'active',
      width: 90,
      render: (active) => (
        <StatusBadge status={active !== false ? 'active' : 'inactive'} />
      ),
    },
    {
      title: 'Actions',
      key: 'actions',
      width: 120,
      fixed: 'right',
      render: (_, record) => (
        <Space size="small">
          {canView && (
            <ActionButton action="view" onClick={() => handleView(record)} />
          )}
          {canUpdate && (
            <ActionButton action="edit" onClick={() => handleEdit(record)} />
          )}
          {canDelete && record.active !== false && (
            <DeleteConfirm
              title="Deactivate"
              description={`Deactivate "${record.name}"? It stays here as Inactive and leaves every buyer picker.`}
              okText="Deactivate"
              onConfirm={() => handleDelete(record)}
              loading={deletingId === record.id}
            >
              <ActionButton action="delete" tooltip="Deactivate" />
            </DeleteConfirm>
          )}
          {canUpdate && record.active === false && (
            <Popconfirm
              title="Activate"
              description={`Activate "${record.name}"? It returns to every buyer picker.`}
              okText="Activate"
              onConfirm={() => handleActivate(record)}
              okButtonProps={{ loading: deletingId === record.id }}
            >
              <Button size="small" type="link" icon={<CheckCircleOutlined />} aria-label={`Activate ${record.name}`}>Activate</Button>
            </Popconfirm>
          )}
        </Space>
      ),
    },
  ];

  // Shipping locations table columns (inside buyer modal)
  const patchUnit = (key, changes) => {
    setApprovedUnits((prev) => prev.map((u) => (u.key === key ? { ...u, ...changes } : u)));
    setUnsavedChanges(true);
  };
  const approvedUnitColumns = [
    {
      title: 'Unit', dataIndex: 'unitId', width: 220,
      render: (v, r) => <Select aria-label="Unit" value={v} options={unitOptions} showSearch optionFilterProp="label" placeholder="Select unit" style={{ width: '100%' }} onChange={(val) => patchUnit(r.key, { unitId: val })} />,
    },
    {
      title: 'Valid Till', dataIndex: 'validTill', width: 160,
      render: (v, r) => <DatePicker aria-label="Valid till" value={v ? dayjs(v) : null} format={DATE_INPUT_FORMATS} style={{ width: '100%' }} placeholder="No expiry" onChange={(d) => patchUnit(r.key, { validTill: d ? d.format('YYYY-MM-DD') : null })} />,
    },
    {
      title: 'Audit Ref', dataIndex: 'auditRef', width: 170,
      render: (v, r) => <Input name="auditRef" value={v || ''} maxLength={100} placeholder="e.g. SEDEX 2026" onChange={(e) => patchUnit(r.key, { auditRef: e.target.value })} />,
    },
    {
      title: 'Remarks', dataIndex: 'remarks',
      render: (v, r) => <Input name="unitRemarks" value={v || ''} maxLength={300} onChange={(e) => patchUnit(r.key, { remarks: e.target.value })} />,
    },
    {
      title: '', width: 60, align: 'center',
      render: (_, r) => <ActionButton action="delete" size="small" onClick={() => { setApprovedUnits((prev) => prev.filter((u) => u.key !== r.key)); setUnsavedChanges(true); }} />,
    },
  ];

  const locationColumns = [
    {
      title: 'Label',
      dataIndex: 'label',
      key: 'label',
      width: 150,
      ellipsis: true,
      render: (val) => <Text strong>{val}</Text>,
    },
    {
      title: 'Address',
      dataIndex: 'address',
      key: 'address',
      width: 180,
      ellipsis: true,
    },
    {
      title: 'City',
      dataIndex: 'city',
      key: 'city',
      width: 120,
      ellipsis: true,
    },
    {
      title: 'Country',
      dataIndex: 'country',
      key: 'country',
      width: 120,
      ellipsis: true,
    },
    {
      title: 'Actions',
      key: 'actions',
      width: 80,
      render: (_, record) => (
        <Space size="small">
          <ActionButton action="edit" onClick={() => handleEditLocation(record)} />
          <ActionButton action="delete" onClick={() => handleDeleteLocation(record.key)} />
        </Space>
      ),
    },
  ];

  // Laya AI on the Master Data page (see ./genie): the list, the search and the buyer form.
  useMasterAssistant({
    rows: filteredBuyers, columns, searchText, search: setSearchText,
    openNew: canAdd ? handleAdd : undefined, openRecord: handleEdit, close: doCloseModal,
    isOpen: modalVisible, recordId: editingBuyer?.id ?? null,
    form, markDirty: () => setUnsavedChanges(true), refresh: () => fetchBuyers(true),
  });

  return (
    <Card
      title={
        <div>
          <div style={{ fontSize: 16, fontWeight: 600 }}>Buyers</div>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Order Entry</div>
        </div>
      }
    >
      <div>
        {/* Header */}
        <div className="master-form-header" style={{ marginBottom: 16, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
          <Input
            placeholder="Search buyers..."
            prefix={<SearchOutlined />}
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            allowClear
            style={{ width: 280 }}
          />
          {canAdd && (
            <ActionButton action="create" text="Add Buyer" onClick={handleAdd} />
          )}
        </div>

        {/* Table */}
        <Table
          columns={columns}
          dataSource={filteredBuyers}
          rowKey="id"
          loading={loading}
          size="small"
          scroll={{ x: 1000 }}
          pagination={{
            showSizeChanger: true,
            showQuickJumper: true,
            showTotal: (total, range) => `${range[0]}-${range[1]} of ${total} buyers`,
            pageSizeOptions: ['10', '20', '50', '100'],
            defaultPageSize: 10,
          }}
          locale={{
            emptyText: (
              <EmptyState
                title="No buyers found"
                description="Add your first buyer to get started"
                actionLabel={canAdd ? 'Add Buyer' : undefined}
                onAction={canAdd ? handleAdd : undefined}
              />
            ),
          }}
        />

        {/* View Drawer */}
        <Drawer
          title={
            <Space>
              <EyeOutlined />
              <span>Buyer Details</span>
            </Space>
          }
          placement="right"
          styles={{ wrapper: { width: 600 } }}
          onClose={() => {
            setViewDrawerVisible(false);
            setViewingBuyer(null);
          }}
          open={viewDrawerVisible}
          extra={
            <Space>
              {canUpdate && (
                <ActionButton
                  action="edit"
                  text="Edit"
                  onClick={() => {
                    setViewDrawerVisible(false);
                    handleEdit(viewingBuyer);
                  }}
                />
              )}
            </Space>
          }
        >
          {viewingBuyer && (
            <>
              <div style={{ marginBottom: 24 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <Title level={4} style={{ margin: 0 }}>{viewingBuyer.name}</Title>
                  <StatusBadge status={viewingBuyer.active !== false ? 'active' : 'inactive'} />
                </div>
              </div>

              <Divider titlePlacement="start">Contact Information</Divider>
              <Descriptions column={1} size="small" styles={{ label: { width: 140 } }} items={[
                { key: 'contactPerson', label: 'Contact Person', children: viewingBuyer.contactPerson || '-' },
                { key: 'email', label: 'Email', children: viewingBuyer.email || '-' },
                { key: 'phone', label: 'Phone', children: viewingBuyer.phone || '-' },
              ]} />

              <Divider titlePlacement="start"><BankOutlined style={{ marginRight: 6 }} />Bank Details</Divider>
              {hasBankDetails(viewingBuyer) ? (
                <Descriptions column={1} size="small" styles={{ label: { width: 140 } }} items={[
                  { key: 'bankName', label: 'Bank Name', children: viewingBuyer.bankName || '-' },
                  { key: 'swiftCode', label: 'SWIFT Code', children: viewingBuyer.swiftCode || '-' },
                ]} />
              ) : (
                <Text type="secondary" style={{ fontSize: 13 }}>No bank details provided</Text>
              )}

              <Divider titlePlacement="start"><EnvironmentOutlined style={{ marginRight: 6 }} />Shipping Locations</Divider>
              {viewingBuyer.shippingLocations?.length > 0 ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {viewingBuyer.shippingLocations.map((loc, idx) => (
                    <Card
                      key={loc.id || idx}
                      size="small"
                      title={<Text strong>{loc.label}</Text>}
                      style={{ borderColor: 'var(--border-color, #d9d9d9)' }}
                    >
                      <Descriptions column={2} size="small" items={[
                        { key: 'address', label: 'Address', children: loc.address || '-', span: 2 },
                        { key: 'city', label: 'City', children: loc.city || '-' },
                        { key: 'country', label: 'Country', children: loc.country || '-' },
                        { key: 'state', label: 'State', children: loc.state || '-' },
                        { key: 'postalCode', label: 'Postal Code', children: loc.postalCode || '-' },
                      ]} />
                    </Card>
                  ))}
                </div>
              ) : (
                <Text type="secondary" style={{ fontSize: 13 }}>No shipping locations configured</Text>
              )}

              <Divider titlePlacement="start"><SafetyCertificateOutlined style={{ marginRight: 6 }} />Approved Units</Divider>
              {viewingBuyer.approvedUnits?.length > 0 ? (
                <Space wrap>
                  {viewingBuyer.approvedUnits.map((u) => {
                    const expired = u.validTill && dayjs(u.validTill).isBefore(dayjs(), 'day');
                    return (
                      <Tag key={u.id || u.unitId} color={expired ? 'red' : 'green'}>
                        {unitName(u.unitId)}{u.validTill ? ` · till ${dayjs(u.validTill).format('DD-MMM-YYYY')}` : ''}{u.auditRef ? ` · ${u.auditRef}` : ''}
                      </Tag>
                    );
                  })}
                </Space>
              ) : (
                <Text type="secondary" style={{ fontSize: 13 }}>No approved-unit list on record (nothing warns)</Text>
              )}

              <Divider titlePlacement="start">Metadata</Divider>
              <Descriptions column={1} size="small" styles={{ label: { width: 140 } }} items={[
                {
                  key: 'created',
                  label: 'Created',
                  children: viewingBuyer.createdAt
                    ? dayjs(viewingBuyer.createdAt).format('YYYY-MM-DD HH:mm')
                    : '-',
                },
                {
                  key: 'updated',
                  label: 'Updated',
                  children: viewingBuyer.updatedAt
                    ? dayjs(viewingBuyer.updatedAt).format('YYYY-MM-DD HH:mm')
                    : '-',
                },
              ]} />
            </>
          )}
        </Drawer>

        {/* Add/Edit Buyer Modal */}
        <Modal
          title={editingBuyer ? 'Update Buyer' : 'Add Buyer'}
          open={modalVisible}
          onCancel={() => handleModalClose()}
          afterClose={handleAfterClose}
          centered
          width={960}
          styles={{ body: { maxHeight: '70vh', overflowY: 'auto', overflowX: 'hidden', paddingRight: 16 } }}
          footer={[
            <Button key="cancel" onClick={() => handleModalClose()}>
              Cancel
            </Button>,
            <Button
              key="submit"
              type="primary"
              loading={submitting}
              onClick={handleSubmit}
              disabled={editingBuyer && !unsavedChanges}
            >
              {editingBuyer ? 'Update' : 'Save'}
            </Button>,
          ]}
        >
          <Form
            form={form}
            layout="vertical"
            requiredMark
            initialValues={{ active: true }}
            onValuesChange={() => setUnsavedChanges(true)}
          >
            {/* --- Buyer Information --- */}
            <Divider titlePlacement="start" style={{ marginTop: 0, fontSize: 13, fontWeight: 600 }}>Buyer Information</Divider>
            <Row gutter={16}>
              <Col xs={24} md={12}>
                <Form.Item
                  name="name"
                  label="Buyer Name"
                  rules={[
                    { required: true, message: 'Buyer Name is required' },
                    { min: 2, message: 'Name must be at least 2 characters' },
                  ]}
                  normalize={nameWithSpecial}
                >
                  <Input
                    placeholder="Enter Buyer Name"
                    disabled={!!editingBuyer}
                    maxLength={150}
                  />
                </Form.Item>
              </Col>

              <Col xs={24} md={12}>
                <Form.Item
                  name="contactPerson"
                  label="Contact Person"
                  rules={[{ required: true, message: 'Contact Person is required' }]}
                  normalize={lettersOnly}
                >
                  <Input placeholder="Enter Contact Person" maxLength={100} />
                </Form.Item>
              </Col>

              <Col xs={24} md={12}>
                <Form.Item
                  name="email"
                  label="Email"
                  rules={
                    sensitiveFieldsLocked
                      ? []
                      : [
                          { required: true, message: 'Email is required' },
                          { pattern: EMAIL_REGEX, message: 'Invalid email format' },
                        ]
                  }
                >
                  <Input placeholder="Enter Email" maxLength={150} disabled={sensitiveFieldsLocked} />
                </Form.Item>
              </Col>

              <Col xs={24} md={12}>
                <Form.Item
                  name="phone"
                  label="Phone"
                  normalize={sensitiveFieldsLocked ? undefined : phoneOnly}
                >
                  <Input placeholder="Enter Phone (with country code)" maxLength={20} disabled={sensitiveFieldsLocked} />
                </Form.Item>
              </Col>
            </Row>

            {/* --- Bank Details --- */}
            <Divider titlePlacement="start" style={{ fontSize: 13, fontWeight: 600 }}>
              <BankOutlined style={{ marginRight: 6 }} />Bank Details
            </Divider>
            <Row gutter={16}>
              <Col xs={24} md={12}>
                <Form.Item
                  name="bankName"
                  label="Bank Name"
                  normalize={nameWithSpecial}
                >
                  <Input placeholder="Enter Bank Name" maxLength={100} />
                </Form.Item>
              </Col>

              <Col xs={24} md={12}>
                <Form.Item
                  name="swiftCode"
                  label="SWIFT Code"
                  rules={[
                    {
                      pattern: SWIFT_REGEX,
                      message: 'Invalid SWIFT format (e.g., INGBNL2A)',
                    },
                  ]}
                  normalize={(value) => value?.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 11)}
                >
                  <Input placeholder="e.g., INGBNL2A" maxLength={11} />
                </Form.Item>
              </Col>
            </Row>
          </Form>

          {/* --- Shipping Locations (outside Form) --- */}
          <Divider titlePlacement="start" style={{ fontSize: 13, fontWeight: 600 }}>
            <EnvironmentOutlined style={{ marginRight: 6 }} />Shipping Locations
            <Text type="danger" style={{ fontSize: 11, marginLeft: 8 }}>* At least one required</Text>
          </Divider>

          <div style={{ marginBottom: 12 }}>
            <Button
              type="dashed"
              icon={<PlusOutlined />}
              onClick={handleAddLocation}
              block
            >
              Add Shipping Location
            </Button>
          </div>

          {shippingLocations.length > 0 && (
            <Table
              columns={locationColumns}
              dataSource={shippingLocations}
              rowKey="key"
              size="small"
              pagination={false}
              scroll={{ x: 650 }}
              style={{ marginBottom: 8 }}
            />
          )}

          <Divider titlePlacement="start"><SafetyCertificateOutlined style={{ marginRight: 6 }} />Approved Units</Divider>
          <Text type="secondary" style={{ display: 'block', marginBottom: 8, fontSize: 12 }}>
            Units this buyer has audited. Leave empty when the buyer keeps no list; with a list, an order or cutting PO at another unit warns (never blocks).
          </Text>
          <div style={{ marginBottom: 12 }}>
            <Button
              type="dashed"
              icon={<PlusOutlined />}
              onClick={() => {
                setApprovedUnits((prev) => [...prev, { key: `new_${++approvedKey.current}`, unitId: null, validTill: null, auditRef: '', remarks: '' }]);
                setUnsavedChanges(true);
              }}
              block
            >
              Add Approved Unit
            </Button>
          </div>
          {approvedUnits.length > 0 && (
            <Table
              columns={approvedUnitColumns}
              dataSource={approvedUnits}
              rowKey="key"
              size="small"
              pagination={false}
              scroll={{ x: 700 }}
              style={{ marginBottom: 8 }}
            />
          )}
        </Modal>

        {/* Shipping Location Sub-Modal */}
        <Modal
          title={editingLocation ? 'Edit Shipping Location' : 'Add Shipping Location'}
          open={locationModalVisible}
          onCancel={() => setLocationModalVisible(false)}
          centered
          afterClose={() => {
            locationForm.resetFields();
            setEditingLocation(null);
          }}
          width={640}
          onOk={handleLocationSubmit}
          okText={editingLocation ? 'Update' : 'Add'}
          styles={{ body: { maxHeight: '70vh', overflowY: 'auto' } }}
        >
          <Form form={locationForm} layout="vertical" requiredMark>
            <Row gutter={16}>
              <Col span={24}>
                <Form.Item
                  name="label"
                  label="Location Label"
                  rules={[{ required: true, message: 'Location label is required' }]}
                  normalize={nameWithSpecial}
                >
                  <Input placeholder='e.g., "EU Warehouse", "UK Office", "Main HQ"' maxLength={100} />
                </Form.Item>
              </Col>

              <Col span={24}>
                <Form.Item
                  name="address"
                  label="Address"
                  rules={[{ required: true, message: 'Address is required' }]}
                >
                  <Input placeholder="Enter Address" maxLength={200} />
                </Form.Item>
              </Col>

              <Col xs={24} md={12}>
                <Form.Item
                  name="country"
                  label="Country"
                  rules={[{ required: true, message: 'Country is required' }]}
                >
                  <Select
                    showSearch
                    placeholder="Select Country"
                    options={COUNTRIES}
                    filterOption={(input, option) =>
                      option.label.toLowerCase().includes(input.toLowerCase())
                    }
                  />
                </Form.Item>
              </Col>

              <Col xs={24} md={12}>
                <Form.Item
                  name="postalCode"
                  label="Postal Code"
                  rules={[{ required: true, message: 'Postal Code is required' }]}
                  normalize={postalCodeOnly}
                >
                  <Input placeholder="Postal Code" maxLength={20} onBlur={handleLocationPostalCodeBlur} />
                </Form.Item>
              </Col>

              <Col xs={24} md={12}>
                <Form.Item
                  name="city"
                  label="City"
                  rules={[{ required: true, message: 'City is required' }]}
                  normalize={lettersOnly}
                >
                  <Input placeholder="Enter City" maxLength={100} />
                </Form.Item>
              </Col>

              <Col xs={24} md={12}>
                <Form.Item
                  name="state"
                  label="State / Province"
                  rules={[{ required: true, message: 'State is required' }]}
                  normalize={lettersOnly}
                >
                  <Input placeholder="Enter State" maxLength={100} />
                </Form.Item>
              </Col>
            </Row>
          </Form>
        </Modal>
      </div>
    </Card>
  );
};

export default BuyerMaster;
