import { useContext } from "react";
import { ApplicationFormContext } from "../ApplicationFormContext";
import { getPrototypeLibrary, type PrototypeLibrary } from "../../domain/prototypeLibrary";
import { associationRatesSuppressed } from "../../domain/ratePresentation";
import type { ComponentProps } from "react";
import EstimatorProductCard from "../../components/coverage/EstimatorProductCard";
import { getSurfaceField } from "../../config/fields/storedSurfaces";
export default function ConfiguredEstimatorProductCard({ previewLibrary, ...props }: ComponentProps<typeof EstimatorProductCard> & { previewLibrary?: PrototypeLibrary }) {
  const application = useContext(ApplicationFormContext);
  const library = previewLibrary ?? getPrototypeLibrary();
  const values = previewLibrary ? {} : application?.values ?? {};
  return <EstimatorProductCard {...props} rateDisplay={library && associationRatesSuppressed(library.site, values) ? { status: "hidden" } : props.rateDisplay} amountField={getSurfaceField("quoteInputs", props.product.categoryId === "DI" || props.product.categoryId === "OO" ? "quote-monthly-amount" : "quote-amount", library) ?? null} selectionField={getSurfaceField("quoteInputs", "quote-selection", library) ?? null} />;
}
