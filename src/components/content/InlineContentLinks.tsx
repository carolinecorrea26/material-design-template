import { Link } from "@mui/material";
import type { ReactNode } from "react";

/** Render authored HTTPS links alongside plain copy. React escapes the text. */
export default function InlineContentLinks({ text }: { text: string }) {
  const content: ReactNode[] = [];
  let start = 0;
  for (const match of text.matchAll(/\[([^\]\n]+)\]\((https:\/\/[^\s)]+)\)/g)) {
    const [markup, label, url] = match;
    content.push(text.slice(start, match.index),
      <Link key={match.index} href={url} target="_blank" rel="noopener noreferrer">{label}</Link>);
    start = match.index + markup.length;
  }
  return <>{content}{text.slice(start)}</>;
}
