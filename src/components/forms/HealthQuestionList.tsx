import { getResolvedApplicantLabels } from '../../config/formSectionTitle';
import { requirementText } from "../../domain/requirementContent";
import { useId, type ReactNode } from "react";
import { Box, Stack } from "@mui/material";
import ApplicantSectionDivider from "../layout/ApplicantSectionDivider";
import { FieldGroup } from "../layout/SectionDivider";
import SectionHeading, { HeadingScope } from "../layout/SectionHeading";
import presentation from "../../../requirements/global/configurations/presentation-tokens.json";
import type { ClientApplicantLabels } from "../../config/clients/types";

export type HealthQuestionEntry = {
  key: string;
  order: number;
  applicant: "self" | "spouse";
  content: ReactNode;
};

/** One question at a time, with independent applicant controls and detail lists. */
export default function HealthQuestionList({ entries, applicantHeadings, labels }: { entries: HealthQuestionEntry[]; applicantHeadings: Record<"self" | "spouse", boolean>; labels?: ClientApplicantLabels }) {
  const id = useId();
  const groups = new Map<string, { key: string; order: number; entries: HealthQuestionEntry[] }>();
  for (const entry of entries) {
    const group = groups.get(entry.key) ?? { key: entry.key, order: entry.order, entries: [] };
    group.entries.push(entry);
    groups.set(entry.key, group);
  }
  return <Stack spacing={presentation.headings.sectionGap}>{[...groups.values()].sort((a, b) => a.order - b.order).map((group, index) => <Stack
    component="section" key={group.key} spacing={presentation.headings.contentGap} aria-labelledby={`${id}-${index}`} data-health-question={group.key}
  >
    <SectionHeading id={`${id}-${index}`}>{requirementText("health.question-title", { number: String(index + 1) })}</SectionHeading>
    <HeadingScope>{[...group.entries].sort((a, b) => Number(a.applicant === "spouse") - Number(b.applicant === "spouse")).map(entry => {
      const showHeading = applicantHeadings[entry.applicant];
      const applicantLabel = getResolvedApplicantLabels(labels)[entry.applicant === "self" ? "member" : "spouse"];
      return <Box component={showHeading ? "div" : "section"} key={entry.applicant}
        aria-label={showHeading ? undefined : applicantLabel} data-health-applicant={entry.applicant}>
        <ApplicantSectionDivider labels={labels} applicant={entry.applicant} showLabel={showHeading}>
          <FieldGroup className="FieldGroup-root">{entry.content}</FieldGroup>
        </ApplicantSectionDivider>
      </Box>;
    })}</HeadingScope>
  </Stack>)}</Stack>;
}
