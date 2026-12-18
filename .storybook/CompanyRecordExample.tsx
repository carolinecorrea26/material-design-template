import { useForm } from 'react-hook-form';
import { Box } from '@mui/material';
import DynamicList from '../src/components/forms/DynamicList';
import { getPrototypeLibrary } from '../src/domain/prototypeLibrary';
import { renderDisabilityCompanySummary } from '../src/components/profile/ProfileSections';
import examples from '../requirements/global/prototype-fixtures/company-records.json';

export default function CompanyRecordExample({ populated = false, atLimit = false }: { populated?: boolean; atLimit?: boolean }) {
  const collection = getPrototypeLibrary()?.fieldCollections.selfDisabilityCompanies;
  if (!collection) throw new Error('Missing fresh-start disability-company collection');
  const companies = atLimit ? Array.from({ length: collection.maxItems }, (_, index) => {
    const company = examples.companies[index % examples.companies.length];
    return { ...company, company: `${company.company} ${index + 1}` };
  }) : populated ? structuredClone(examples.companies) : [];
  const { control } = useForm<Record<string, unknown>>({
    defaultValues: { [collection.name]: companies },
  });
  return <Box sx={{ maxWidth: 480 }}>
    <DynamicList
      control={control}
      name={collection.name}
      label={collection.label}
      mapping={collection.mapping}
      renderItem={renderDisabilityCompanySummary}
      getItemLabel={item => item.company}
      maxItems={collection.maxItems}
    />
  </Box>;
}

