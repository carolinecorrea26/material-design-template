import { useContext, useState } from "react";
import type { ComponentType } from "react";
import { Box, type SvgIconProps } from "@mui/material";
import { ClientIconContext } from "./ClientIconContext";
import type { CoverageCategoryId } from "../../domain/coverage";

/** Shared category badge appearance for stock icons and client artwork. */
const categoryBadgeSx = {
  backgroundColor: "#e3ebfd",
  border: "none",
  borderRadius: "50%",
  padding: "2px",
  boxSizing: "border-box",
  width: "1em",
  height: "1em",
  flexShrink: 0,
};

const categoryIconSizes = { inherit: "inherit", small: "1.5rem", medium: "1.75rem", large: "2.375rem" };

export function clientCategoryIcon(category: CoverageCategoryId, Fallback: ComponentType<SvgIconProps>) {
  function ClientCategoryIcon(props: SvgIconProps) {
    const branding = useContext(ClientIconContext);
    const source = branding?.icons?.categories?.[category];
    const [failed, setFailed] = useState<string>();
    const { sx, titleAccess, fontSize = "medium", className } = props;
    const badgeSx = [
      { ...categoryBadgeSx, fontSize: categoryIconSizes[fontSize] },
      ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
    ];
    if (!source || source === failed) return <Fallback color="primary" {...props} sx={badgeSx} />;
    return <Box component="img" src={source} alt={titleAccess ?? ""} className={className} onError={() => setFailed(source)} sx={[{ objectFit: "contain" }, ...badgeSx]} />;
  }
  return ClientCategoryIcon;
}
