import type { ApplicationFormValues } from "../app/ApplicationFormContext";
import type { SiteId } from "./model";
import { resolveActiveAssociation, resolveAssociationSelection } from "./associationSelection";
import type { PrototypeLibrary } from "../domain/prototypeLibrary";

export const ASSOCIATION_QUERY_PARAM = "association";

export function resolveActiveAssociationFromApplication(
  siteId: SiteId,
  values: Pick<ApplicationFormValues, "membership"> | ApplicationFormValues = {},
  library?: PrototypeLibrary | null,
) {
  const selectedAssociationId =
    typeof values.membership === "string" ? values.membership : null;
  const urlAssociationId =
    typeof window === "undefined"
      ? null
      : new URLSearchParams(window.location.search).get(ASSOCIATION_QUERY_PARAM);

  const selection = { selectedAssociationId, urlAssociationId };
  return library ? resolveAssociationSelection({
    associationSelection: library.associationContext.selection,
    hostingAssociationId: library.site.hostingAssociationKey,
  }, library.associationContext.associations, selection) : resolveActiveAssociation(siteId, selection);
}
