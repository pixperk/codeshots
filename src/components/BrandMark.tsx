import { ICONS } from "@/lib/generated/icons";

/**
 * The real marks, for links that go to the places they belong to.
 *
 * There is a rule elsewhere in this product that a drawn device carries no
 * logo and no maker's mark, and this does not contradict it. That rule is
 * about not implying a manufacturer made something they did not. A link to
 * GitHub showing GitHub's own mark is the opposite: it is the mark doing the
 * one job a mark exists for, which is telling you where the link goes before
 * you follow it. A generic glyph in its place is less honest, not more —
 * "a bird-ish shape" tells a reader nothing about whether this is X or Bluesky.
 *
 * The two paths below are from Simple Icons, which publishes them under CC0
 * precisely so they can be used this way. They are inlined rather than
 * fetched: two paths are smaller than the request that would get them, and a
 * footer should not wait on a network call to say who made the page.
 */

const BRANDS: Record<string, { title: string; path: string }> = {
  x: {
    title: "X",
    path: "M14.234 10.162 22.977 0h-2.072l-7.591 8.824L7.251 0H.258l9.168 13.343L.258 24H2.33l8.016-9.318L16.749 24h6.993zm-2.837 3.299-.929-1.329L3.076 1.56h3.182l5.965 8.532.929 1.329 7.754 11.09h-3.182z",
  },
  github: {
    title: "GitHub",
    path: "M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12",
  },
};

/**
 * A brand's own mark, in the current text colour.
 *
 * `currentColor` rather than the brand's palette, because these sit in a line
 * of grey links that brighten on hover: a mark pinned to black-on-white would
 * be the one thing in the row that did not respond, and two of them would be
 * the two loudest things in the quietest part of the page.
 */
export function BrandMark({ name, className = "size-4" }: { name: keyof typeof BRANDS | string; className?: string }) {
  const brand = BRANDS[name];
  if (!brand) return null;
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden focusable="false">
      <path d={brand.path} />
    </svg>
  );
}

/**
 * A language's own mark, from the same Devicon set the editor tabs use.
 *
 * These keep their real colours. A tab icon is recognised by its colour before
 * its shape — the TypeScript blue, the Go cyan, the Rust black — and this is
 * the same icon doing the same job, so flattening it would cost the thing that
 * makes it readable at sixteen pixels.
 */
export function LanguageMark({ lang, className = "size-4" }: { lang: string; className?: string }) {
  const icon = ICONS[lang];
  if (!icon) return null;
  return (
    <svg viewBox={icon.viewBox} className={className} aria-hidden focusable="false">
      {icon.paths.map((p, i) => (
        <path key={i} d={p.d} fill={p.fill ?? "currentColor"} opacity={p.opacity} />
      ))}
    </svg>
  );
}
