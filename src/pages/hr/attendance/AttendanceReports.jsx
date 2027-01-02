import { useState, useEffect, useCallback, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { App, Button, Card, Space, Typography } from 'antd';
import dayjs from 'dayjs';
import {
  downloadAttendanceTemplate, parseAttendanceFile, triggerBrowserDownload,
  getCurrentAttendanceReport, deleteAttendanceReport,
} from '../../../services/hr/attendanceService';
import { getActiveUnits } from '../../../services/master/unitService';
import { useBranch } from '../../../context/BranchContext';
import { ArrowRightOutlined } from '@ant-design/icons';
import PageHeader from '../../../components/PageHeader';
import AttendanceUploadBar from './AttendanceUploadBar';
import AttendanceReportList from './AttendanceReportList';
import AttendanceParseSummary from './AttendanceParseSummary';
import { useAttendanceReports } from './useAttendanceReports';
import { monthSpan } from './attendanceRows';
import { handOff } from './attendanceHandoff';
import { toastUnlessHandled } from '../../../utils/apiError';
import { downloadFileAsBlob } from '../../../services/core/fileService';

const { Text } = Typography;

/**
 * Where a month comes in, and every month that already has.
 *
 * <p>The upload lives here rather than on the entry screen because this is the screen about
 * months: you choose the unit and the month, add that month's export, and it is kept. The entry
 * screen is about the days themselves - correcting them and saving them - and had the upload bar
 * sitting above the grid pushing the work down the page on every visit.</p>
 *
 * <p>Reading does both halves of the job: the file is archived against the month, and its rows are
 * handed to the entry screen to be reviewed and saved. Nothing is written to attendance until
 * somebody saves them there.</p>
 */
const AttendanceReports = () => {
  const { message, modal } = App.useApp();
  const location = useLocation();
  const navigate = useNavigate();
  const { activeBranchId } = useBranch();

  const [units, setUnits] = useState([]);
  const [unitId, setUnitId] = useState(location.state?.unitId);
  const [year, setYear] = useState(() => dayjs().year());
  const [month, setMonth] = useState(() => dayjs().month() + 1);

  const [file, setFile] = useState(null);
  const [fileRead, setFileRead] = useState(null);
  const [parsing, setParsing] = useState(false);
  // What the last read made of the file. Shown here, where the file was read - finding out
  // that two rows failed on the screen you were sent to afterwards is finding out too late.
  const [parseStats, setParseStats] = useState(null);
  // The rows themselves, held until somebody takes them to the grid. Not in state: nothing
  // on this screen renders them, and a month of a real export is thousands of rows.
  const lastParse = useRef(null);

  const { reports, loading, refresh } = useAttendanceReports(unitId);

  useEffect(() => {
    getActiveUnits(activeBranchId || undefined).then(setUnits).catch(() => {});
  }, [activeBranchId]);

  // Changing the unit or the month changes what reading would mean, so the file becomes
  // readable again rather than staying stuck at "File Read".
  useEffect(() => { setFileRead(null); }, [unitId, year, month]);

  const handleDownloadTemplate = useCallback(async () => {
    const { from, to } = monthSpan(year, month);
    try {
      const blob = await downloadAttendanceTemplate({ unitId, periodFrom: from, periodTo: to });
      triggerBrowserDownload(blob, 'attendance-template.xlsx');
    } catch {
      // axiosInstance already toasts the server's message.
    }
  }, [unitId, year, month]);

  const readFile = useCallback(async () => {
    const { from, to } = monthSpan(year, month);
    setParsing(true);
    try {
      const parsed = await parseAttendanceFile({
        file, unitId, periodFrom: from, periodTo: to, year, month,
      });
      setFileRead(file);
      lastParse.current = parsed;
      refresh();
      setParseStats({
        totalRows: parsed.totalRows, validRows: parsed.validRows,
        warningRows: parsed.warningRows, errorRows: parsed.errorRows,
        issues: parsed.issues ?? [],
      });
      if (parsed.errorRows > 0) {
        message.warning(`${parsed.errorRows} row(s) have errors and will not be saved`);
      } else {
        message.success(`${parsed.validRows} row(s) read from the file`);
      }
      // The file is kept here. The rows wait for the entry screen, which is where they are
      // corrected and saved - but the reader stays here first, to see what came of the read.
    } catch {
      // axiosInstance already toasts the server's message.
    } finally {
      setParsing(false);
    }
  }, [file, unitId, year, month, message, refresh]);

  /** Take the rows read here over to the grid, where they are corrected and saved. */
  const reviewRows = useCallback(() => {
    if (!lastParse.current) return;
    handOff({ unitId, year, month, parsed: lastParse.current });
    navigate('/hr/attendance/import', { state: { unitId } });
  }, [unitId, year, month, navigate]);

  /**
   * Read, but ask first if the month already has a file.
   *
   * One file per unit per month, and a second replaces the first outright - so the question is
   * asked before anything is overwritten, naming what is there and when it was read.
   */
  const handleRead = useCallback(async () => {
    if (!file || !unitId) return;
    let existing = null;
    try {
      existing = await getCurrentAttendanceReport(unitId, year, month);
    } catch {
      // Not knowing must not stop the read; the server still enforces one file a month.
    }
    if (!existing) {
      readFile();
      return;
    }
    modal.confirm({
      title: `Replace ${existing.monthName} ${existing.year}'s report?`,
      content: `${existing.originalFilename} was read on `
        + `${dayjs(existing.readAt).format('DD-MMM-YYYY HH:mm')}. Reading this file replaces it, `
        + 'and the file it replaces is deleted.',
      okText: 'Replace and read',
      okButtonProps: { danger: true },
      onOk: readFile,
    });
  }, [file, unitId, year, month, modal, readFile]);

  /** Which row's file is being fetched, so its own button shows the wait and not every row's. */
  const [downloading, setDownloading] = useState(null);

  /** The stored file itself, through the API client so the token goes with it. */
  const download = useCallback(async (report) => {
    setDownloading(report.id);
    try {
      const blob = await downloadFileAsBlob(report.fileId);
      triggerBrowserDownload(blob, report.originalFilename || 'attendance-report.xls');
    } catch (e) {
      toastUnlessHandled(message, e, 'Could not download the file');
    } finally {
      setDownloading(null);
    }
  }, [message]);

  /**
   * Forgets a month's file.
   *
   * <p>The month it was read for becomes empty again, so the next read of it is not a replacement
   * and asks nothing. The attendance saved from it stays: this is the paper, not the record.</p>
   */
  const removeReport = useCallback(async (report) => {
    try {
      await deleteAttendanceReport(report.id);
      message.success(`${report.monthName} ${report.year}'s file removed`);
      refresh();
    } catch (e) {
      toastUnlessHandled(message, e, 'Could not remove the file');
    }
  }, [message, refresh]);

  return (
    <>
      <PageHeader
        title="Attendance Reports"
        subtitle="Add a month's export, and every month that already has one"
        backPath="/hr/attendance/import"
      />

      <AttendanceUploadBar
        units={units}
        unitId={unitId}
        onUnitChange={setUnitId}
        year={year}
        month={month}
        onYearChange={setYear}
        onMonthChange={setMonth}
        file={file}
        alreadyRead={Boolean(file) && fileRead === file}
        onFilePick={setFile}
        onFileClear={() => setFile(null)}
        onDownloadTemplate={handleDownloadTemplate}
        onReadFile={handleRead}
        parsing={parsing}
      />

      <AttendanceParseSummary stats={parseStats} />

      {parseStats?.validRows > 0 && (
        <Card size="small" style={{ marginBottom: 16 }}>
          <Space wrap align="center">
            <Button type="primary" icon={<ArrowRightOutlined />} onClick={reviewRows}>
              Review {parseStats.validRows} row(s) and save
            </Button>
            <Text type="secondary">
              The file is kept. Nothing reaches attendance until the rows are saved.
            </Text>
          </Space>
        </Card>
      )}

      <AttendanceReportList
        reports={reports}
        loading={loading}
        onDelete={removeReport}
        onDownload={download}
        downloading={downloading}
      />
    </>
  );
};

export default AttendanceReports;
