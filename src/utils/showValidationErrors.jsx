/**
 * Shows a form's validation errors so that none is lost. The app keeps at most three toasts on screen
 * (App.jsx, message maxCount), so a form that toasted each of eight errors showed only the last three, and
 * every Save click revealed a few more. Three or fewer stay toasts; more open one dialog that lists them all.
 *
 * `feedback` is what App.useApp() gives: { message, modal }. `level` is the toast level ('warning' or 'error').
 */
export const MAX_TOASTED_ERRORS = 3;

export const showValidationErrors = (feedback, errors, { title = 'Please fix these before saving', level = 'warning' } = {}) => {
  const list = (errors || []).filter(Boolean);
  if (!list.length) return;
  if (list.length <= MAX_TOASTED_ERRORS) {
    list.forEach((e) => feedback.message[level](e));
    return;
  }
  feedback.modal[level]({
    title: `${title} (${list.length})`,
    width: 560,
    content: (
      <ul style={{ margin: '8px 0 0', paddingLeft: 20, maxHeight: '50vh', overflowY: 'auto' }}>
        {list.map((e, i) => <li key={i}>{e}</li>)}
      </ul>
    ),
  });
};
