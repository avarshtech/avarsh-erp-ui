/**
 * Props for the View button on a row that opens on click. A row click works with a mouse only; the
 * button can be reached with the keyboard and is named for a screen reader (U253). It stops its
 * click there, so the row's own handler does not open the record a second time.
 */
const rowViewButtonProps = (record, onView, nameOf) => ({
  'aria-label': `View ${nameOf(record) ?? ''}`.trim(),
  onClick: (e) => {
    e.stopPropagation();
    onView(record);
  },
});

export default rowViewButtonProps;
