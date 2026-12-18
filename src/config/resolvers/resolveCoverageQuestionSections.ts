import type { ClientCoverageQuestions } from "../clients/types";
import type { CoverageCategoryId } from "../coverages/types";
import { getCategoryQuestionFieldIds } from "../coverageQuestionRequirements";
import { getPrototypeLibrary, type PrototypeLibrary } from "../../domain/prototypeLibrary";
import type {
  PageSectionConfig,
} from "../pageSections/types";

export type ResolveCoverageQuestionSectionsOptions = {
  sections: PageSectionConfig[];
  selectedCategories: CoverageCategoryId[];
  coverageQuestions?: ClientCoverageQuestions;
};

/**
 * Resolves category and client configuration into render-ready sections.
 * UI consumers do not need to know which section IDs belong to each group.
 */
export function resolveCoverageQuestionSections({
  sections,
  selectedCategories,
  coverageQuestions,
}: ResolveCoverageQuestionSectionsOptions, library: PrototypeLibrary | null = getPrototypeLibrary()): PageSectionConfig[] {
  if (selectedCategories.length === 0) return [];

  const removedDefaults = new Set(coverageQuestions?.removeDefaults ?? []);

  const requiredByApplicant = {
    self: new Set(getCategoryQuestionFieldIds(selectedCategories, "self", undefined, library)),
    spouse: new Set(getCategoryQuestionFieldIds(selectedCategories, "spouse", undefined, library)),
  };
  return sections.filter(section => section.role === "questions").flatMap((section) => {
    if (coverageQuestions?.always?.includes(section.id)) {
      return [{ ...section, fieldIds: [...section.fieldIds] }];
    }

    const isClientAddition = selectedCategories.some((categoryId) =>
      coverageQuestions?.[categoryId]?.includes(section.id),
    );
    if (isClientAddition) {
      return [{ ...section, fieldIds: [...section.fieldIds] }];
    }

    if (removedDefaults.has(section.id)) return [];

    const applicant = section.applicant === "spouse" ? "spouse" : "self";
    const fieldIds = section.fieldIds.filter(fieldId => requiredByApplicant[applicant].has(fieldId));

    return fieldIds.length > 0 ? [{ ...section, fieldIds }] : [];
  });
}
