import type { ApplicationFormValues } from "../app/ApplicationFormContext";
import type { PrototypeLibrary } from "../domain/prototypeLibrary";
import type { SiteId } from "./model";
import { resolveActiveAssociation, resolveAssociationSelection } from "./associationSelection";

export const ASSOCIATION_QUERY_PARAM = "association";

export function resolveActiveAssociationFromApplication(
  siteId: SiteId,
  values: Pick<ApplicationFormValues, "membership"> | ApplicationFormValues = {},
  library?: Pick<PrototypeLibrary, 'associationContext' | 'site'>,
) {
  const selectedAssociationId =
    typeof values.membership === "string" ? values.membership : null;
  const urlAssociationId =
    typeof window === "undefined"
      ? null
      : new URLSearchParams(window.location.search).get(ASSOCIATION_QUERY_PARAM);

  const context = { selectedAssociationId, urlAssociationId };
  return library
    ? resolveAssociationSelection({
        hostingAssociationId: library.site.hostingAssociationKey,
        associationSelection: library.associationContext.selection,
      }, library.associationContext.associations, context)
    : resolveActiveAssociation(siteId, context);
}
