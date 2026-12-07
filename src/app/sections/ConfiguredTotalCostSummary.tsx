import { useContext, type ComponentProps } from 'react';
import TotalCostSummary from '../../components/coverage/TotalCostSummary';
import { ApplicationFormContext } from '../ApplicationFormContext';
import { getPrototypeLibrary, type PrototypeLibrary } from '../../domain/prototypeLibrary';
import { associationRatesSuppressed, resolveRatePresentation } from '../../domain/ratePresentation';
export default function ConfiguredTotalCostSummary({ previewLibrary, ...props }: ComponentProps<typeof TotalCostSummary> & { previewLibrary?: PrototypeLibrary }) {
  const application = useContext(ApplicationFormContext);
  const library = previewLibrary ?? getPrototypeLibrary();
  const values = previewLibrary ? {} : application?.values ?? {};
  return <TotalCostSummary {...props}
    display={library && associationRatesSuppressed(library.site, values) ? { status: 'hidden' } : props.display}
    items={props.items.map(item => {
      const reference = library ? resolveRatePresentation(library.site, item.id).referenceTable : undefined;
      return reference && !item.display ? { ...item, display: { status: 'reference-table', table: reference } } : item;
    })} />;
}

export type { TotalCostSummaryItem } from "../../components/coverage/TotalCostSummary";
