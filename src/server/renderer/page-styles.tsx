import type { ResolvedStyles } from "../../lib/styles.js";
import globalCss from "./global.css?inline";

/** The layout stylesheet, then the Markdown content stylesheet. */
export function PageStyles({ styles }: { readonly styles: ResolvedStyles }) {
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: globalCss }} />
      <style
        dangerouslySetInnerHTML={{
          // The CSS may come from the user's file; keep it from closing the tag.
          __html: styles.contentCss.replaceAll("</style", "<\\/style"),
        }}
      />
    </>
  );
}
