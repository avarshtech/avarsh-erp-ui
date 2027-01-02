import { useState, useEffect, useRef, useCallback } from 'react';
import { App, Alert, Card, Form, Select, Button, InputNumber, Row, Col, Divider, Space, Spin, Descriptions, Tag } from 'antd';
import DateInput from '../../../components/DateInput';
import { CalculatorOutlined, CheckCircleOutlined, SaveOutlined } from '@ant-design/icons';
import { useNavigate, useParams } from 'react-router-dom';
import dayjs from 'dayjs';
import { calculateFnf, updateFnf, approveFnf, getFnfById, recalculateFnf } from '../../../services/hr/fnfService';
import { hasPermission } from '../../../utils/permissions';
import { searchEmployees } from '../../../services/hr/employeeService';
import { SEPARATION_REASONS, FNF_STATUS } from '../../../utils/hrConstants';
import { employeeOptions } from '../../../utils/hrLabels';
import PageHeader from '../../../components/PageHeader';
import { formatRupees } from '../../../utils/formatters';
import useUnsavedChanges from '../../../hooks/useUnsavedChanges';
import { toastUnlessHandled } from '../../../utils/apiError';

/**
 * Amounts the calculation always sets to nothing, so a figure in one of them was entered by hand.
 * The others may be adjusted too, but only these can be named for certain without a fresh derive.
 */
const HAND_ENTERED_AMOUNTS = [
  ['otherEarnings', 'Other Earnings'],
  ['noticePeriodRecovery', 'Notice Period Recovery'],
  ['otherDeductions', 'Other Deductions'],
];

