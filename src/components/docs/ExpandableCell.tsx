import { useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { Box, Link } from "@mui/material";

/** Measure the rendered content so lists, links and prose share one treatment. */
export default function ExpandableCell({ children, details, label, defaultExpanded = false }: { children: ReactNode; details?: ReactNode; label?: string; defaultExpanded?: boolean }) {
  const id = useId();
  const content = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [overflows, setOverflows] = useState(false);
  useLayoutEffect(() => {
    const element = content.current;
    if (!element) return;
    const measure = () => setOverflows(element.scrollHeight > 100);
    measure();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(element);
    return () => observer?.disconnect();
  }, [children]);
  if (details) return <Box>
    {children}
    <Link component="button" type="button" aria-expanded={expanded} aria-controls={id}
      onClick={() => setExpanded(value => !value)} sx={{ mt: 0.5, fontSize: "caption.fontSize", textAlign: "left" }}>
      {expanded ? "Show less" : label ?? "Show more"}
    </Link>
    <Box id={id} hidden={!expanded} sx={{ mt: 1, typography: "body2" }}>{details}</Box>
  </Box>;
  return <Box>
    <Box id={id} ref={content} onFocusCapture={() => { if (overflows) setExpanded(true); }} sx={{ maxHeight: expanded ? "none" : 100, overflow: "hidden" }}>{children}</Box>
    {overflows && <Link component="button" type="button" aria-expanded={expanded} aria-controls={id}
      onClick={() => setExpanded(value => !value)} sx={{ mt: 0.5, fontSize: "caption.fontSize", textAlign: "left" }}>
      {expanded ? "Show less" : "Show more"}
    </Link>}
  </Box>;
}
