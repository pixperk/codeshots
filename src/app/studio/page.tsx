import type { Metadata } from "next";
import { Studio } from "@/components/studio/Studio";

export const metadata: Metadata = {
  title: "Studio",
  description:
    "Paste a snippet, run its real formatter, pick a theme and canvas, and export a vector-sharp image or a live embed. Everything runs in your browser.",
  alternates: { canonical: "/studio" },
  robots: { index: true, follow: true },
};

export default function StudioPage() {
  return <Studio />;
}
