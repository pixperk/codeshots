import { BACKGROUNDS, backgroundPreviewSvg } from "@/lib/backgrounds";

/**
 * The canvas library, drifting past.
 *
 * Each card is the background's own generated SVG at card size, not a
 * screenshot of one — so this strip is the library itself rather than a
 * picture of it, and it cannot show something the studio does not have.
 *
 * The list is rendered twice and translated by exactly half its width, which
 * is what makes the loop seamless: at the moment the animation resets, the
 * second copy is sitting exactly where the first one started. It pauses when
 * somebody hovers it or tabs into it, because a strip that keeps moving while
 * you are trying to look at one card is just rude.
 *
 * Under `prefers-reduced-motion` the animation is off and the strip becomes an
 * ordinary horizontally scrollable list, so nothing is unreachable.
 */
const SHOWN = BACKGROUNDS.filter((b) => b.group === "Wallpaper" || b.group === "Mesh");

function Card({ bg, hidden }: { bg: (typeof SHOWN)[number]; hidden?: boolean }) {
  return (
    <li className="shrink-0" aria-hidden={hidden}>
      <div
        className="h-[136px] w-[216px] overflow-hidden rounded-xl border border-rule sm:h-[176px] sm:w-[280px] [&>svg]:h-full [&>svg]:w-full"
        aria-hidden
        dangerouslySetInnerHTML={{ __html: backgroundPreviewSvg(bg, 280, 176) }}
      />
      <p className="mt-2.5 text-support text-graphite">{bg.label}</p>
    </li>
  );
}

export function CanvasGallery() {
  return (
    <div className="marquee-mask group relative overflow-x-auto overflow-y-hidden py-2">
      <ul className="marquee flex w-max list-none gap-5 px-5 sm:px-8">
        {SHOWN.map((bg) => (
          <Card key={bg.id} bg={bg} />
        ))}
        {/* The second pass. Hidden from assistive tech: it is the same list. */}
        {SHOWN.map((bg) => (
          <Card key={`${bg.id}-echo`} bg={bg} hidden />
        ))}
      </ul>
    </div>
  );
}
