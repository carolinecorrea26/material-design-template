import { getSurfaceFields } from "../../config/fields/storedSurfaces";
import { getPrototypeLibrary } from "../../domain/prototypeLibrary";
import { getActiveClient } from "../../config/client/getActiveClient";
import { filterEligibleStateOptions } from "../../domain/applicantExperience";
import { withRequirementFields } from "../../domain/requirementFields";
import { quoteFollowUps } from "./quoteFollowUps";
import { resolveSiteId } from "../../data/activeSite";
/** Installed pages and detached examples consume the same compiled field surface. */
export function quoteEligibilityPresentation(library = getPrototypeLibrary()) {
  const experience = (library?.client ?? getActiveClient()).applicantExperience;
  const stored = getSurfaceFields("quoteInputs", library);
  const fields = library ? stored : withRequirementFields(stored, { component: "quote-calculator" }, resolveSiteId(), quoteFollowUps);
  return { fields: fields.map(field => filterEligibleStateOptions(field, experience)), eligibleStatesOnly: experience?.eligibleStatesOnly, maxAge: library ? null : 80 };
}
