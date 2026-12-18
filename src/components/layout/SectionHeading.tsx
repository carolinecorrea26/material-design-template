import { createContext, useContext, type ReactNode } from "react";
import { Typography, type TypographyProps } from "@mui/material";

type HeadingLevel = 2 | 3 | 4 | 5 | 6;
const HeadingLevelContext = createContext<HeadingLevel>(2);

/** Wrap the content that belongs to a visible heading to advance one level. */
export function HeadingScope({ level, children }: { level?: HeadingLevel; children: ReactNode }) {
  const parentLevel = useContext(HeadingLevelContext);
  const childLevel = Math.min(parentLevel + 1, 6) as HeadingLevel;
  return <HeadingLevelContext.Provider value={level ?? childLevel}>{children}</HeadingLevelContext.Provider>;
}

/** Visual size follows the heading's role. HTML level follows its location. */
export default function SectionHeading({ variant = "h6", ...props }: Omit<TypographyProps<"h2">, "component">) {
  const level = useContext(HeadingLevelContext);
  return <Typography {...props} variant={variant} component={`h${level}`} />;
}
