/**
 * Text for a value in an AI answer's table that is neither a number nor empty (those the table
 * formats itself). The model writes its own SQL, so a column can hold anything: true/false, which
 * React renders as nothing, or a JSON column, which arrives as an object — rendered as a React
 * child it threw, sent the route to the error boundary and lost the conversation.
 *
 * A Postgres JSON column comes as the driver's wrapper ({ type: 'jsonb', value: '…', null })
 * and shows its value; any other object or array shows as JSON.
 */
export function aiCellText(val) {
  if (typeof val === 'boolean') return String(val);
  if (val === null || typeof val !== 'object') return val == null ? '' : String(val);
  if (typeof val.type === 'string' && 'value' in val && Object.keys(val).every((k) => ['type', 'value', 'null'].includes(k))) {
    return val.null || val.value == null ? '' : String(val.value);
  }
  try {
    return JSON.stringify(val);
  } catch {
    return String(val);
  }
}
