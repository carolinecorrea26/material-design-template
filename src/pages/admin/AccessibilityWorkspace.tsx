import { Navigate, useSearchParams } from 'react-router-dom';
import { libraryHref } from './library/LibraryLink';

export default function AccessibilityWorkspace() {
  const [search] = useSearchParams();
  return <Navigate replace to={libraryHref('accessibility', search)} />;
}
