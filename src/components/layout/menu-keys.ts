export type MenuKeyAction =
  | { readonly type: "focus"; readonly index: number }
  | { readonly type: "close"; readonly returnFocus: boolean };

/**
 * What a key pressed inside a menu does, given the focused item's index among
 * the `count` enabled items (-1 when none has focus). Arrow keys wrap around;
 * Escape closes the menu and returns focus to its button, Tab closes it and
 * lets focus move on. Other keys do nothing (`undefined`).
 */
export function menuKeyAction(
  key: string,
  index: number,
  count: number,
): MenuKeyAction | undefined {
  switch (key) {
    case "Escape":
      return { type: "close", returnFocus: true };
    case "Tab":
      return { type: "close", returnFocus: false };
  }
  if (count === 0) return undefined;
  switch (key) {
    case "ArrowDown":
      return { type: "focus", index: index < 0 ? 0 : (index + 1) % count };
    case "ArrowUp":
      return {
        type: "focus",
        index: index < 0 ? count - 1 : (index - 1 + count) % count,
      };
    case "Home":
      return { type: "focus", index: 0 };
    case "End":
      return { type: "focus", index: count - 1 };
    default:
      return undefined;
  }
}
