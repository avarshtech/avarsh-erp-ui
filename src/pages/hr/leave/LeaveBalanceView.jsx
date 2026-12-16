import { useState, useEffect, useMemo, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { App, Table, Select, Row, Col, Spin, Button } from 'antd';
import dayjs from 'dayjs';
import { getLeaveBalancesBulk } from '../../../services/hr/leaveService';
import { searchEmployees } from '../../../services/hr/employeeService';
import { getActiveUnits } from '../../../services/master/unitService';
import { useBranch } from '../../../context/BranchContext';
import { getActiveDepartmentsByUnit } from '../../../services/master/hrMasterService';
import { unitOptions } from '../../../utils/hrLabels';
import PageHeader from '../../../components/PageHeader';
import useServerList from '../../../hooks/useServerList';
import { toastUnlessHandled } from '../../../utils/apiError';

const EMPTY_PAGE = { content: [], totalElements: 0 };
const BALANCE_FILTERS = { year: dayjs().year(), unitId: undefined, departmentId: undefined };
const BALANCE_LIST_OPTIONS = { pageSize: 50 };

/**
 * One page of the unit's active employees, with their balances for the year.
 *
 * The grid used to fetch one list of at most 500 employees and page it in the browser, so in a larger unit the
 * rest were silently missing (U365). The server now pages the employees, and the balances are asked for that
 * page only: one request for the page, as before, and within the bulk endpoint's limit of 500 employees.
 */
const fetchBalancePage = async ({ page, size, unitId, departmentId, year }) => {
  if (!unitId) return EMPTY_PAGE;
  const result = await searchEmployees({ unitId, departmentId, status: 'ACTIVE', page: page - 1, size });
  const employees = result?.content || [];
  if (!employees.length) return { content: [], totalElements: result?.totalElements ?? 0 };

  // A failure here must not look like an employee who has taken no leave, so it fails the whole page.
  const balances = await getLeaveBalancesBulk(employees.map((e) => e.id), year);
  const byEmployee = new Map();
  (Array.isArray(balances) ? balances : []).forEach((b) => {
    if (!byEmployee.has(b.employeeId)) byEmployee.set(b.employeeId, []);
    byEmployee.get(b.employeeId).push(b);
  });

  const content = employees.map((employee) => {
    const own = byEmployee.get(employee.id) || [];
    const row = {
      key: employee.id,
      employeeNo: employee.employeeNo,
      employeeName: employee.fullName,
      balances: own,
    };
    // closingBalance is the field the API returns; the grid read "balance",
    // which does not exist on the DTO, so every cell rendered empty.
    own.forEach((b) => {
      row[`lt_${b.leaveTypeId}`] = b.closingBalance;
    });
    return row;
  });
  return { content, totalElements: result?.totalElements ?? content.length };
};

const LeaveBalanceView = () => {
  const { message } = App.useApp();
  const navigate = useNavigate();
  // Units of the working branch only; "All branches" lists every unit
  const { activeBranchId } = useBranch();
  const [units, setUnits] = useState([]);
  // The departments of the unit they were loaded for; another unit shows none until its own arrive
  const [unitDepartments, setUnitDepartments] = useState({ unitId: null, list: [] });
  // A failed load empties the grid, as before, rather than leave the previous filter's balances under the new one
  const fetchPage = useCallback(async (args) => {
    try {
      return await fetchBalancePage(args);
    } catch (e) {
      toastUnlessHandled(message, e, 'Could not load leave balances');
      return EMPTY_PAGE;
    }
  }, [message]);
  const {
    rows, total, loading, filters, setFilter, pagination, onTableChange,
  } = useServerList(fetchPage, BALANCE_FILTERS, 'Could not load leave balances', BALANCE_LIST_OPTIONS);
  const { year, unitId, departmentId } = filters;

  useEffect(() => {
    getActiveUnits(activeBranchId || undefined).then(setUnits).catch(() => {});
  }, [activeBranchId]);

  useEffect(() => {
    if (!unitId) return;
    getActiveDepartmentsByUnit(unitId).then((list) => setUnitDepartments({ unitId, list: list || [] })).catch(() => {});
  }, [unitId]);
  const departments = unitId && unitDepartments.unitId === unitId ? unitDepartments.list : [];

  // A new unit starts with all its departments
  const handleUnitChange = (value) => {
    setFilter('unitId')(value);
    setFilter('departmentId')(undefined);
  };

  // Columns for the leave types the page's balances carry, in the order the API lists them
  const leaveTypeNames = useMemo(() => {
    const typeSet = new Map();
    rows.forEach((row) => (row.balances || []).forEach((b) => {
      if (!typeSet.has(b.leaveTypeId)) {
        typeSet.set(b.leaveTypeId, b.leaveTypeName || `Type ${b.leaveTypeId}`);
      }
    }));
    return Array.from(typeSet.entries()).map(([id, name]) => ({ id, name }));
  }, [rows]);

  const yearOptions = useMemo(() => {
    const currentYear = dayjs().year();
    return Array.from({ length: 5 }, (_, i) => ({
      value: currentYear - 2 + i,
      label: String(currentYear - 2 + i),
    }));
  }, []);

  const columns = useMemo(() => {
    const baseCols = [
      { title: 'Emp No', dataIndex: 'employeeNo', key: 'employeeNo', width: 100, fixed: 'left' },
      { title: 'Employee Name', dataIndex: 'employeeName', key: 'employeeName', width: 180, fixed: 'left' },
    ];
    const typeCols = leaveTypeNames.map((lt) => ({
      title: lt.name,
      dataIndex: `lt_${lt.id}`,
      key: `lt_${lt.id}`,
      width: 100,
      align: 'center',
      render: (val) => val ?? '-',
    }));
    return [...baseCols, ...typeCols];
  }, [leaveTypeNames]);

  return (
    <>
      <PageHeader
        title="Leave Balances"
        extra={
          <Button type="link" onClick={() => navigate('/hr/leaves')}>
            Leave Applications
          </Button>
        }
      />
      <Row gutter={16} style={{ marginBottom: 16 }}>
        <Col xs={24} sm={6} md={4}>
          <Select
            value={year}
            onChange={setFilter('year')}
            options={yearOptions}
            style={{ width: '100%' }}
          />
        </Col>
        <Col xs={24} sm={8} md={6}>
          <Select
            placeholder="Select Unit"
            allowClear
            style={{ width: '100%' }}
            value={unitId}
            onChange={handleUnitChange}
            options={unitOptions(units)}
          />
        </Col>
        <Col xs={24} sm={8} md={6}>
          <Select
            placeholder="Select Department"
            allowClear
            style={{ width: '100%' }}
            value={departmentId}
            onChange={setFilter('departmentId')}
            options={departments.map((d) => ({ value: d.id, label: d.name }))}
            disabled={!unitId}
          />
        </Col>
      </Row>
      <Spin spinning={loading}>
        <Table
          columns={columns}
          dataSource={rows}
          rowKey="key"
          scroll={{ x: 400 + leaveTypeNames.length * 100 }}
          size="small"
          bordered
          pagination={{ ...pagination, total, showSizeChanger: true }}
          onChange={onTableChange}
        />
      </Spin>
    </>
  );
};

export default LeaveBalanceView;
