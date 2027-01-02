import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  App, Drawer, Form, Button, Space, Input, Table,
} from 'antd';
import { FormSelect } from '../../../components/form';
import useSewingMasters from '../../../hooks/useSewingMasters';
import useServerPicker from '../../../hooks/useServerPicker';
import { searchEmployees } from '../../../services/hr/employeeService';
import { saveOperator } from '../../../services/production/sewingService';
import { toastUnlessHandled } from '../../../utils/apiError';

const STATUS_OPTIONS = [
  { value: 'ACTIVE', label: 'Active' },
  { value: 'ON_LEAVE', label: 'On leave' },
  { value: 'INACTIVE', label: 'Inactive' },
];

// Active employees, the first page and then what the server finds for a name or number typed.
const fetchEmployees = (search) => searchEmployees({ search, status: 'ACTIVE', size: 50 }).then((page) => page.content);
const employeeLabel = (e) => `${e.employeeNo} · ${e.fullName}${e.departmentName ? ` (${e.departmentName})` : ''}`;

/**
 * PRD 5.1 — enrol an employee as a sewing operator, or keep an operator's line, operations, machines and skill
 * grades current. Identity (code, name, joining) comes from the HR record, so a saved operator's employee is fixed.
 */
const OperatorDrawer = ({
  open, operator, enrolledEmployeeIds, onClose, onSaved,
}) => {
  const { message } = App.useApp();
  const [form] = Form.useForm();
  const [saving, setSaving] = useState(false);
  const [skills, setSkills] = useState({});
  const {
    operations, lineOptions, machineOptions, operationOptions, options,
  } = useSewingMasters();
  const gradeOptions = options('SKILL_GRADE');
  const employees = useServerPicker(fetchEmployees);

  useEffect(() => {
    if (!open) return;
    form.resetFields();
    if (operator) {
      form.setFieldsValue({
        employeeId: operator.employeeId, lineId: operator.lineId, primaryOperationId: operator.primaryOperationId,
        machineTypeIds: operator.machineTypeIds || [], status: operator.status, remarks: operator.remarks,
      });
    } else {
      form.setFieldsValue({ status: 'ACTIVE', machineTypeIds: [] });
    }
  }, [open, operator, form]);

  // Grades come back keyed by operation name and are saved keyed by operation id.
  const savedSkills = useMemo(() => Object.fromEntries(operations
    .filter((op) => operator?.grades?.[op.name])
    .map((op) => [op.id, operator.grades[op.name]])), [operations, operator]);
  const grades = useMemo(() => ({ ...savedSkills, ...skills }), [savedSkills, skills]);
  const setGrade = useCallback((operationId, grade) => setSkills((prev) => ({ ...prev, [operationId]: grade ?? null })), []);

  // An employee already enrolled is not offered again: the API refuses a second enrolment.
  const employeeOptions = useMemo(() => (operator
    ? [{ value: operator.employeeId, label: `${operator.code} · ${operator.name}` }]
    : employees.rows.filter((e) => !enrolledEmployeeIds?.has(e.id))
      .map((e) => ({ value: e.id, label: employeeLabel(e) }))), [operator, employees.rows, enrolledEmployeeIds]);

  const close = useCallback(() => { setSkills({}); onClose(); }, [onClose]);

  const handleSave = async () => {
    let values;
    try { values = await form.validateFields(); } catch { return; }
    setSaving(true);
    try {
      const saved = await saveOperator({
        id: operator?.id,
        version: operator?.version,
        ...values,
        skills: Object.fromEntries(Object.entries(grades).filter(([, g]) => g)),
      });
      message.success(operator ? `${saved.code} updated` : `${saved.code} · ${saved.name} enrolled`);
      setSkills({});
      onSaved();
    } catch (e) {
      toastUnlessHandled(message, e, 'Failed to save the operator');
    } finally { setSaving(false); }
  };

  const skillColumns = [
    { title: 'Operation', dataIndex: 'name' },
    {
      title: 'Grade', key: 'grade', width: 200,
      render: (_, op) => (
        <FormSelect size="small" style={{ width: 180 }} placeholder="Not trained" aria-label={`Grade for ${op.name}`}
          value={grades[op.id] ?? null} options={gradeOptions} onChange={(g) => setGrade(op.id, g)} />
      ),
    },
  ];

  return (
    <Drawer
      title={operator ? `Operator — ${operator.code} · ${operator.name}` : 'Enrol Operator'}
      size={640}
      open={open}
      onClose={close}
      destroyOnHidden
      footer={(
        <Space style={{ float: 'right' }}>
          <Button onClick={close}>Cancel</Button>
          <Button type="primary" loading={saving} onClick={handleSave}>{operator ? 'Save' : 'Enrol'}</Button>
        </Space>
      )}
    >
      <Form form={form} layout="vertical">
        <Form.Item name="employeeId" label="Employee" rules={[{ required: true, message: 'Select the employee to enrol' }]}
          extra={operator ? undefined : 'Code, name and joining date come from the HR record'}>
          <FormSelect placeholder="Search active employees by name or number" disabled={Boolean(operator)}
            options={employeeOptions} onSearch={employees.onSearch} onOpenChange={employees.onOpenChange}
            notFoundContent={employees.loading ? 'Loading employees…' : 'No active employee left to enrol matches'} />
        </Form.Item>
        <Space size="middle" style={{ width: '100%' }} wrap>
          <Form.Item name="lineId" label="Line" style={{ minWidth: 180 }}>
            <FormSelect placeholder="Select line" options={lineOptions} />
          </Form.Item>
          <Form.Item name="primaryOperationId" label="Primary Operation" style={{ minWidth: 220 }}>
            <FormSelect placeholder="Operation normally run" options={operationOptions} />
          </Form.Item>
          <Form.Item name="status" label="Status" style={{ minWidth: 140 }}>
            <FormSelect variant="default" allowClear={false} options={STATUS_OPTIONS} />
          </Form.Item>
        </Space>
        <Form.Item name="machineTypeIds" label="Machines">
          <FormSelect variant="multi" placeholder="Machine types the operator is competent on" options={machineOptions} />
        </Form.Item>
        <Form.Item name="remarks" label="Remarks">
          <Input.TextArea rows={2} maxLength={500} />
        </Form.Item>
      </Form>
      <div style={{ fontWeight: 600, marginBottom: 8 }}>Skill grades</div>
      <Table rowKey="id" size="small" columns={skillColumns} dataSource={operations} pagination={false}
        scroll={{ y: 300 }} locale={{ emptyText: 'No operations in the operation library' }} />
    </Drawer>
  );
};

export default OperatorDrawer;
