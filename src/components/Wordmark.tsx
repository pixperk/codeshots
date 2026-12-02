/**
 * The wordmark: a printer's crop mark, then the name.
 *
 * Crop marks are what a typesetter puts at the corners of a sheet to show where
 * the work ends and the paper begins — which is exactly what this product does
 * to a snippet. It is a mark rather than a picture of a product, so it survives
 * being 16px tall in a browser tab.
 */
export function Wordmark({
  className,
  tone = "dark",
  showName = true,
}: {
  className?: string;
  /** `dark` for ink on paper, `light` for the studio. */
  tone?: "dark" | "light";
  showName?: boolean;
}) {
  const ink = tone === "light" ? "#EBEAE6" : "#17181C";

  return (
    <svg
      viewBox={showName ? "0 0 148 20" : "0 0 20 20"}
      className={className}
      fill="none"
      role="img"
      aria-label="Codeshots"
    >
      {/* Crop marks at three corners; the fourth is left open, which is the
          gap the snippet sits in. */}
      <g stroke={ink} strokeWidth="1.6" strokeLinecap="square">
        <path d="M1 6V1h5" />
        <path d="M19 6V1h-5" />
        <path d="M1 14v5h5" />
      </g>
      <rect x="6.5" y="6.5" width="7" height="7" fill="#CE3B1E" />

      {showName ? (
        <text
          x="28"
          y="15"
          fill={ink}
          fontFamily="var(--font-instrument-sans), system-ui, sans-serif"
          fontSize="15.5"
          fontWeight="600"
          letterSpacing="-0.025em"
        >
          Codeshots
        </text>
      ) : null}
    </svg>
  );
}
