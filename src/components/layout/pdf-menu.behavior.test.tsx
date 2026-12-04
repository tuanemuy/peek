import type { VNode } from "preact";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { slash } from "../../test-utils/slash-path.js";

// Hooks reduced to plain values (no DOM): PdfMenu is called as a function with
// its menu open, to inspect what its effect listens to and what its items do.
const hooks = vi.hoisted(() => ({
  setOpen: vi.fn(),
  effects: [] as (() => (() => void) | undefined)[],
  rootContains: (_: unknown): boolean => false,
}));

vi.mock("preact/hooks", () => ({
  useState: () => [true, hooks.setOpen],
  // One stand-in for the root, button and menu elements.
  useRef: () => ({
    current: {
      contains: (node: unknown) => hooks.rootContains(node),
      querySelectorAll: () => [],
      focus: () => {},
    },
  }),
  useEffect: (effect: () => (() => void) | undefined) => {
    hooks.effects.push(effect);
  },
}));

const { PdfMenu } = await import("./pdf-menu.js");

type Listeners = Map<string, ((event?: unknown) => void)[]>;

function target(listeners: Listeners) {
  return {
    addEventListener: (type: string, listener: (event?: unknown) => void) => {
      listeners.set(type, [...(listeners.get(type) ?? []), listener]);
    },
    removeEventListener: (
      type: string,
      listener: (event?: unknown) => void,
    ) => {
      listeners.set(
        type,
        (listeners.get(type) ?? []).filter((l) => l !== listener),
      );
    },
  };
}

const documentListeners: Listeners = new Map();
const windowListeners: Listeners = new Map();

beforeEach(() => {
  hooks.setOpen.mockReset();
  hooks.effects.length = 0;
  hooks.rootContains = () => false;
  documentListeners.clear();
  windowListeners.clear();
  vi.stubGlobal("document", target(documentListeners));
  vi.stubGlobal("window", target(windowListeners));
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function renderOpenMenu(onPrint = vi.fn()) {
  const tree = PdfMenu({
    currentPath: slash("docs/a.md"),
    currentName: "a.md",
    contentType: "markdown",
    directories: [{ path: null, name: "project", markdownFileCount: 2 }],
    onPrint,
  });
  return { tree, onPrint };
}

function fire(listeners: Listeners, type: string, event?: unknown): void {
  for (const listener of listeners.get(type) ?? []) listener(event);
}

/** Props of every vnode in the tree that has an `onSelect`, in order. */
function selectable(node: unknown): { onSelect: () => void }[] {
  if (Array.isArray(node)) return node.flatMap(selectable);
  if (!node || typeof node !== "object" || !("props" in node)) return [];
  const { props } = node as VNode<{
    onSelect?: () => void;
    children?: unknown;
  }>;
  const own = props.onSelect ? [{ onSelect: props.onSelect }] : [];
  return [...own, ...selectable(props.children)];
}

describe("PdfMenu while open", () => {
  it("closes when the window loses focus, as a press inside an iframe makes it", () => {
    renderOpenMenu();
    for (const effect of hooks.effects) effect();

    fire(windowListeners, "blur");

    expect(hooks.setOpen).toHaveBeenCalledWith(false);
  });

  it("closes on a press outside the menu, but not inside it", () => {
    renderOpenMenu();
    for (const effect of hooks.effects) effect();

    hooks.rootContains = () => true;
    fire(documentListeners, "pointerdown", { target: {} });
    expect(hooks.setOpen).not.toHaveBeenCalled();

    hooks.rootContains = () => false;
    fire(documentListeners, "pointerdown", { target: {} });
    expect(hooks.setOpen).toHaveBeenCalledWith(false);
  });

  it("stops listening once closed", () => {
    renderOpenMenu();
    const cleanups = hooks.effects.map((effect) => effect());
    for (const cleanup of cleanups) cleanup?.();

    fire(windowListeners, "blur");
    fire(documentListeners, "pointerdown", { target: {} });

    expect(hooks.setOpen).not.toHaveBeenCalled();
  });

  it("closes and prints the chosen item's request", () => {
    const { tree, onPrint } = renderOpenMenu();
    const [file, directory] = selectable(tree);

    file?.onSelect();
    expect(hooks.setOpen).toHaveBeenLastCalledWith(false);
    expect(onPrint).toHaveBeenLastCalledWith({
      url: "/__peek/print?file=docs%2Fa.md",
      title: "a",
    });

    directory?.onSelect();
    expect(onPrint).toHaveBeenLastCalledWith({
      url: "/__peek/print?dir=",
      title: "project",
    });
  });
});
