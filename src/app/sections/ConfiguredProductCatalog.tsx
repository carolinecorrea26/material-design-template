import type { ComponentProps } from "react";
import ProductCatalog, { ProductCard as ProductCardView, type ProductPresentation } from "../../components/coverage/ProductCatalog";
import { useApplicationForm } from "../ApplicationFormContext";
import { getActiveClient } from "../../config/client/getActiveClient";
import { getActiveSite } from "../../data";
import { getPrototypeLibrary } from "../../domain/prototypeLibrary";
import { associationRatesSuppressed, resolveRatePresentation } from "../../domain/ratePresentation";
import { activeFirstCoverageCategory, activeFeaturedProduct } from "../../config/client/coverageProductScope";
import { applicationCoverageName } from "../../domain/coverageRuntime";
function presentationFor(products: ComponentProps<typeof ProductCatalog>["categoryProducts"], values: import("../ApplicationFormContext").ApplicationFormValues) {
  const client = getActiveClient(), library = getPrototypeLibrary(), siteId = getActiveSite().id;
  const presentation: ProductPresentation = {
    productNames: Object.fromEntries(products.map(product => [product.id, applicationCoverageName(product, values)])),
    coverageConfig: client.coverages, applicantLabels: client.applicantLabels, helpPhone: client.support.helpPhone,
    featuredProduct: activeFeaturedProduct(siteId), firstCategory: activeFirstCoverageCategory(siteId),
    aggregateNotes: (library?.settings.coveragePolicy as { aggregateNotes?: ProductPresentation['aggregateNotes'] } | undefined)?.aggregateNotes,
    ratesSuppressed: library ? associationRatesSuppressed(library.site, values) : false,
    ratePresentations: library ? Object.fromEntries(products.map(product => [product.id, resolveRatePresentation(library.site, product.id, String(values.association ?? values.membership ?? ""))])) : {},
  };
  return presentation;
}
export default function ConfiguredProductCatalog(props: ComponentProps<typeof ProductCatalog>) {
  const { values, setPageValues } = useApplicationForm();
  return <ProductCatalog {...props} applicationValues={values} onExistingBenefitChange={(field, value) => setPageValues({ [field]: value })} presentation={presentationFor(props.categoryProducts, values)} />;
}
export function ProductCard(props: ComponentProps<typeof ProductCardView>) {
  const { values, setPageValues } = useApplicationForm();
  return <ProductCardView onExistingBenefitChange={(field, value) => setPageValues({ [field]: value })} {...props} applicationValues={values} presentation={presentationFor([props.coverage], values)} />;
}
