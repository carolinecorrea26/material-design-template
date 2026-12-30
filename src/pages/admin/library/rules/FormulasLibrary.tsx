import { useContext } from 'react';
import { LibraryProjectContext, matchesLibraryProject } from '../../../../domain/libraryProjectState';
import ResponsiveTableContainer from "../../../../components/docs/ResponsiveTableContainer";
import { LibraryProjectCells, LibraryProjectHeaders } from '../../../../components/docs/LibraryProjectCells';
import LibraryTag from "../../../../components/docs/LibraryTag";
import { Table, TableBody, TableCell, TableHead, TableRow, Typography } from "@mui/material";
import pricing from "../../../../../requirements/global/coverage/formulas/pricing.json";
import needs from "../../../../../requirements/global/coverage/formulas/coverage-needs.json";
import { formatUSD } from "../../../../utils/formatUSD";

type Rate = { basis: string; rate: number };
type Formula = { id: string; name: string; status: string; authority: string; type: string; statement: string; source: string; [key: string]: unknown };

export const formulas: Formula[] = [...pricing.formulas, ...needs.formulas];

const rateText = ({ basis, rate }: Rate) => basis === "per-thousand" ? `$${rate.toFixed(2)} per $1,000` : `${rate}% of amount`;

/** Plain-language summary of a formula record's values. */
export function formulaValues(formula: Formula): string {
  if (formula.type === "category-rates") {
    const categories = Object.entries(formula.categories as Record<string, Rate>).map(([category, rate]) => `${category}: ${rateText(rate)}`);
    return [...categories, `Other categories: ${rateText(formula.default as Rate)}`, `Minimum: $${(formula.minimumMonthly as number).toFixed(2)}/mo`].join("; ");
  }
  if (formula.type === "rider-factor") return "Priced on the rider amount, or the base amount when the rider has no amount, times the rider premium factor";
  if (formula.type === "frequency-factors") return Object.entries(formula.factors as Record<string, number>).map(([frequency, months]) => `${frequency} ×${months}`).join("; ");
  if (formula.type === "coverage-needs") {
    const { yearFactors, finalExpensePercent, finalExpenseMinimum } = formula.life as typeof needs.formulas[number]["life"];
    const factors = (values: Record<string, number>) => Object.entries(values).map(([years, factor]) => `${years} yr × ${factor}`).join(", ");
    const threshold = formatUSD(finalExpenseMinimum * 100 / finalExpensePercent, 0);
    return [
      `Legacy income replacement factors (${factors(yearFactors["needs-years-to-replace"])}).`,
      `Legacy college factors (${factors(yearFactors["needs-years-before-college"])}).`,
      `Use ${finalExpensePercent}% of final expenses at ${threshold} and above.`,
      `Round estimates to the nearest ${formatUSD(formula.roundToDollars as number, 0)}.`,
    ].join(" ");
  }
  return "";
}

/** Shared requirements and mock pricing formula records. */
export default function FormulasLibrary() {
  const project = useContext(LibraryProjectContext);
  const rows = formulas.filter(row => matchesLibraryProject(row, project));
  if (project?.state === 'Future' && !rows.length) return null;
  return <ResponsiveTableContainer variant="library" scrollLabel="Formulas table scroll area">
    <Table size="small" aria-label="Formulas">
      <TableHead><TableRow><TableCell>Formula</TableCell><TableCell>Status</TableCell><TableCell>Authority</TableCell><TableCell>Statement</TableCell><TableCell>Values</TableCell>{project && <LibraryProjectHeaders />}</TableRow></TableHead>
      <TableBody>{rows.map(formula => <TableRow key={formula.id}>
        <TableCell>
          <Typography variant="body2" sx={{ fontWeight: 600 }}>{formula.name}</Typography>
          <Typography variant="caption" sx={{ fontFamily: "monospace" }}>{formula.id}</Typography>
        </TableCell>
        <TableCell><LibraryTag label={formula.status} /></TableCell>
        <TableCell><LibraryTag label={formula.authority === "mock" ? "Mock" : "Requirement"} /></TableCell>
        <TableCell>{formula.statement}</TableCell>
        <TableCell>{formulaValues(formula)}</TableCell>
        {project && <LibraryProjectCells row={formula} />}
      </TableRow>)}</TableBody>
    </Table>
  </ResponsiveTableContainer>;
}
