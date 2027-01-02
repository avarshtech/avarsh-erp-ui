import { useState, useEffect } from 'react';
import { App, Drawer, Form, Select, InputNumber, Input, Button, Space } from 'antd';
import DateInput from '../../../components/DateInput';
import dayjs from 'dayjs';
import { createLoan } from '../../../services/hr/loanService';
import useEmployeePicker from '../useEmployeePicker';
import { MAX_INSTALMENTS, emiError, startDateError, instalmentsError } from './loanRules';

// A loan's figures have to agree with each other. Nothing checked them, so a
// 10,000 loan saved with a 15,000 EMI and 12 instalments; payroll then took the
// whole loan out of one month's salary. `errorOf` gets the form's getFieldValue
// and the field's own value, and says nothing until the fields it reads are filled.
const agreesWith = (errorOf) => ({ getFieldValue }) => ({
  validator: (_, value) => {
    const error = errorOf(getFieldValue, value);
    return error ? Promise.reject(new Error(error)) : Promise.resolve();
  },
});

const LoanDrawer = ({ open, onClose, onSuccess }) => {
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const [submitting, setSubmitting] = useState(false);
  const employees = useEmployeePicker({ firstPage: 1000 });
  const { refresh: refreshEmployees } = employees;

  // Each New Loan starts blank, with the employee list as it is now
  useEffect(() => {
    if (!open) return;
    form.resetFields();
    refreshEmployees();
  }, [open, form, refreshEmployees]);

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      setSubmitting(true);
      const payload = {
        ...values,
        loanDate: values.loanDate?.format('YYYY-MM-DD'),
        dueStartDate: values.dueStartDate?.format('YYYY-MM-DD'),
        balance: values.amount,
      };
      await createLoan(payload);
      message.success('Loan created successfully');
      onSuccess?.();
    } catch (err) {
      if (err?.errorFields) return; // validation error
      // axiosInstance already toasts the server's message; adding another here showed two.
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Drawer
      title="New Loan"
      open={open}
      onClose={onClose}
      size={480}
      destroyOnHidden
      extra={
        <Space>
          <Button onClick={onClose}>Cancel</Button>
          <Button type="primary" loading={submitting} onClick={handleSubmit}>Save</Button>
        </Space>
      }
    >
      <Form form={form} layout="vertical" initialValues={{ loanDate: dayjs() }}>
        <Form.Item name="employeeId" label="Employee" rules={[{ required: true, message: 'Select an employee' }]}>
          <Select
            showSearch
            placeholder="Search employee..."
            loading={employees.loading}
            filterOption={(input, option) =>
              (option?.label ?? '').toLowerCase().includes(input.toLowerCase())
            }
            {...employees.selectProps}
          />
        </Form.Item>
        <Form.Item name="loanDate" label="Loan Date" rules={[{ required: true, message: 'Select loan date' }]}>
          <DateInput style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item name="amount" label="Loan Amount" rules={[{ required: true, message: 'Enter amount' }]}>
          <InputNumber style={{ width: '100%' }} min={1} prefix={'\u20B9'} formatter={(v) => v ? Number(v).toLocaleString('en-IN') : ''} />
        </Form.Item>
        <Form.Item
          name="dueStartDate"
          label="EMI Start Date"
          dependencies={['loanDate']}
          rules={[
            { required: true, message: 'Select start date' },
            agreesWith((get, v) => startDateError(get('loanDate'), v)),
          ]}
        >
          <DateInput style={{ width: '100%' }} />
        </Form.Item>
        <Form.Item
          name="emiAmount"
          label="EMI Amount"
          dependencies={['amount']}
          rules={[
            { required: true, message: 'Enter EMI amount' },
            agreesWith((get, v) => emiError(get('amount'), v)),
          ]}
        >
          <InputNumber style={{ width: '100%' }} min={1} prefix={'\u20B9'} formatter={(v) => v ? Number(v).toLocaleString('en-IN') : ''} />
        </Form.Item>
        <Form.Item
          name="totalInstallments"
          label="Total Installments"
          dependencies={['amount', 'emiAmount']}
          rules={[
            { required: true, message: 'Enter installments' },
            agreesWith((get, v) => instalmentsError(get('amount'), get('emiAmount'), v)),
          ]}
        >
          <InputNumber style={{ width: '100%' }} min={1} max={MAX_INSTALMENTS} />
        </Form.Item>
        <Form.Item name="purpose" label="Purpose">
          <Input.TextArea rows={3} placeholder="Loan purpose (optional)" maxLength={500} showCount />
        </Form.Item>
      </Form>
    </Drawer>
  );
};

export default LoanDrawer;
