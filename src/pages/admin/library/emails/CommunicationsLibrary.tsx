import { useMemo } from 'react';
import EmailTemplatesTable from '../../../../components/docs/EmailTemplatesTable';
import { resolveCompiledPrototypeLibrary } from '../../../../domain/prototypeLibrary';
import { compileLibraryCatalog } from '../../../../services/libraryCatalogService';
import { useLibraryCatalog } from '../shared/LibraryCatalogContext';
export default function CommunicationsLibrary({ siteKey }: { siteKey: string }) {
  const catalog = useLibraryCatalog();
  const { data } = useMemo(() => compileLibraryCatalog(catalog, siteKey), [catalog, siteKey]);
  const library = useMemo(() => siteKey === 'all' ? undefined : resolveCompiledPrototypeLibrary(data, siteKey, catalog.revision), [data, siteKey, catalog.revision]);
  return <EmailTemplatesTable key={`${siteKey}:${catalog.revision}`} siteId={siteKey} library={library} assignments={data.siteEmailTemplates} />;
}
