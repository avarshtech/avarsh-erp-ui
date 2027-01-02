import { useState, useEffect, useCallback, useMemo } from 'react';
import { App, Table, Tag, Card, Row, Col, Statistic, Button, Modal, Form, Input, Select, Space, Alert, Collapse } from 'antd';
import DateInput from '../../../components/DateInput';
import { EyeOutlined } from '@ant-design/icons';
import { useParams, useNavigate } from 'react-router-dom';
import {
  getPayrollRunById, getPayrollRecords, markPayrollPaid,
  processPayrollRun, approvePayrollRun, validatePayrollRun, cancelPayrollRun, reopenPayrollRun,
} from '../../../services/hr/payrollService';
import { PAYMENT_MODES } from '../../../utils/hrConstants';
import { hasPermission } from '../../../utils/permissions';
import dayjs from 'dayjs';
import { PAYROLL_STATUS } from '../../../utils/hrConstants';
import PageHeader from '../../../components/PageHeader';
import SalaryRecordDrawer from './SalaryRecordDrawer';
import { formatRupees } from '../../../utils/formatters';

const statusMap = Object.fromEntries(PAYROLL_STATUS.map((s) => [s.value, s]));

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const PayrollRunView = () => {
  const { message, modal } = App.useApp();
  const { id } = useParams();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  // Clicking a row opens the derivation behind its figures.
  const [selectedRecord, setSelectedRecord] = useState(null);
  const [run, setRun] = useState(null);
  const [records, setRecords] = useState([]);
  const [payOpen, setPayOpen] = useState(false);
  const [paying, setPaying] = useState(false);
  const [payForm] = Form.useForm();

  const canUpdate = hasPermission('hr-payroll', 'update');
  const canApprove = hasPermission('hr-payroll', 'approve');
  const canCancel = hasPermission('hr-payroll', 'cancel');
  // Marking a run paid is the payer's right, not the editor's
  const canPay = hasPermission('hr-payroll', 'pay');

  const [advancing, setAdvancing] = useState(false);
  const [validation, setValidation] = useState(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const [runResult, recsResult] = await Promise.all([
        getPayrollRunById(id),
        getPayrollRecords(id),
      ]);
      setRun(runResult);
      setRecords(Array.isArray(recsResult) ? recsResult : recsResult?.content || []);
    } catch {
      // axiosInstance already toasts the server's message; adding another here showed two.
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const columns = useMemo(
    () => [
      { title: 'Emp No', dataIndex: 'employeeNo', key: 'employeeNo', width: 100 },
      { title: 'Name', dataIndex: 'employeeName', key: 'employeeName', width: 180 },
      { title: 'Payable Days', dataIndex: 'payableDays', key: 'payableDays', width: 110, align: 'right' },
      // There is no grossSalary on SalaryRecordDTO, so this column was empty on
      // every row. totalEarnings is the figure that belongs beside Deductions
      // and Net, because those three are what reconcile: earnings less
      // deductions is net. earnedGross excludes overtime and would not.
      { title: 'Earnings', dataIndex: 'totalEarnings', key: 'totalEarnings', width: 130, align: 'right', render: formatRupees },
      { title: 'PF', dataIndex: 'pfEmployee', key: 'pfEmployee', width: 90, align: 'right', render: formatRupees },
      { title: 'ESI', dataIndex: 'esiEmployee', key: 'esiEmployee', width: 90, align: 'right', render: formatRupees },
      { title: 'PT', dataIndex: 'professionalTax', key: 'professionalTax', width: 90, align: 'right', render: formatRupees },
      { title: 'Deductions', dataIndex: 'totalDeductions', key: 'totalDeductions', width: 120, align: 'right', render: formatRupees },
      { title: 'Net', dataIndex: 'netSalary', key: 'netSalary', width: 120, align: 'right', render: formatRupees },
      {
        title: 'Slip',
        key: 'slip',
        width: 70,
        fixed: 'right',
        render: (_, r) => (
          <Button
            type="link"
            size="small"
            icon={<EyeOutlined />}
            // Rows open the breakdown drawer, so the payslip link must not do both.
            onClick={(e) => { e.stopPropagation(); navigate(`/hr/payroll/slip/${r.id}`); }}
          />
        ),
      },
    ],
    [navigate],
  );

  const totals = useMemo(() => {
    const sum = (key) => records.reduce((acc, r) => acc + (Number(r[key]) || 0), 0);
    return { earnings: sum('totalEarnings'), deductions: sum('totalDeductions'), net: sum('netSalary') };
  }, [records]);

  const statusInfo = statusMap[run?.status];
  const monthYear = run ? `${MONTH_NAMES[(run.month || 1) - 1]} ${run.year}` : '';

  // A run left at DRAFT or PROCESSED used to be stranded: the wizard refuses to
  // re-initiate an existing period, and this page had no way to move it on. The
  // lifecycle is now driven from here so a run can be picked up at any point.
  const loadValidation = useCallback(async () => {
    if (!id) return;
    try {
      setValidation(await validatePayrollRun(id));
    } catch {
      setValidation(null);
    }
  }, [id]);

  const handleProcess = useCallback(async () => {
    if (validation && validation.blockingCount > 0) {
      message.error(`${validation.blockingCount} employee(s) cannot be paid. Resolve the blocking issues first.`);
      return;
    }
    setAdvancing(true);
    try {
      await processPayrollRun(id);
      message.success('Salaries processed');
      fetchData();
    } catch {
      // axiosInstance already toasts the server's message; adding another here showed two.
    } finally {
      setAdvancing(false);
    }
  }, [id, validation, message, fetchData]);

  const handleApprove = useCallback(async () => {
    modal.confirm({
      title: 'Approve this payroll run?',
      content: 'Approving commits the run: loan balances are reduced and advances are marked recovered.',
      okText: 'Approve',
      onOk: async () => {
        try {
          await approvePayrollRun(id);
          message.success('Payroll approved');
          fetchData();
        } catch {
          // axiosInstance already toasts the server's message; adding another here showed two.
        }
      },
    });
  }, [id, message, modal, fetchData]);

  useEffect(() => {
    if (run?.status === 'DRAFT') loadValidation();
  }, [run?.status, loadValidation]);

  // Only a draft or processed run can be cancelled. After approval the run has
  // already reduced loan balances and marked advances recovered, so discarding
  // it would need those reversed rather than simply dropped.
  const handleCancel = useCallback(() => {
    let reason = '';
    modal.confirm({
      title: 'Cancel this payroll run?',
      content: (
        <>
          <p style={{ marginTop: 0 }}>
            The calculated salaries are discarded and the period becomes free to start again.
          </p>
          <Input.TextArea
            rows={3}
            placeholder="Reason (optional)"
            onChange={(e) => { reason = e.target.value; }}
          />
        </>
      ),
      okText: 'Cancel Run',
      okButtonProps: { danger: true },
      cancelText: 'Keep',
      onOk: async () => {
        try {
          await cancelPayrollRun(id, reason.trim() || undefined);
          message.success('Payroll run cancelled');
          fetchData();
        } catch {
          // axiosInstance already toasts the server's message; adding another here showed two.
        }
      },
    });
  }, [id, message, modal, fetchData]);

  // Approval commits the recoveries, which is why cancelling after it is refused -
  // but that left an approved run as a dead end, and a month that could not be run
  // again however wrong it turned out to be. Reopening gives the recoveries back and
  // puts the run where it was before approval.
  const handleReopen = useCallback(() => {
    let reason = '';
    modal.confirm({
      title: 'Reopen this payroll run?',
      width: 520,
      content: (
        <>
          <p style={{ marginTop: 0 }}>
            The loan and advance recoveries this run posted are given back, and it returns to
            <strong> Processed</strong> — where it was before it was approved. Process it again to
            work it out afresh, or cancel it to free the month.
          </p>
          <p style={{ opacity: 0.7 }}>
            The salaries already calculated are kept until you process it again. Nobody is paid
            twice: this run has not been marked paid.
          </p>
          <Input.TextArea
            rows={3}
            placeholder="Why it is being reopened (optional)"
            onChange={(e) => { reason = e.target.value; }}
          />
        </>
      ),
      okText: 'Reopen',
      cancelText: 'Leave approved',
      onOk: async () => {
        try {
          await reopenPayrollRun(id, reason.trim() || undefined);
          message.success('Approval taken back — the run is processed again');
          fetchData();
        } catch {
          // axiosInstance already toasts the server's message; adding another here showed two.
        }
      },
    });
  }, [id, message, modal, fetchData]);

  const handleMarkPaid = useCallback(async () => {
    try {
      const values = await payForm.validateFields();
      setPaying(true);
      await markPayrollPaid(id, {
        paymentDate: values.paymentDate.format('YYYY-MM-DD'),
        reference: values.reference,
        mode: values.mode,
      });
      message.success('Payroll marked as paid');
      setPayOpen(false);
      payForm.resetFields();
      fetchData();
    } catch (err) {
      if (err?.errorFields) return;
      // axiosInstance already toasts the server's message; adding another here showed two.
    } finally {
      setPaying(false);
    }
  }, [id, payForm, message, fetchData]);

  return (
    <>
      <PageHeader
        title={`Payroll Run — ${monthYear}`}
        onBack={() => navigate('/hr/payroll')}
        extra={
          <Space>
            {statusInfo && <Tag color={statusInfo.color}>{statusInfo.label}</Tag>}
            {run?.status === 'DRAFT' && canUpdate && (
              <Button
                type="primary"
                loading={advancing}
                onClick={handleProcess}
                disabled={validation ? validation.blockingCount > 0 : false}
                title={validation && validation.blockingCount > 0
                  ? 'Resolve the blocking issues listed below before processing'
                  : undefined}
              >
                Process Salaries
              </Button>
            )}
            {/* Re-process is the editor's, as Process Salaries is; Approve only the approver's (the server
                checks hr-payroll approve, so an editor was offered a button that could only fail) */}
            {run?.status === 'PROCESSED' && canUpdate && (
              <Button loading={advancing} onClick={handleProcess}>Re-process</Button>
            )}
            {run?.status === 'PROCESSED' && canApprove && (
              <Button type="primary" onClick={handleApprove}>Approve</Button>
            )}
            {run?.status === 'APPROVED' && canCancel && (
              <Button onClick={handleReopen}>Reopen</Button>
            )}
            {run?.status === 'APPROVED' && canPay && (
              <Button type="primary" onClick={() => setPayOpen(true)}>Mark as Paid</Button>
            )}
            {['DRAFT', 'PROCESSED'].includes(run?.status) && canCancel && (
              <Button danger onClick={handleCancel}>Cancel Run</Button>
            )}
          </Space>
        }
      />
      {run?.status === 'DRAFT' && (
        <Alert
          type={validation && validation.blockingCount > 0 ? 'error' : 'info'}
          showIcon
          style={{ marginBottom: 16 }}
          title={
            validation && validation.blockingCount > 0
              ? `${validation.blockingCount} employee(s) cannot be paid`
              : 'This run has not been processed yet'
          }
          description={
            validation && validation.blockingCount > 0
              ? 'Processing skips these employees silently, so they would not be paid. Fix them, then process.'
              : validation
                ? `${validation.payableEmployees} of ${validation.totalEmployees} employees are ready. Process when you are.`
                : 'No salaries have been calculated. Process the run to continue.'
          }
        />
      )}
      {/*
        The wizard lists who each problem belongs to; opening the same draft
        from the payroll list gave only a count. So a draft that could not be
        processed said two employees were a problem and left you to work out
        which two, on the screen you land on when resuming.
      */}
      {run?.status === 'DRAFT' && validation?.issues?.length > 0 && (
        <Collapse
          style={{ marginBottom: 16 }}
          items={[{
            key: 'issues',
            label: `Details (${validation.issues.length})`,
            children: (
              <Table
                rowKey={(r) => `${r.employeeId ?? 'run'}-${r.code}-${validation.issues.indexOf(r)}`}
                dataSource={validation.issues}
                size="small"
                pagination={{ pageSize: 8, showSizeChanger: false }}
                columns={[
                  {
                    title: '', dataIndex: 'severity', key: 'severity', width: 96,
                    render: (v) => <Tag color={v === 'BLOCKING' ? 'error' : 'warning'}>{v}</Tag>,
                  },
                  { title: 'Emp No', dataIndex: 'employeeNo', key: 'employeeNo', width: 100, render: (v) => v || '—' },
                  { title: 'Employee', dataIndex: 'employeeName', key: 'employeeName', width: 160, ellipsis: true, render: (v) => v || '—' },
                  { title: 'Problem', dataIndex: 'message', key: 'message' },
                ]}
              />
            ),
          }]}
        />
      )}
      {run?.status === 'PROCESSED' && (
        <Alert
          type="warning"
          showIcon
          style={{ marginBottom: 16 }}
          title="Processed but not approved"
          description="Nothing is committed yet. Loan balances and advances update only on approval, so this run can still be re-processed."
        />
      )}
      {run?.status === 'PROCESSED' && !canApprove && (
        <Alert
          type="info"
          showIcon
          style={{ marginBottom: 16 }}
          title="This run is ready for approval"
          description="You do not have permission to approve a payroll run. Someone with the Approve right on Payroll can finalise it."
        />
      )}
      <Row gutter={[16, 16]} style={{ marginBottom: 16 }}>
        <Col xs={12} sm={6}>
          <Card size="small"><Statistic title="Employees" value={run?.totalEmployees || records.length} /></Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card size="small"><Statistic title="Total Earnings" value={totals.earnings} precision={2} prefix={'\u20B9'} /></Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card size="small"><Statistic title="Total Deductions" value={totals.deductions} precision={2} prefix={'\u20B9'} /></Card>
        </Col>
        <Col xs={12} sm={6}>
          <Card size="small"><Statistic title="Total Net" value={totals.net} precision={2} prefix={'\u20B9'} styles={{ content: { color: '#3f8600' } }} /></Card>
        </Col>
      </Row>
      <Table
        rowKey="id"
        loading={loading}
        dataSource={records}
        columns={columns}
        scroll={{ x: 1100 }}
        pagination={false}
        size="small"
        onRow={(r) => ({
          onClick: () => setSelectedRecord(r),
          style: { cursor: 'pointer' },
        })}
        summary={() => (
          <Table.Summary fixed>
            <Table.Summary.Row>
              <Table.Summary.Cell index={0} colSpan={3}><strong>Totals</strong></Table.Summary.Cell>
              <Table.Summary.Cell index={3} align="right"><strong>{formatRupees(totals.earnings)}</strong></Table.Summary.Cell>
              <Table.Summary.Cell index={4} colSpan={3} />
              <Table.Summary.Cell index={7} align="right"><strong>{formatRupees(totals.deductions)}</strong></Table.Summary.Cell>
              <Table.Summary.Cell index={8} align="right"><strong>{formatRupees(totals.net)}</strong></Table.Summary.Cell>
              <Table.Summary.Cell index={9} />
            </Table.Summary.Row>
          </Table.Summary>
        )}
      />

      <Modal
        title="Mark Payroll as Paid"
        open={payOpen}
        onCancel={() => setPayOpen(false)}
        onOk={handleMarkPaid}
        confirmLoading={paying}
        okText="Confirm Payment"
        destroyOnHidden
        // the form store outlives the unmounted fields, so a cancelled entry would come back (U363)
        afterClose={() => payForm.resetFields()}
      >
        <p style={{ color: 'rgba(0,0,0,0.55)', marginTop: 0 }}>
          Records that the money has actually been transferred. A paid run cannot be changed afterwards.
        </p>
        <Form form={payForm} layout="vertical" initialValues={{ paymentDate: dayjs(), mode: 'BANK_TRANSFER' }}>
          <Form.Item name="paymentDate" label="Payment Date" rules={[{ required: true, message: 'Payment date is required' }]}>
            <DateInput style={{ width: '100%' }} />
          </Form.Item>
          <Form.Item name="mode" label="Payment Mode" rules={[{ required: true, message: 'Payment mode is required' }]}>
            <Select options={PAYMENT_MODES} />
          </Form.Item>
          <Form.Item name="reference" label="Reference" extra="Bank transaction or cheque number, for reconciliation">
            <Input maxLength={100} />
          </Form.Item>
        </Form>
      </Modal>

      <SalaryRecordDrawer
        record={selectedRecord}
        open={Boolean(selectedRecord)}
        onClose={() => setSelectedRecord(null)}
      />
    </>
  );
};

export default PayrollRunView;
