import { useRef, type KeyboardEvent, type PointerEvent } from "react";
import { Box, TableCell, type TableCellProps } from "@mui/material";

const maximumColumnWidth = 1200;

type Props = Omit<TableCellProps, "width" | "onResize"> & {
  width: number;
  minWidth?: number;
  resizeLabel?: string;
  onResize: (width: number) => void;
};

export default function ResizableHeaderCell({ width, minWidth = 60, resizeLabel, onResize, children, sx, ...props }: Props) {
  const drag = useRef<{ x: number; width: number } | null>(null);
  const name = resizeLabel ?? (typeof children === "string" ? children : undefined);
  const resizeTo = (nextWidth: number) => onResize(Math.min(maximumColumnWidth, Math.max(minWidth, Math.round(nextWidth))));

  function beginResize(event: PointerEvent<HTMLElement>) {
    if (event.button !== 0) return;
    const handle = event.currentTarget;
    handle.setPointerCapture(event.pointerId);
    drag.current = { x: event.clientX, width };
    event.preventDefault();
  }

  function moveResize(event: PointerEvent<HTMLElement>) {
    if (drag.current) resizeTo(drag.current.width + event.clientX - drag.current.x);
  }

  function resizeWithKeys(event: KeyboardEvent<HTMLElement>) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight" && event.key !== "Home") return;
    event.preventDefault();
    const step = event.shiftKey ? 32 : 8;
    resizeTo(event.key === "Home" ? minWidth : width + (event.key === "ArrowLeft" ? -step : step));
  }

  return (
    <TableCell {...props} sx={[
      { width, minWidth, bgcolor: "background.paper", "&:not(.MuiTableCell-stickyHeader)": { position: "relative" } },
      ...(Array.isArray(sx) ? sx : sx ? [sx] : []),
    ]}>
      {children}
      <Box
        role={name ? "separator" : undefined}
        aria-label={name ? `Resize ${name} column` : undefined}
        aria-orientation={name ? "vertical" : undefined}
        aria-valuemin={name ? minWidth : undefined}
        aria-valuemax={name ? maximumColumnWidth : undefined}
        aria-valuenow={name ? width : undefined}
        aria-valuetext={name ? `${width} pixels` : undefined}
        tabIndex={name ? 0 : undefined}
        onPointerDown={beginResize}
        onPointerMove={moveResize}
        onLostPointerCapture={() => { drag.current = null; }}
        onKeyDown={resizeWithKeys}
        sx={{
          position: "absolute",
          insetBlock: 0,
          insetInlineEnd: 0,
          width: 12,
          cursor: "col-resize",
          touchAction: "none",
          zIndex: 1,
          "&::after": { content: '""', position: "absolute", insetBlock: "25%", insetInlineEnd: 4, width: "2px", borderRadius: 1, bgcolor: "divider" },
          "&:hover::after, &:focus-visible::after": { bgcolor: "primary.main" },
          "&:focus-visible": { outline: "2px solid", outlineColor: "primary.main", outlineOffset: -2 },
        }}
      />
    </TableCell>
  );
}
