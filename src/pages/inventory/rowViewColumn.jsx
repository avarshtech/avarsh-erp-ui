import { ActionButton } from '../../components/buttons';
import rowViewButtonProps from './rowViewButton';

/**
 * An Actions column with a View button on every row, for tables whose rows open on click, so a
 * keyboard or screen-reader user can open one too (U253).
 *
 *   rowViewColumn((record) => open(record), (record) => record.batchNumber)
 */
const rowViewColumn = (onView, nameOf) => ({
  title: 'Actions',
  key: 'actions',
  width: 90,
  fixed: 'right',
  align: 'center',
  render: (_, record) => <ActionButton action="view" {...rowViewButtonProps(record, onView, nameOf)} />,
});

export default rowViewColumn;
