# Codeshots — design direction

Committed before building. Everything checks against this.

## The page

```
Direction:  An Apple product page for a developer tool. Near-black throughout.
            One idea per screenful, each given a full viewport or more. The
            snippet is the product shot: pinned, scaled up, assembling itself
            as you scroll — and unlike a scrubbed video it is the real
            renderer doing the real thing.

Colour:     void      #000000  the page. Not near-black. Black.
            ink       #0B0B0D  raised surfaces, barely lifted
            paper     #F5F5F7  the light sections that break the black
            chalk     #F5F5F7  type on black
            graphite  #86868B  supporting type on black (4.9:1)
            slate     #6E6E73  supporting type on paper
            rule      #1D1D1F  hairlines on black
            mark      #CE3B1E  vermilion. One accent, used to mark: the
                               reading rule, the live word, nothing else.

Type:       Bricolage Grotesque — display. Compact, heavy, narrowed to 92%,
            tracked tight. Runs large: 5rem+ at the top of a stage.
            Instrument Sans — body and UI.
            JetBrains Mono — code, filenames, anything copied.

Motion:     Every stage is a tall container with a sticky child. The container
            owns a named view-timeline; the child's animations reference it,
            because a pinned element's own timeline never advances. Nothing is
            triggered — everything is scrubbed, so scrolling back runs it
            backwards. No animation library, no scroll listener, nothing per
            frame.

The one thing that makes this look like itself:
            The hero is not a picture of the product. It is the product,
            building itself out of nothing as you scroll: bare code, then the
            gutter, then tabs, then the explorer, then the status bar, then
            the canvas behind it. By the end you are looking at a finished
            export, and you watched it get made.
```

## Held constraints

- Black means `#000`. Light sections are a deliberate break, not a default.
- No gradient text. No glassmorphism. No glow as decoration.
- One accent, used to mark. Everything else is black, white and grey — so the
  syntax colour inside a snippet is the only colour that carries meaning.
- Content is never gated on animation. Every scrubbed element is visible
  without scroll timelines and under `prefers-reduced-motion`.
- No invented metrics, no logo rows, no testimonials. Every number on the page
  is counted at build time from the thing it describes.
- A stage earns its height. If an idea does not need a full viewport, it does
  not get a stage.

## The studio

Dark working surface, dense, native controls where native is better and
custom ones only where it is a real upgrade. The snippet is the lit object;
the rail stays quiet.
