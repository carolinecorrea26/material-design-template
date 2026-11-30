import { Box, Link, Stack, Typography, type ButtonBaseProps } from "@mui/material";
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
        {content.intro}{" "}<strong>{content.introEmphasis}</strong>
      </Typography>

      <Box>
        <Typography component="h6" variant="body2" sx={{ fontWeight: 700, mb: 1 }}>
          {content.dataAccessTitle}
        </Typography>
        <Stack component="ul" spacing={1} sx={{ m: 0, pl: 2.5 }}>
          {content.dataAccessItems.map((item) => (
            <Typography
              key={item}
              component="li"
              variant="body2"
              color="text.secondary"
            >
              {item}
            </Typography>
          ))}
        </Stack>
      </Box>

      <Typography component="p" variant="caption" color="text.secondary">
        * {content.legal}
      </Typography>
    </Stack>
  );
}
