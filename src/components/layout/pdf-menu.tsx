import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import type { ContentType } from "../../core/content-type.js";
import {
  type DirectoryPdfEntry,
  type DirectoryPdfStatus,
  directoryPdfStatus,
  directoryPrintRequest,
  filePrintRequest,
  PDF_MAX_FILES,
  type PrintRequest,
} from "../../core/pdf.js";
import type { SlashPath } from "../../core/slash-path.js";
import { FileDownIcon, FileIcon, FolderIcon } from "../icons/index.js";

const ITEM_CLASS =
  "flex items-center gap-x-3 w-full py-2 px-3 text-left text-sm text-foreground rounded-md enabled:cursor-pointer enabled:hover:bg-sidebar-accent focus-visible:bg-sidebar-accent disabled:opacity-50";

function directoryDescription(
  status: DirectoryPdfStatus,
  count: number,
): string {
  switch (status) {
    case "empty":
      return "No Markdown files";
    case "too-many":
      return `More than ${PDF_MAX_FILES} Markdown files`;
    case "ok":
      return `${count} Markdown file${count === 1 ? "" : "s"}`;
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

type PdfMenuProps = {
  readonly currentPath: SlashPath;
  readonly currentName: string;
  readonly contentType: ContentType;
  /** Directories that can be saved as one PDF, outermost first. */
  readonly directories: readonly DirectoryPdfEntry[];
  readonly onPrint: (request: PrintRequest) => void;
};

/**
 * Header button whose menu saves the shown file, or the Markdown files under
 * one of its directories, as a PDF.
 */
export function PdfMenu({
  currentPath,
  currentName,
  contentType,
  directories,
  onPrint,
}: PdfMenuProps) {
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
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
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
    const index = enabled.indexOf(document.activeElement as HTMLButtonElement);
    switch (e.key) {
      case "ArrowDown":
        enabled[(index + 1) % enabled.length]?.focus();
        break;
      case "ArrowUp":
        enabled[(index - 1 + enabled.length) % enabled.length]?.focus();
        break;
      case "Home":
        enabled[0]?.focus();
        break;
      case "End":
        enabled[enabled.length - 1]?.focus();
        break;
      case "Escape":
        close();
        break;
      case "Tab":
        setOpen(false);
        return;
      default:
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
        aria-controls="pdf-menu"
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
          <p class="px-3 pt-1.5 pb-1 text-xs font-medium text-muted-foreground">
            Save as PDF
          </p>
          <MenuItem
            icon={<FileIcon class="shrink-0 size-4" />}
            label={currentName}
            description="This file"
            onSelect={() => select(filePrintRequest(currentPath, contentType))}
          />
          <hr class="my-1 border-border" />
          {directories.map((directory) => {
            const status = directoryPdfStatus(directory.markdownFileCount);
            return (
              <MenuItem
                key={directory.path ?? ""}
                icon={<FolderIcon class="shrink-0 size-4" />}
                label={directory.name}
                description={directoryDescription(
                  status,
                  directory.markdownFileCount,
                )}
                disabled={status !== "ok"}
                onSelect={() => select(directoryPrintRequest(directory))}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