const FnfForm = () => {
  const { message, modal } = App.useApp();
  const navigate = useNavigate();
  // This screen was reachable only while creating a settlement, so the
  // editable amounts existed for one visit and never again - coming back
  // through the list landed on the read-only statement.
  const { id } = useParams();
  const isEdit = Boolean(id);
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(false);
  const [employees, setEmployees] = useState([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [fnfData, setFnfData] = useState(null);
  // The amount fields are overrides. Until they are saved they exist only in
  // the form, so approving while dirty would silently approve the old figures.
  const [dirty, setDirty] = useState(false);
  // Back, the sidebar and closing the tab ask before unsaved amounts are dropped
  useUnsavedChanges(dirty);

  const canApprove = hasPermission('hr-fnf', 'approve');

  /**
   * Loads employees for the picker.
   *
   * This used to return early unless at least two characters had been typed, so
   * the dropdown was empty on open and looked as though no employees existed.
   * It now preloads, and a search narrows server side. Failures are shown
   * rather than swallowed - a failed search was indistinguishable from an empty
   * result.
   *
   * No status filter: F&F is settled for people who are leaving or have left,
   * so restricting to ACTIVE would hide exactly the ones being settled.
   */
  const loadEmployees = useCallback(async (search) => {
    setSearchLoading(true);
    try {
      const result = await searchEmployees({
        search: search && search.trim() ? search.trim() : undefined,
        size: 200,
      });
      setEmployees(Array.isArray(result) ? result : result?.content || []);
    } catch {
      setEmployees([]);
      // axiosInstance already toasts the server's message; adding another here showed two.
    } finally {
      setSearchLoading(false);
    }
  }, []);

  // onSearch fires on every keystroke, so hold off until typing pauses rather
  // than firing a request per character.
  const searchTimer = useRef(null);
  const handleEmployeeSearch = useCallback((search) => {
    clearTimeout(searchTimer.current);
    searchTimer.current = setTimeout(() => loadEmployees(search), 300);
  }, [loadEmployees]);

  useEffect(() => {
    loadEmployees();
    return () => clearTimeout(searchTimer.current);
  }, [loadEmployees]);

  const applyToForm = useCallback((result) => {
    setFnfData(result);
    form.setFieldsValue({
      employeeId: result.employeeId,
      lastWorkingDate: result.lastWorkingDate ? dayjs(result.lastWorkingDate) : null,
      separationReason: result.separationReason,
      pendingSalary: result.pendingSalary,
      elEncashmentAmount: result.elEncashmentAmount,
      bonusProrata: result.bonusProrata,
      gratuity: result.gratuity,
      otherEarnings: result.otherEarnings || 0,
      outstandingLoan: result.outstandingLoan,
      outstandingAdvance: result.outstandingAdvance,
      noticePeriodRecovery: result.noticePeriodRecovery,
      otherDeductions: result.otherDeductions || 0,
    });
    setDirty(false);
  }, [form]);

  useEffect(() => {
    if (!isEdit) return;
    setLoading(true);
    getFnfById(id)
      .then(applyToForm)
      .catch(() => { /* axiosInstance already toasts the server's message. */ })
      .finally(() => setLoading(false));
  }, [id, isEdit, applyToForm]);

  /** Re-derives every amount from the employee's data as it stands now. */
  const runRecalculate = useCallback(async (values) => {
    setLoading(true);
    try {
      const result = await recalculateFnf(fnfData.id, {
        lastWorkingDate: values.lastWorkingDate.format('YYYY-MM-DD'),
        separationReason: values.separationReason,
      });
      applyToForm(result);
      message.success('Recalculated from current data');
    } catch {
      // axiosInstance already toasts the server's message.
    } finally {
      setLoading(false);
    }
  }, [fnfData, applyToForm, message]);

  /**
   * The server replaces every amount, manual adjustments included, so the user confirms first and
   * is told which saved adjustments go (and that unsaved edits go too).
   */
  const handleRecalculate = useCallback(async () => {
    let values;
    try {
      values = await form.validateFields(['lastWorkingDate', 'separationReason']);
    } catch {
      return;
    }
    const handEntered = HAND_ENTERED_AMOUNTS.filter(([key]) => Number(fnfData?.[key]) > 0);
    modal.confirm({
      title: 'Recalculate from current data?',
      content: (
        <>
          <p style={{ marginBottom: 8 }}>
            Every amount is worked out again from the employee&apos;s salary, leave, loans and advances
            as they stand now. Amounts adjusted by hand on this settlement are replaced.
          </p>
          {handEntered.length > 0 && (
            <ul style={{ marginBottom: 8, paddingInlineStart: 20 }}>
              {handEntered.map(([key, label]) => (
                <li key={key}>{label} {formatRupees(fnfData[key])} goes back to {formatRupees(0)}</li>
              ))}
            </ul>
          )}
          {dirty && <p style={{ marginBottom: 0 }}>The unsaved changes on this screen are discarded as well.</p>}
        </>
      ),
      okText: 'Recalculate',
      okButtonProps: { danger: true },
      onOk: () => runRecalculate(values),
    });
  }, [form, fnfData, dirty, modal, runRecalculate]);

  const handleCalculate = useCallback(async () => {
    try {
      const values = await form.validateFields(['employeeId', 'lastWorkingDate', 'separationReason']);
      setLoading(true);
      const result = await calculateFnf({
        employeeId: values.employeeId,
        lastWorkingDate: values.lastWorkingDate.format('YYYY-MM-DD'),
        separationReason: values.separationReason,
      });
      setFnfData(result);
      // Populate override fields with calculated values
      form.setFieldsValue({
        pendingSalary: result.pendingSalary,
        elEncashmentAmount: result.elEncashmentAmount,
        bonusProrata: result.bonusProrata,
        gratuity: result.gratuity,
        otherEarnings: result.otherEarnings || 0,
        outstandingLoan: result.outstandingLoan,
        outstandingAdvance: result.outstandingAdvance,
        noticePeriodRecovery: result.noticePeriodRecovery,
        otherDeductions: result.otherDeductions || 0,
      });
      setDirty(false);
      message.success('F&F calculated successfully');
    } catch (err) {
      if (err?.errorFields) return;
      // axiosInstance already toasts the server's message; adding another here showed two.
    } finally {
      setLoading(false);
    }
  }, [form, message]);

  const handleSave = useCallback(async () => {
    if (!fnfData?.id) return null;
    const v = form.getFieldsValue();
    setLoading(true);
    try {
      const saved = await updateFnf(fnfData.id, {
        version: fnfData.version,
        pendingSalary: v.pendingSalary,
        elEncashmentAmount: v.elEncashmentAmount,
        bonusProrata: v.bonusProrata,
        gratuity: v.gratuity,
        otherEarnings: v.otherEarnings,
        outstandingLoan: v.outstandingLoan,
        outstandingAdvance: v.outstandingAdvance,
        noticePeriodRecovery: v.noticePeriodRecovery,
        otherDeductions: v.otherDeductions,
      });
      setFnfData(saved);
      setDirty(false);
      message.success('Settlement saved');
      return saved;
    } catch (err) {
      // A 409 already raised the conflict dialog; anything else the interceptor toasted.
      toastUnlessHandled(message, err, 'Failed to save the settlement');
      return null;
    } finally {
      setLoading(false);
    }
  }, [fnfData, form, message]);

  const handleApprove = useCallback(async () => {
    if (!fnfData?.id) return;
    setLoading(true);
    try {
      await approveFnf(fnfData.id);
      message.success('F&F settlement approved');
      navigate(`/hr/fnf/${fnfData.id}`);
    } catch {
      // axiosInstance already toasts the server's message; adding another here showed two.
    } finally {
      setLoading(false);
    }
  }, [fnfData, message, navigate]);

  // Watch earnings/deductions for net calculation
  const pendingSalary = Form.useWatch('pendingSalary', form) || 0;
  const elEncashmentAmount = Form.useWatch('elEncashmentAmount', form) || 0;
  const bonusProrata = Form.useWatch('bonusProrata', form) || 0;
  const gratuity = Form.useWatch('gratuity', form) || 0;
  const otherEarnings = Form.useWatch('otherEarnings', form) || 0;
  const outstandingLoan = Form.useWatch('outstandingLoan', form) || 0;
  const outstandingAdvance = Form.useWatch('outstandingAdvance', form) || 0;
  const noticePeriodRecovery = Form.useWatch('noticePeriodRecovery', form) || 0;
  const otherDeductions = Form.useWatch('otherDeductions', form) || 0;

  const totalEarnings = pendingSalary + elEncashmentAmount + bonusProrata + gratuity + otherEarnings;
  const totalDeductions = outstandingLoan + outstandingAdvance + noticePeriodRecovery + otherDeductions;
  const netSettlement = totalEarnings - totalDeductions;

  const isCalculated = fnfData?.status === 'CALCULATED';

  return (
    <>
      <PageHeader title={isEdit ? 'Edit F&F Settlement' : 'New F&F Settlement'} onBack={() => navigate('/hr/fnf')} />
      <Spin spinning={loading}>
        <Form form={form} layout="vertical" onValuesChange={() => { if (fnfData) setDirty(true); }}>
          <Card title="Employee Details" style={{ marginBottom: 16 }}>
            <Row gutter={24}>
              <Col xs={24} sm={12} md={8}>
                <Form.Item name="employeeId" label="Employee" rules={[{ required: true, message: 'Please select an employee' }]}>
                  <Select
                    showSearch
                    placeholder="Search employee by name or code"
                    filterOption={false}
                    onSearch={handleEmployeeSearch}
                    loading={searchLoading}
                    disabled={isEdit}
                    options={employeeOptions(employees)}
                    notFoundContent={searchLoading ? 'Searching…' : 'No matching employee'}
                  />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12} md={8}>
                <Form.Item name="lastWorkingDate" label="Last Working Date" rules={[{ required: true, message: 'Required' }]}>
                  <DateInput style={{ width: '100%' }} />
                </Form.Item>
              </Col>
              <Col xs={24} sm={12} md={8}>
                <Form.Item name="separationReason" label="Separation Reason" rules={[{ required: true, message: 'Required' }]}>
                  <Select placeholder="Select reason" options={SEPARATION_REASONS} />
                </Form.Item>
              </Col>
            </Row>
            {!fnfData && (
              <div style={{ textAlign: 'right' }}>
                <Button type="primary" icon={<CalculatorOutlined />} onClick={handleCalculate} loading={loading}>
                  Calculate
                </Button>
              </div>
            )}
          </Card>

          {fnfData && (
            <>
              <Row gutter={16}>
                <Col xs={24} md={12}>
                  <Card title="Earnings" style={{ marginBottom: 16 }}>
                    <Form.Item name="pendingSalary" label="Pending Salary">
                      <InputNumber style={{ width: '100%' }} min={0} precision={2} prefix={'\u20B9'} />
                    </Form.Item>
                    <Form.Item name="elEncashmentAmount" label="EL Encashment">
                      <InputNumber style={{ width: '100%' }} min={0} precision={2} prefix={'\u20B9'} />
                    </Form.Item>
                    <Form.Item name="bonusProrata" label="Bonus Pro-rata">
                      <InputNumber style={{ width: '100%' }} min={0} precision={2} prefix={'\u20B9'} />
                    </Form.Item>
                    <Form.Item name="gratuity" label="Gratuity">
                      <InputNumber style={{ width: '100%' }} min={0} precision={2} prefix={'\u20B9'} />
                    </Form.Item>
                    <Form.Item name="otherEarnings" label="Other Earnings">
                      <InputNumber style={{ width: '100%' }} min={0} precision={2} prefix={'\u20B9'} />
                    </Form.Item>
                    <Divider />
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600 }}>
                      <span>Total Earnings</span>
                      <span style={{ color: '#52c41a' }}>{formatRupees(totalEarnings)}</span>
                    </div>
                  </Card>
                </Col>
                <Col xs={24} md={12}>
                  <Card title="Deductions" style={{ marginBottom: 16 }}>
                    <Form.Item name="outstandingLoan" label="Outstanding Loan">
                      <InputNumber style={{ width: '100%' }} min={0} precision={2} prefix={'\u20B9'} />
                    </Form.Item>
                    <Form.Item name="outstandingAdvance" label="Outstanding Advance">
                      <InputNumber style={{ width: '100%' }} min={0} precision={2} prefix={'\u20B9'} />
                    </Form.Item>
                    <Form.Item name="noticePeriodRecovery" label="Notice Period Recovery">
                      <InputNumber style={{ width: '100%' }} min={0} precision={2} prefix={'\u20B9'} />
                    </Form.Item>
                    <Form.Item name="otherDeductions" label="Other Deductions">
                      <InputNumber style={{ width: '100%' }} min={0} precision={2} prefix={'\u20B9'} />
                    </Form.Item>
                    <Divider />
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600 }}>
                      <span>Total Deductions</span>
                      <span style={{ color: '#ff4d4f' }}>{formatRupees(totalDeductions)}</span>
                    </div>
                  </Card>
                </Col>
              </Row>

              <Card style={{ marginBottom: 16 }}>
                <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '16px 0' }}>
                  <span style={{ fontSize: 20, fontWeight: 700 }}>
                    Net Settlement: <span style={{ color: netSettlement >= 0 ? '#52c41a' : '#ff4d4f' }}>{formatRupees(netSettlement)}</span>
                  </span>
                </div>
              </Card>

              {dirty && (
                <Alert
                  type="warning"
                  showIcon
                  style={{ marginBottom: 16 }}
                  title="Unsaved changes"
                  description="These amounts have not been saved yet. Save them before approving, or the settlement will be approved with the previously stored figures."
                />
              )}

              {isCalculated && (
                <div style={{ textAlign: 'right' }}>
                  <Space>
                    {/* Re-derives from current loans, leave and advances, using
                        the dates in the panel above. */}
                    <Button
                      icon={<CalculatorOutlined />}
                      onClick={handleRecalculate}
                      loading={loading}
                      size="large"
                    >
                      Recalculate
                    </Button>
                    <Button
                      icon={<SaveOutlined />}
                      onClick={handleSave}
                      loading={loading}
                      size="large"
                      disabled={!dirty}
                    >
                      Save Changes
                    </Button>
                    {canApprove && (
                      <Button
                        type="primary"
                        icon={<CheckCircleOutlined />}
                        onClick={handleApprove}
                        loading={loading}
                        size="large"
                        disabled={dirty}
                      >
                        Approve F&F Settlement
                      </Button>
                    )}
                  </Space>
                </div>
              )}
            </>
          )}
        </Form>
      </Spin>
    </>
  );
};

export default FnfForm;
