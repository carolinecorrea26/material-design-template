import { useCallback, useState } from "react";

/** Per-table column overrides. Pair with ResizableHeaderCell and a matching colgroup. */
export default function useResizableColumns<K extends string>(initialWidths: Record<K, number>) {
  const [overrides, setOverrides] = useState<Partial<Record<K, number>>>({});

  const resize = useCallback((key: K, nextWidth: number) => {
    setOverrides(previous => ({ ...previous, [key]: nextWidth }));
  }, []);

  return { widths: { ...initialWidths, ...overrides }, resize };
}
