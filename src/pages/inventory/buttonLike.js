/**
 * Props that make an element which is not a button (an AntD Tag chip) work as one: it can be
 * focused, a screen reader announces it as a button, and Enter or Space presses it as a click
 * does (U253).
 */
const buttonLikeProps = (onPress) => ({
  role: 'button',
  tabIndex: 0,
  onClick: () => onPress(),
  onKeyDown: (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault(); // Space would otherwise scroll the page
    onPress();
  },
});

export default buttonLikeProps;
