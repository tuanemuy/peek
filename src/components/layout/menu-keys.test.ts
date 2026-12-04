import { describe, expect, it } from "vitest";
import { menuKeyAction } from "./menu-keys.js";

describe("menuKeyAction", () => {
  it.each([
    ["ArrowDown", 0, 1],
    ["ArrowDown", 2, 0],
    ["ArrowDown", -1, 0],
    ["ArrowUp", 1, 0],
    ["ArrowUp", 0, 2],
    ["ArrowUp", -1, 2],
    ["Home", 2, 0],
    ["End", 0, 2],
  ])("%s from %i of 3 items focuses %i", (key, index, target) => {
    expect(menuKeyAction(key, index, 3)).toEqual({
      type: "focus",
      index: target,
    });
  });

  it("closes and returns focus on Escape", () => {
    expect(menuKeyAction("Escape", 1, 3)).toEqual({
      type: "close",
      returnFocus: true,
    });
  });

  it("closes and lets focus move on Tab", () => {
    expect(menuKeyAction("Tab", 1, 3)).toEqual({
      type: "close",
      returnFocus: false,
    });
  });

  it("moves nowhere without enabled items", () => {
    expect(menuKeyAction("ArrowDown", -1, 0)).toBeUndefined();
    expect(menuKeyAction("End", -1, 0)).toBeUndefined();
  });

  it("ignores other keys", () => {
    expect(menuKeyAction("a", 0, 3)).toBeUndefined();
  });
});
