import { act } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it } from "vitest";
import { createTheme, getContrastRatio } from "@mui/material/styles";
import LibraryTag, { libraryTagColors, libraryTagTone } from "./LibraryTag";
import { siteMigrationStages } from "../../domain/sites";
import presentation from "../../../requirements/global/configurations/presentation-tokens.json";

const theme = createTheme();

describe("Library tag presentation", () => {
  it("assigns the same semantic color to matching meanings across the model", () => {
    expect(siteMigrationStages.map(libraryTagTone)).toEqual(["neutral", "info", "info", "info", "warning", "warning", "success"]);
    expect(libraryTagTone("Unclassified")).toBe("neutral");
    expect(libraryTagTone("Blocked")).toBe("error");
    expect(libraryTagColors("In review", theme)).toEqual(libraryTagColors(" qa ", theme));
    expect(libraryTagColors("Requirements", theme)).not.toEqual(libraryTagColors("QA", theme));
    expect(libraryTagColors("Enabled", theme)).toEqual(libraryTagColors("Approved", theme));
  });

  it("uses the modeled tone for each Storybook example", () => {
    for (const [tone, group] of Object.entries(presentation.tags)) {
      expect(group.examples.map(libraryTagTone)).toEqual(group.examples.map(() => tone));
    }
    const labels = Object.values(presentation.tags).flatMap(group => group.labels.map(label => label.toLowerCase()));
    expect(new Set(labels).size).toBe(labels.length);
  });

  it("keeps the information tag readable with a pale custom theme", () => {
    const paleTheme = createTheme({ palette: { primary: { main: "#fff" } } });
    const { color, backgroundColor } = libraryTagColors("Requirements", paleTheme);
    expect(getContrastRatio(color, backgroundColor)).toBeGreaterThanOrEqual(4.5);
  });

  it("renders a noninteractive tag with whole-word wrapping", async () => {
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    try {
      await act(async () => root.render(<LibraryTag label="Stakeholder review" variant="outlined" size="medium" clickable onClick={() => {}} />));
      const chip = host.querySelector(".MuiChip-filled.MuiChip-sizeSmall")!;
      expect(chip.classList.contains("MuiChip-clickable")).toBe(false);
      expect(chip.getAttribute("role")).not.toBe("button");
      const label = chip.querySelector(".MuiChip-label")!;
      expect(label.textContent).toBe("Stakeholder review");
      expect(getComputedStyle(label).whiteSpace).toBe("normal");
      expect(getComputedStyle(label).overflowWrap).toBe("break-word");
    } finally {
      await act(async () => root.unmount());
      host.remove();
    }
  });
});
