import { useState, useRef, useLayoutEffect } from 'react';
import { Input } from 'antd';
import { layout, applyEdit } from './maskedInputModel';

/**
 * The shared machinery behind TimeInput and DateInput: a field that holds only
 * digits and lays them into a fixed template as you type.
 *
 * <p>The template is the whole trick. "HH:MM" is on screen from the moment the
 * field is empty, greyed out, and the typed digits replace it from the left. The
 * separator is never typed and never deleted - it belongs to the template - so
 * after two digits it simply turns from grey to black and the caret is already
 * past it. There is nowhere to put a fifth digit, which is what used to let
 * "12344" into a time field.</p>
 *
 * <p>Digits are the only state. Everything on screen is derived from them, so
 * the field cannot drift into a shape the parser then has to rescue.</p>
 *
 * <p>The caret is put back where the edit left it after every keystroke. Without
 * that the field could only be typed from the left and backspaced from the right:
 * deleting the 1 of "31/12/2026" slid the rest up into "31/22/026", the caret
 * jumped to the end, and the 0 typed next landed there instead of in the day.</p>
 */

const MaskedInput = ({
  template,          // e.g. '##:##' or '##/##/####'
  placeholder,       // e.g. 'HH:MM' - also the greyed template shown while empty
  digits,            // the current digits, controlled by the caller
  onDigits,          // (nextDigits) => void
  onCommit,          // called on blur and Enter, after the digits settle
  suffix,
  prefix,
  disabled,
  status,
  style,
  ...rest
}) => {
  const [focused, setFocused] = useState(false);
  const shown = layout(digits, template);

  const inputRef = useRef(null);
  const pendingCaret = useRef(null);

  // After the new value is painted, not before: setting the caret first would be undone
  // by the re-render that follows.
  useLayoutEffect(() => {
    const pos = pendingCaret.current;
    if (pos == null) return;
    pendingCaret.current = null;
    const el = inputRef.current?.input;
    if (!el) return;
    const at = Math.min(pos, el.value.length);
    el.setSelectionRange(at, at);
  });

  // What is left of the template, greyed, sitting exactly where the next digits
  // will land. Hidden from assistive tech: it is decoration, not content.
  const ghost = placeholder.slice(shown.length);

  const handleChange = (e) => {
    const el = e.target;
    const edit = applyEdit({
      digits,
      template,
      raw: el.value,
      caret: el.selectionStart ?? el.value.length,
    });
    pendingCaret.current = edit.caret;
    onDigits(edit.digits);
  };

  return (
    <span className={`masked-input${disabled ? ' masked-input-disabled' : ''}`} style={style}>
      <Input
        {...rest}
        ref={inputRef}
        value={shown}
        disabled={disabled}
        status={status}
        prefix={prefix}
        suffix={suffix}
        placeholder={focused ? '' : placeholder}
        inputMode="numeric"
        autoComplete="off"
        onChange={handleChange}
        onFocus={() => setFocused(true)}
        onBlur={() => { setFocused(false); onCommit?.(); }}
        onPressEnter={onCommit}
      />
      {/* Only while there is something typed: an empty field shows the
          placeholder instead, which antd already greys for us. */}
      {shown && ghost && (
        <span className="masked-input-ghost" aria-hidden="true">
          <span className="masked-input-ghost-typed">{shown}</span>
          {ghost}
        </span>
      )}
    </span>
  );
};

export default MaskedInput;
