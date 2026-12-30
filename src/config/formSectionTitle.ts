import peopleContent from "../../requirements/global/content/wording/people.json";
import PersonRoundedIcon from "@mui/icons-material/PersonRounded";
import SupervisorAccountRoundedIcon from "@mui/icons-material/SupervisorAccountRounded";
import EscalatorWarningRoundedIcon from "@mui/icons-material/EscalatorWarningRounded";
import type { CoverageApplicantId } from "./coverages/types";
import type { ClientApplicantLabels } from "./clients/types";

export type ApplicantSectionId = "self" | "spouse" | "child";

type SectionLabelConfig = {
  labels: Partial<Record<CoverageApplicantId, string>>;
  sectionTitles: Partial<Record<ApplicantSectionId, string>>;
  showIcons: {
    applicant: boolean;
    section: boolean;
  };
};

const MAX_APPLICANT_LABEL_LENGTH = 20;

const defaultApplicantLabels: Record<CoverageApplicantId, string> = {
  member: peopleContent["people.self"],
  spouse: peopleContent["people.spouse"],
  child: peopleContent["people.child"],
};

const defaultApplicantSectionTitles: Record<ApplicantSectionId, string> = {
  self: peopleContent["people.self"],
  spouse: peopleContent["people.spouse"],
  child: peopleContent["people.child"],
};

// Configure section labels and icon visibility here.
export const sectionLabelConfig: SectionLabelConfig = {
  labels: {},
  sectionTitles: {},
  showIcons: {
    applicant: true,
    section: true,
  },
};

export const applicantLabels: Record<CoverageApplicantId, string> = {
  ...defaultApplicantLabels,
  ...sectionLabelConfig.labels,
};

export const applicantSectionTitles: Record<ApplicantSectionId, string> = {
  ...defaultApplicantSectionTitles,
  ...sectionLabelConfig.sectionTitles,
};

export const applicantIcons = {
  self: PersonRoundedIcon,
  spouse: SupervisorAccountRoundedIcon,
  child: EscalatorWarningRoundedIcon,
} satisfies Record<ApplicantSectionId, typeof PersonRoundedIcon>;

export const coverageApplicantToSection: Record<
  CoverageApplicantId,
  ApplicantSectionId
> = {
  member: "self",
  spouse: "spouse",
  child: "child",
};

function truncateLabel(label: string): string {
  return label.slice(0, MAX_APPLICANT_LABEL_LENGTH);
}

/**
 * Resolve applicant labels from client overrides, falling back to defaults.
 * Labels are truncated to 20 characters max.
 */
export function getResolvedApplicantLabels(
  clientOverrides?: ClientApplicantLabels,
): Record<CoverageApplicantId, string> {
  return {
    member: truncateLabel(
      clientOverrides?.member ?? defaultApplicantLabels.member,
    ),
    spouse: truncateLabel(
      clientOverrides?.spouse ?? defaultApplicantLabels.spouse,
    ),
    child: truncateLabel(
      clientOverrides?.child ?? defaultApplicantLabels.child,
    ),
  };
}

/**
 * Resolve applicant section titles from client overrides, falling back to defaults.
 * Labels are truncated to 20 characters max.
 */
export function getResolvedApplicantSectionTitles(
  clientOverrides?: ClientApplicantLabels,
): Record<ApplicantSectionId, string> {
  return {
    self: truncateLabel(
      clientOverrides?.member ?? defaultApplicantSectionTitles.self,
    ),
    spouse: truncateLabel(
      clientOverrides?.spouse ?? defaultApplicantSectionTitles.spouse,
    ),
    child: truncateLabel(
      clientOverrides?.child ?? defaultApplicantSectionTitles.child,
    ),
  };
}
