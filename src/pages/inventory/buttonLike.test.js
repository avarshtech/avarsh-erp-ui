/**
 * A chip that works as a button from the keyboard (U253).
 *   npx vitest run src/pages/inventory/buttonLike.test.js
 */
import { describe, test, expect, vi } from 'vitest';
import buttonLikeProps from './buttonLike';

const key = (k) => ({ key: k, preventDefault: vi.fn() });

describe('buttonLikeProps', () => {
  test('is a focusable button', () => {
    expect(buttonLikeProps(() => {})).toMatchObject({ role: 'button', tabIndex: 0 });
  });

  test('a click presses it', () => {
    const onPress = vi.fn();
    buttonLikeProps(onPress).onClick();
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  test('Enter and Space press it, without scrolling the page', () => {
    const onPress = vi.fn();
    const props = buttonLikeProps(onPress);
    const enter = key('Enter');
    const space = key(' ');
    props.onKeyDown(enter);
    props.onKeyDown(space);
    expect(onPress).toHaveBeenCalledTimes(2);
    expect(enter.preventDefault).toHaveBeenCalled();
    expect(space.preventDefault).toHaveBeenCalled();
  });

  test('other keys do nothing', () => {
    const onPress = vi.fn();
    const tab = key('Tab');
    buttonLikeProps(onPress).onKeyDown(tab);
    expect(onPress).not.toHaveBeenCalled();
    expect(tab.preventDefault).not.toHaveBeenCalled();
  });
});
