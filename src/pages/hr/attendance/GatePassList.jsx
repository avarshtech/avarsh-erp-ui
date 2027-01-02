import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { App, Table, Tag, Button, Space, Tabs, Drawer, Form, Select, Input, Descriptions, Alert, Tooltip } from 'antd';
import DateInput from '../../../components/DateInput';
import TimeInput from '../../../components/TimeInput';
import { afterRuleSameDay } from '../../../utils/timeRules';
import { PlusOutlined, CheckOutlined, CloseOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { createGatePass, getGatePassByStatus, approveGatePass, rejectGatePass } from '../../../services/hr/gatePassService';
import { hasPermission } from '../../../utils/permissions';
import { LEAVE_STATUS, GATE_PASS_TYPE } from '../../../utils/hrConstants';
import useEmployeePicker from '../useEmployeePicker';
import PageHeader from '../../../components/PageHeader';
import useBusyAction from '../../../hooks/useBusyAction';

const statusMap = Object.fromEntries(LEAVE_STATUS.map((s) => [s.value, s]));

const GatePassList = () => {
  const { message, modal } = App.useApp();
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState([]);
  const [activeTab, setActiveTab] = useState('ALL');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const employees = useEmployeePicker();

  // Detail view for a single pass, opened by clicking its row.
  const [detailOpen, setDetailOpen] = useState(false);
  const [selected, setSelected] = useState(null);

  const canAdd = hasPermission('hr-attendance', 'add');
  const canApprove = hasPermission('hr-attendance', 'approve');
  const canReject = hasPermission('hr-attendance', 'reject');
  // Either right is enough to act on a pending request; the buttons
  // themselves are gated separately below.
  const canDecide = canApprove || canReject;
  // The id being approved, so only that row's Approve spins and the other
  // row actions wait until it settles.
  const { setBusy, busyProps } = useBusyAction();
  const approving = useRef(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const status = activeTab === 'ALL' ? undefined : activeTab;
      const result = await getGatePassByStatus(status);
      setData(result || []);
    } catch {
      setData([]); // don't leave the previous tab's rows looking like a success
      // axiosInstance already toasts the server's message; adding another here showed two.
    } finally {
      setLoading(false);
    }
  }, [activeTab]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleApprove = useCallback(async (id) => {
    // A double-click sent two approvals: the first succeeded and the second came
    // back as an "already approved" error, so the user saw both outcomes. The ref
    // stops the second click even before the button re-renders as busy.
    if (approving.current) return;
    approving.current = true;
    setBusy(`approve-${id}`);
    try {
      await approveGatePass(id);
      message.success('Gate pass approved');
      setDetailOpen(false);
      fetchData();
    } catch {
      // axiosInstance already toasts the server's message; adding another here showed two.
    } finally {
      approving.current = false;
      setBusy(null);
    }
  }, [fetchData, message, setBusy]);

  const openDetail = useCallback((record) => {
    setSelected(record);
    setDetailOpen(true);
  }, []);

  const handleReject = useCallback(async (id) => {
    // Miss punch has always asked for a reason here. Gate pass rejected without
    // one, so the requester was told no and never told why.
    let reason = '';
    modal.confirm({
      title: 'Reject Gate Pass?',
      content: (
        <div>
          <p style={{ marginBottom: 8 }}>The requester will see this reason.</p>
          <Input.TextArea
            rows={3}
            placeholder="Why is this being rejected?"
            onChange={(e) => { reason = e.target.value; }}
          />
        </div>
      ),
      okText: 'Reject',
      okButtonProps: { danger: true },
      onOk: async () => {
        // Miss punch refuses to reject without a reason; there is no argument for
        // gate pass being laxer about it.
        if (!reason.trim()) {
          message.error('A reason is required to reject');
          return Promise.reject(new Error('reason required'));
        }
        try {
          await rejectGatePass(id, reason.trim());
          message.success('Gate pass rejected');
          setDetailOpen(false);
          fetchData();
        } catch {
          // axiosInstance already toasts the server's message; adding another here showed two.
        }
      },
    });
  }, [fetchData, message, modal]);

  const handleSubmit = useCallback(async () => {
    try {
      const values = await form.validateFields();
      setSubmitting(true);
      const payload = {
        employeeId: values.employeeId,
        // The API fields are entryDate and entryType. Sending date/type left
        // both null, and entry_date is NOT NULL.
        entryDate: values.date.format('YYYY-MM-DD'),
        entryType: values.type,
        fromTime: values.fromTime.format('HH:mm'),
        toTime: values.toTime.format('HH:mm'),
        reason: values.reason,
        destination: values.destination || null,
      };
      await createGatePass(payload);
      message.success('Gate pass created');
      setDrawerOpen(false);
      form.resetFields();
      fetchData();
    } catch (err) {
      if (err.errorFields) return;
      // axiosInstance already toasts the server's message; adding another here showed two.
    } finally {
      setSubmitting(false);
    }
  }, [form, message, fetchData]);

  const columns = useMemo(() => [
    { title: 'Emp No', dataIndex: 'employeeNo', key: 'employeeNo', width: 100 },
    { title: 'Employee Name', dataIndex: 'employeeName', key: 'employeeName', width: 180 },
    {
      title: 'Date',
      dataIndex: 'entryDate',
      key: 'entryDate',
      width: 120,
      render: (val) => val ? dayjs(val).format('DD MMM YYYY') : '-',
    },
    {
      title: 'Type',
      dataIndex: 'entryType',
      key: 'entryType',
      width: 110,
      render: (val) => GATE_PASS_TYPE.find((g) => g.value === val)?.label || val,
    },
    { title: 'From', dataIndex: 'fromTime', key: 'fromTime', width: 90 },
    { title: 'To', dataIndex: 'toTime', key: 'toTime', width: 90 },
    // Two different reasons exist on this record. Naming the column after the
    // one it shows keeps it from reading as the rejection reason.
    { title: 'Request Reason', dataIndex: 'reason', key: 'reason', width: 200, ellipsis: true },
    { title: 'Destination', dataIndex: 'destination', key: 'destination', width: 150, ellipsis: true },
    {
      title: 'Status',
      dataIndex: 'status',
      key: 'status',
      width: 110,
      // A rejected row said only "Rejected" and gave no way to see why without
      // opening it. The reason hangs off the tag rather than taking a column.
      render: (val, record) => {
        const s = statusMap[val];
        const tag = s ? <Tag color={s.color}>{s.label}</Tag> : val;
        if (val !== 'REJECTED') return tag;
        return (
          <Tooltip title={record.rejectionReason || 'No reason was recorded.'}>
            <span style={{ cursor: 'help' }}>{tag}</span>
          </Tooltip>
        );
      },
    },
    {
      title: 'Actions',
      key: 'actions',
      width: 180,
      fixed: 'right',
      render: (_, record) => {
        if (record.status !== 'PENDING' || !canDecide) return null;
        return (
          <Space size="small">
            {canApprove && (
              <Button type="link" size="small" icon={<CheckOutlined />} {...busyProps(`approve-${record.id}`)} onClick={(e) => { e.stopPropagation(); handleApprove(record.id); }}>
                Approve
              </Button>
            )}
            {canReject && (
              <Button type="link" size="small" danger icon={<CloseOutlined />} {...busyProps(`reject-${record.id}`)} onClick={(e) => { e.stopPropagation(); handleReject(record.id); }}>
                Reject
              </Button>
            )}
          </Space>
        );
      },
    },
  ], [canApprove, canReject, canDecide, handleApprove, handleReject, busyProps]);

  const tabItems = useMemo(() => [
    { key: 'ALL', label: 'All' },
    { key: 'PENDING', label: 'Pending' },
    { key: 'APPROVED', label: 'Approved' },
    { key: 'REJECTED', label: 'Rejected' },
  ], []);

  return (
    <>
      <PageHeader
        title="Gate Pass"
        extra={
          canAdd && (
            <Button type="primary" icon={<PlusOutlined />} onClick={() => setDrawerOpen(true)}>
              New Gate Pass
            </Button>
          )
        }
      />
      <Tabs activeKey={activeTab} onChange={setActiveTab} items={tabItems} style={{ marginBottom: 16 }} />
      <Table
        columns={columns}
        dataSource={data}
        rowKey="id"
        loading={loading}
        scroll={{ x: 1240 }}
        size="small"
        pagination={{ pageSize: 25, showSizeChanger: true }}
        onRow={(record) => ({
          onClick: () => openDetail(record),
          style: { cursor: 'pointer' },
        })}
      />

      {/* Full detail for one pass, with its available actions. */}
      <Drawer
        title="Gate Pass"
        open={detailOpen}
        onClose={() => setDetailOpen(false)}
        size={460}
        extra={
          selected?.status === 'PENDING' && canDecide && (
            <Space>
              {canReject && (
                <Button danger icon={<CloseOutlined />} {...busyProps(`reject-${selected.id}`)} onClick={() => handleReject(selected.id)}>
                  Reject
                </Button>
              )}
              {canApprove && (
                <Button type="primary" icon={<CheckOutlined />} {...busyProps(`approve-${selected.id}`)} onClick={() => handleApprove(selected.id)}>
                  Approve
                </Button>
              )}
            </Space>
          )
        }
      >
        {selected && (
          <>
            <Descriptions column={1} bordered size="small">
              <Descriptions.Item label="Status">
                {statusMap[selected.status]
                  ? <Tag color={statusMap[selected.status].color}>{statusMap[selected.status].label}</Tag>
                  : selected.status}
              </Descriptions.Item>
              <Descriptions.Item label="Employee No">{selected.employeeNo || '-'}</Descriptions.Item>
              <Descriptions.Item label="Employee">{selected.employeeName || '-'}</Descriptions.Item>
              <Descriptions.Item label="Date">
                {selected.entryDate ? dayjs(selected.entryDate).format('DD MMM YYYY') : '-'}
              </Descriptions.Item>
              <Descriptions.Item label="Type">
                {GATE_PASS_TYPE.find((g) => g.value === selected.entryType)?.label || selected.entryType || '-'}
              </Descriptions.Item>
              <Descriptions.Item label="From">{selected.fromTime || '-'}</Descriptions.Item>
              <Descriptions.Item label="To">{selected.toTime || '-'}</Descriptions.Item>
              <Descriptions.Item label="Destination">{selected.destination || '-'}</Descriptions.Item>
              <Descriptions.Item label="Reason for Request">{selected.reason || '-'}</Descriptions.Item>
              {selected.status === 'REJECTED' && (
                <Descriptions.Item label="Reason for Rejection">
                  <span style={{ color: 'var(--error-color, #ff4d4f)', whiteSpace: 'pre-wrap' }}>
                    {selected.rejectionReason || 'No reason was recorded.'}
                  </span>
                </Descriptions.Item>
              )}
              <Descriptions.Item label="Raised On">
                {selected.createdAt ? dayjs(selected.createdAt).format('DD MMM YYYY HH:mm') : '-'}
              </Descriptions.Item>
              {selected.status !== 'PENDING' && (
                <Descriptions.Item label="Actioned On">
                  {selected.approvedAt ? dayjs(selected.approvedAt).format('DD MMM YYYY HH:mm') : '-'}
                </Descriptions.Item>
              )}
            </Descriptions>

            {selected.status === 'PENDING' && !canDecide && (
              <Alert
                type="info"
                showIcon
                style={{ marginTop: 16 }}
                title="You do not have permission to approve or reject requests."
              />
            )}
          </>
        )}
      </Drawer>

      <Drawer
        title="New Gate Pass"
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        size={480}
        afterOpenChange={(open) => { if (!open) form.resetFields(); }}
        extra={
          <Space>
            <Button onClick={() => setDrawerOpen(false)}>Cancel</Button>
            <Button type="primary" onClick={handleSubmit} loading={submitting}>Submit</Button>
          </Space>
        }
      >
        <Form form={form} layout="vertical">
          <Form.Item name="employeeId" label="Employee" rules={[{ required: true, message: 'Please select an employee' }]}>
            <Select
              showSearch
              optionFilterProp="label"
              placeholder="Select Employee"
              {...employees.selectProps}
            />
          </Form.Item>
          <Form.Item name="date" label="Date" rules={[{ required: true, message: 'Please select a date' }]}>
            <DateInput style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="type" label="Type" rules={[{ required: true, message: 'Please select type' }]}>
            <Select options={GATE_PASS_TYPE} placeholder="Select Type" />
          </Form.Item>
          <Form.Item name="fromTime" label="From Time" rules={[{ required: true, message: 'Please enter from time' }]}>
            <TimeInput />
          </Form.Item>
          {/* A gate pass is one outing on one day, so there is no crossing
              midnight to allow for - the return is simply after the exit. */}
          <Form.Item
            name="toTime"
            label="To Time"
            dependencies={['fromTime']}
            rules={[
              { required: true, message: 'Please enter to time' },
              afterRuleSameDay(() => form.getFieldValue('fromTime')),
            ]}
          >
            <TimeInput />
          </Form.Item>
          <Form.Item name="destination" label="Destination">
            <Input placeholder="Destination (optional)" />
          </Form.Item>
          <Form.Item name="reason" label="Reason for Request" rules={[{ required: true, message: 'Please enter a reason' }]}>
            <Input.TextArea rows={3} placeholder="Reason for gate pass" />
          </Form.Item>
        </Form>
      </Drawer>
    </>
  );
};

export default GatePassList;
