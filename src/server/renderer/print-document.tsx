import renderToString from "preact-render-to-string";
import type { ResolvedStyles } from "../../lib/styles.js";
import globalCss from "./global.css?inline";

type PrintDocumentProps = {
  readonly title: string;
  readonly styles: ResolvedStyles;
  /** Rendered Markdown of each file, in print order. */
  readonly contents: readonly string[];
};

/**
 * A page that holds only Markdown content, for the browser to print as a PDF.
 * It has no theme script, so it always renders in the light theme, and no
 * client bundle, since nothing on it is interactive.
 */
export function PrintDocument({ title, styles, contents }: PrintDocumentProps) {
  return (
    <html lang="en">
      <head>
        <meta charSet="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>{title}</title>
        <style dangerouslySetInnerHTML={{ __html: globalCss }} />
        <style
          dangerouslySetInnerHTML={{
            __html: styles.contentCss.replaceAll("</style", "<\\/style"),
          }}
        />
      </head>
      {/* print-color-adjust keeps code block backgrounds, which browsers drop from print by default. */}
      <body class="bg-background text-foreground [print-color-adjust:exact]">
        <main>
          {contents.map((html, index) => (
            // Trusted: rendered server-side from local Markdown files.
            <article
              key={index}
              class={`markdown-body${index > 0 ? " break-before-page" : ""}`}
              dangerouslySetInnerHTML={{ __html: html }}
            />
          ))}
        </main>
      </body>
    </html>
  );
}

export function renderPrintDocument(props: PrintDocumentProps): string {
  return `<!DOCTYPE html>${renderToString(<PrintDocument {...props} />)}`;
}
