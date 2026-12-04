import { describe, expect, it, vi } from "vitest";
import {
  POPUP_BLOCKED_MESSAGE,
  type PrintableWindow,
  printInNewWindow,
  savePdf,
} from "./print-window.js";

type Listener = () => void;

function fakeWindow(contentType: string) {
  const listeners = new Map<string, Listener[]>();
  const win = {
    document: { contentType, title: "Original" },
    addEventListener: vi.fn((type: string, listener: Listener) => {
      listeners.set(type, [...(listeners.get(type) ?? []), listener]);
    }),
    print: vi.fn(),
    close: vi.fn(),
  } satisfies PrintableWindow;
  const fire = (type: string) => {
    for (const listener of listeners.get(type) ?? []) listener();
  };
  return { win, fire };
}

describe("printInNewWindow", () => {
  it("opens the URL and prints it under the title once it has loaded", () => {
    const { win, fire } = fakeWindow("text/html");
    const open = vi.fn(() => win);

    expect(printInNewWindow("/__peek/print?dir=", "docs", open)).toBe(true);
    expect(open).toHaveBeenCalledWith("/__peek/print?dir=");
    expect(win.print).not.toHaveBeenCalled();

    fire("load");
    expect(win.document.title).toBe("docs");
    expect(win.print).toHaveBeenCalledTimes(1);
  });

  it("closes the window once the print dialog closes", () => {
    const { win, fire } = fakeWindow("text/html");
    printInNewWindow("/x", "x", () => win);

    fire("load");
    expect(win.close).not.toHaveBeenCalled();
    fire("afterprint");
    expect(win.close).toHaveBeenCalledTimes(1);
  });

  it("leaves an error response open and unprinted", () => {
    const { win, fire } = fakeWindow("text/plain");
    printInNewWindow("/x", "x", () => win);

    fire("load");
    expect(win.print).not.toHaveBeenCalled();
    expect(win.document.title).toBe("Original");
    fire("afterprint");
    expect(win.close).not.toHaveBeenCalled();
  });

  it("reports a blocked window", () => {
    expect(printInNewWindow("/x", "x", () => null)).toBe(false);
  });
});

describe("savePdf", () => {
  it("opens the request's URL in a new tab and prints it under its title", () => {
    const { win, fire } = fakeWindow("text/html");
    const host = { open: vi.fn(() => win), alert: vi.fn() };

    savePdf({ url: "/__peek/print?file=a.md", title: "a" }, host);
    fire("load");

    expect(host.open).toHaveBeenCalledWith("/__peek/print?file=a.md", "_blank");
    expect(win.document.title).toBe("a");
    expect(host.alert).not.toHaveBeenCalled();
  });

  it("asks to allow pop-ups when the tab is blocked", () => {
    const host = { open: vi.fn(() => null), alert: vi.fn() };

    savePdf({ url: "/x", title: "x" }, host);

    expect(host.alert).toHaveBeenCalledWith(POPUP_BLOCKED_MESSAGE);
  });
});
