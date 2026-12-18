import SinglePageSections from "../components/layout/SinglePageSections";
import { applicationPageComponents } from './pageComponents';
import type { PageId } from "../types";
import { useApplicationForm } from "./ApplicationFormContext";

export default function SinglePageApplication({ initialPageId }: { initialPageId?: PageId }) {
  const { getApplicationGeneration } = useApplicationForm();
  return <SinglePageSections key={getApplicationGeneration?.()} initialPageId={initialPageId} renderPage={pageId => {
    const Component = applicationPageComponents[pageId];
    return Component ? <Component key={pageId} /> : null;
  }} />;
}
