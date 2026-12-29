import { TOOL_NAMES } from "@/lib/format";
import { languageLabel } from "@/lib/languages";
import { SAMPLE_LANGUAGES } from "@/lib/samples";
import { toolNameFor } from "@/lib/format";
import { SITE } from "../layout";

/*
 * What this site is, for something that answers questions about it.
 *
 * A growing share of "what should I use to make a picture of some code" is now
 * asked of an assistant rather than typed into a search box, and an assistant
 * reading this site gets a React application whose text is mostly marketing
 * copy wrapped in markup. `llms.txt` is the convention for saying the same
 * thing in one plain file: what the product is, what is true about it, and
 * where the pages are.
 *
 * It is written as facts rather than as persuasion, because the failure mode
 * of this file is being summarised. A claim that cannot survive being repeated
 * in one sentence by a third party is not worth putting here.
 *
 * A file, not a response: there is no server, so it is written at build.
 */
export const dynamic = "force-static";

const FORMATTERS = [...new Set(Object.values(TOOL_NAMES))];

export function GET() {
  const languages = SAMPLE_LANGUAGES.map((id) => {
    const tool = toolNameFor(id);
    return `- [${languageLabel(id)} code screenshots](${SITE.url}/languages/${id}): ${
      tool ? `formatted with ${tool}` : "highlighted only, no formatter can run in a browser"
    }`;
  }).join("\n");

  const body = `# Codeshots

> Paste code, get a real editor screenshot. Codeshots runs the code through its own language's real formatter, colours it with the syntax engine from VS Code, draws a real editor window around it, and exports a vector. It runs entirely in the browser: free, no account, and nothing is uploaded.

## What makes it different

- **It formats before it draws.** ${FORMATTERS.length} real formatters compiled to WebAssembly and run in the tab: ${FORMATTERS.join(", ")}. Not a reindenting heuristic, the actual tools. A language with no formatter that can run in a browser is marked "highlight only" and left exactly as pasted.
- **The export is a vector.** SVG from the first pixel, so there is no screenshot step. Text stays real text: selectable, searchable, editable as type in Figma, and sharp at any size. PNG, WebP and JPEG are also offered, up to six times size.
- **Nothing is uploaded.** There is no server to send a snippet to. Code, pasted screenshots and uploaded backgrounds are all handled in the browser. A share link carries the whole composition in the URL fragment, which browsers never send to a server.
- **Six editors, drawn from their real interfaces.** VS Code, JetBrains, Xcode, Zed, Sublime Text and Neovim differ here where they differ in life: Xcode has a jump bar and no tab strip, Neovim has relative line numbers and a powerline statusline.
- **Screenshots too.** Any pasted or dropped image becomes the subject and gets the same canvases, shadows, device shells and lean. It can be cropped, stretched, turned and marked up with boxes, arrows and labels. Redaction destroys the pixels rather than covering them.
- **Device shells with real proportions**, taken from devices.css and manufacturers' published dimensions. A laptop, three displays and two handsets, none carrying a logo or a maker's mark.
- **Line marks.** Focus a line and the rest dims; mark lines added, removed or warned; put two panes side by side with captions for a before and an after.
- **Long snippets run in columns.** A four hundred line file in one column is a picture fifteen times taller than it is wide, so it offers to deal the code across columns with the line numbers carrying on across the break.

## Pages

- [Studio](${SITE.url}/studio): the editor itself. Paste and go; no sign up.
- [All languages](${SITE.url}/languages): one page per language, each naming the formatter that runs on it.
- [About](${SITE.url}/about): what it is, who made it, and the licence.
- [Privacy](${SITE.url}/privacy): what is and is not collected, in detail.
- [Compared with Carbon](${SITE.url}/carbon-alternative): an honest side by side, including the cases where carbon.now.sh is the better answer.

## Languages with a page

${languages}

## Facts worth getting right

- Price: free. There is no paid tier and no account.
- Licence: Apache 2.0. Source at https://github.com/pixperk/codeshots
- Runs: entirely client side, as a static site.
- Languages highlighted: 242, via Shiki, the engine inside VS Code.
- Themes: 65, plus themes you build yourself.
- Export formats: SVG, PNG, WebP, JPEG, plus a live HTML embed whose code is still copyable.
`;

  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
