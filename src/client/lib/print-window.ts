import type { PrintRequest } from "../../core/pdf.js";

/** The parts of a newly opened window that printing it uses. */
export type PrintableWindow = {
  readonly document: { readonly contentType: string; title: string };
  readonly addEventListener: (
    type: "load" | "afterprint",
    listener: () => void,
    options?: { readonly once?: boolean },
  ) => void;
  readonly print: () => void;
  readonly close: () => void;
};

/**
 * Opens `url` in a new tab and, once it has loaded, opens the print dialog
 * there, titling the page `title` so that "Save as PDF" suggests that name.
 * The tab closes when the dialog does. An error response (served as plain
 * text) is left open unprinted, for the user to read.
 *
 * Returns `false` when the browser blocked the new tab.
 */
export function printInNewWindow(
  url: string,
  title: string,
  open: (url: string) => PrintableWindow | null,
): boolean {
  const opened = open(url);
  if (!opened) return false;
  // The page is same-origin, so the listeners survive its replacing the
  // initial about:blank document.
  opened.addEventListener(
    "load",
    () => {
      if (opened.document.contentType !== "text/html") return;
      opened.document.title = title;
      opened.addEventListener("afterprint", () => opened.close(), {
        once: true,
      });
      opened.print();
    },
    { once: true },
  );
  return true;
}

export const POPUP_BLOCKED_MESSAGE =
  "Pop-ups are blocked. Allow pop-ups for this site to save as PDF.";

/**
 * Prints `request` in a new tab of `win`, telling the user to allow pop-ups
 * when the browser blocks the tab.
 */
export function savePdf(
  { url, title }: PrintRequest,
  win: {
    readonly open: (url: string, target: string) => PrintableWindow | null;
    readonly alert: (message: string) => void;
  },
): void {
  if (!printInNewWindow(url, title, (u) => win.open(u, "_blank"))) {
    win.alert(POPUP_BLOCKED_MESSAGE);
  }
}
