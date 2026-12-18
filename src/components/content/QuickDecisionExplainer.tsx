import { Link, Stack, Typography, type ButtonBaseProps } from "@mui/material";
import { quickDecisionName } from "../../content/interactionLabels";
import { useComponentContent } from "./ComponentContentContext";

function InlineDrawerLink({
  children,
  onClick,
  ...props
}: Pick<ButtonBaseProps, "children" | "onClick" | "aria-expanded" | "aria-controls">) {
  return (
    <Link component="button" type="button" variant="inherit"
      {...props}
      onClick={onClick}
      sx={{
        display: "inline",
        verticalAlign: "baseline",
        color: "primary.main",
        lineHeight: "inherit",
        cursor: "pointer",
        "&.Mui-focusVisible": {
          outline: "2px solid currentColor",
          outlineOffset: 2,
        },
      }}
    >
      {children}
    </Link>
  );
}

function QuickDecisionMark() {
  return quickDecisionName;
}

export { InlineDrawerLink, QuickDecisionMark };

export default function QuickDecisionDrawerContent() {
  const content = useComponentContent().help.quickDecision;
  return (
    <Stack spacing={2}>
      <Typography variant="body2" color="text.secondary">
        {content.intro}
      </Typography>

      <Typography variant="body2" color="text.secondary">
        {content.approval}
      </Typography>

      <Typography component="p" variant="caption" color="text.secondary">
        {content.legal}
      </Typography>
    </Stack>
  );
}
