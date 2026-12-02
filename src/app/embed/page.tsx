import type { Metadata } from "next";
import { Embed } from "@/components/Embed";

export const metadata: Metadata = {
  title: "Embedded snippet",
  robots: { index: false, follow: false },
};

/**
 * The framed view, used by `Copy embed`.
 *
 * It is deliberately not an image. An image of code cannot be copied, cannot be
 * searched, cannot be read by a screen reader and cannot be translated — which
 * is the main thing people lose when they post a snippet as a picture. This
 * page keeps the look and gives the text back.
 */
export default function EmbedPage() {
  return <Embed />;
}
