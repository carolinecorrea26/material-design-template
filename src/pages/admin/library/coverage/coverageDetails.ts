import library from "../../../../../requirements/global/admin/library.json";
import type { CoverageAmountAssignment } from "../../../../domain/coverage";
import { formatCoverageAmountAssignment } from "../../../../utils/coverageAmounts";
import { libraryApplicantLabel } from "../shared/libraryApplicants";
import { humanize } from "../shared/libraryRecordColumns";

type Line = string | false | null | undefined;
export type CoverageDetail = string | { applicants: readonly string[]; text: string };

export const applicantLabel = (key: string) => libraryApplicantLabel(key) ?? humanize(key);
export const distinctLines = (lines: Line[]) => [...new Set(lines.filter(Boolean))].join("\n");

export function detailBlock(label: string, ...lines: Line[]) {
  const text = distinctLines(lines);
  return text ? `${label}:\n${text}` : "";
}

export function applicantDetail(applicants: string | readonly string[] | null | undefined, ...lines: Line[]): CoverageDetail {
  const text = distinctLines(lines);
  return applicants?.length ? { applicants: typeof applicants === "string" ? [applicants] : applicants, text } : text;
}

/** One heading per role in each cell, with the rules kept in their original order. */
export function formatCoverageDetails(details: CoverageDetail[]) {
  const unscoped: string[] = [];
  const grouped = new Map<string, string[]>();
  for (const detail of details) {
    if (typeof detail === "string") {
      unscoped.push(detail);
      continue;
    }
    if (!detail.text) continue;
    for (const key of detail.applicants) {
      const label = applicantLabel(key);
      const lines = grouped.get(label) ?? [];
      lines.push(detail.text);
      grouped.set(label, lines);
    }
  }
  return [distinctLines(unscoped), ...Array.from(grouped, ([label, lines]) => detailBlock(label, ...lines))].filter(Boolean).join("\n\n");
}

export function coverageAmountDetails(assignments: CoverageAmountAssignment[] = []) {
  return assignments.map(assignment => {
    const { applicantType, applicantClassId } = assignment.scope ?? {};
    const amount = formatCoverageAmountAssignment(assignment, { multiline: true });
    const text = applicantClassId ? detailBlock(humanize(applicantClassId), amount) : amount;
    return applicantType ? applicantDetail(applicantType, text) : detailBlock(library.labels.allApplicants, text);
  });
}
