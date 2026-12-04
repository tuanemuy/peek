import { type ComponentChildren, Fragment } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import type { ContentType } from "../../core/content-type.js";
import {
  type DirectoryPdfEntry,
  directoryPdfStatus,
  directoryPrintRequest,
  filePrintRequest,
  PDF_MAX_FILES,
  type PrintRequest,
} from "../../core/pdf.js";
import type { SlashPath } from "../../core/slash-path.js";
import { FileDownIcon, FileIcon, FolderIcon } from "../icons/index.js";
import { menuKeyAction } from "./menu-keys.js";

const ITEM_CLASS =
  "flex items-center gap-x-3 w-full py-2 px-3 text-left text-sm text-foreground rounded-md enabled:cursor-pointer enabled:hover:bg-sidebar-accent focus-visible:bg-sidebar-accent disabled:opacity-50";

/** How the menu shows a directory with `count` Markdown files. */
export function directoryItemState(count: number): {
  readonly description: string;
  readonly disabled: boolean;
} {
  const status = directoryPdfStatus(count);
  switch (status) {
    case "empty":
      return { description: "No Markdown files", disabled: true };
    case "too-many":
      return {
        description: `More than ${PDF_MAX_FILES} Markdown files`,
        disabled: true,
      };
    case "ok":
      return {
        description: `${count} Markdown file${count === 1 ? "" : "s"}`,
        disabled: false,
      };
  }
}

function MenuItem({
  icon,
  label,
  description,
  disabled,
  onSelect,
}: {
  readonly icon: ComponentChildren;
  readonly label: string;
  readonly description: string;
  readonly disabled?: boolean;
  readonly onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      disabled={disabled}
      onClick={onSelect}
      class={ITEM_CLASS}
    >
      {icon}
      <span class="min-w-0 flex-1">
        <span class="block truncate">{label}</span>
        <span class="block text-xs text-muted-foreground">{description}</span>
      </span>
    </button>
  );
}

type PdfMenuSource = {
  readonly currentPath: SlashPath;
  readonly currentName: string;
  readonly contentType: ContentType;
  /** Directories that can be saved as one PDF, outermost first. */
  readonly directories: readonly DirectoryPdfEntry[];
};

export type PdfMenuItem = {
  readonly kind: "file" | "directory";
  readonly key: string;
  readonly label: string;
  readonly description: string;
  readonly disabled: boolean;
  readonly request: PrintRequest;
};

/** The menu's items: the shown file, then each directory. */
export function pdfMenuItems({
  currentPath,
  currentName,
  contentType,
  directories,
}: PdfMenuSource): readonly PdfMenuItem[] {
  return [
    {
      kind: "file",
      key: `file:${currentPath}`,
      label: currentName,
      description: "This file",
      disabled: false,
      request: filePrintRequest(currentPath, contentType),
    },
    ...directories.map(
      (directory): PdfMenuItem => ({
        kind: "directory",
        key: `dir:${directory.path ?? ""}`,
        label: directory.name,
        ...directoryItemState(directory.markdownFileCount),
        request: directoryPrintRequest(directory),
      }),
    ),
  ];
}

type PdfMenuProps = PdfMenuSource & {
  readonly onPrint: (request: PrintRequest) => void;
};

/**
 * Header button whose menu saves the shown file, or the Markdown files under
 * one of its directories, as a PDF.
 */
export function PdfMenu({ onPrint, ...source }: PdfMenuProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const items = () =>
    Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>(
        "[role=menuitem]:not(:disabled)",
      ) ?? [],
    );

  useEffect(() => {
    if (!open) return;
    items()[0]?.focus();
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    // A press inside an iframe (an HTML preview) never reaches this document;
    // it takes the focus out of the window instead.
    const onWindowBlur = () => setOpen(false);
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("blur", onWindowBlur);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("blur", onWindowBlur);
    };
  }, [open]);

  const close = () => {
    setOpen(false);
    buttonRef.current?.focus();
  };

  const select = (request: PrintRequest) => {
    close();
    onPrint(request);
  };

  const onMenuKeyDown = (e: KeyboardEvent) => {
    const enabled = items();
    const action = menuKeyAction(
      e.key,
      enabled.indexOf(document.activeElement as HTMLButtonElement),
      enabled.length,
    );
    if (!action) return;
    if (action.type === "focus") {
      enabled[action.index]?.focus();
    } else if (action.returnFocus) {
      close();
    } else {
      // Tab moves focus on by itself.
      setOpen(false);
      return;
    }
    e.preventDefault();
  };

  return (
    <div ref={rootRef} class="relative">
      <button
        ref={buttonRef}
        type="button"
        id="pdf-menu-button"
        aria-label="Save as PDF"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? "pdf-menu" : undefined}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            setOpen(true);
          }
        }}
        class="shrink-0 w-7 h-7 inline-flex justify-center items-center rounded-lg text-muted-foreground hover:text-foreground cursor-pointer"
      >
        <FileDownIcon class="size-4" />
      </button>
      {open && (
        <div
          ref={menuRef}
          id="pdf-menu"
          role="menu"
          aria-labelledby="pdf-menu-button"
          onKeyDown={onMenuKeyDown}
          class="absolute end-0 top-full mt-1 z-60 w-64 max-w-[calc(100vw-1rem)] p-1 bg-background border border-muted-foreground/25 rounded-lg shadow-lg"
        >
          {/* Named by the button through aria-labelledby; a menu holds only items. */}
          <p
            aria-hidden="true"
            class="px-3 pt-1.5 pb-1 text-xs font-medium text-muted-foreground"
          >
            Save as PDF
          </p>
          {pdfMenuItems(source).map((item) => (
            <Fragment key={item.key}>
              <MenuItem
                icon={
                  item.kind === "file" ? (
                    <FileIcon class="shrink-0 size-4" />
                  ) : (
                    <FolderIcon class="shrink-0 size-4" />
                  )
                }
                label={item.label}
                description={item.description}
                disabled={item.disabled}
                onSelect={() => select(item.request)}
              />
              {item.kind === "file" && <hr class="my-1 border-border" />}
            </Fragment>
          ))}
        </div>
      )}
    </div>
  );
}
