import { useId, useState } from 'react';
import { Box, Button, Stack, Tab, Tabs, Typography } from '@mui/material';
import { useForm } from 'react-hook-form';
import type { NeedsCalculatorTab } from '../../config/fields/needsCalculatorFields';
import type { SiteContent } from '../../content/types';
import { calculateCoverageNeed, roundCoverageNeed } from '../../domain/coverageNeeds';
import { formatUSD } from '../../utils/formatUSD';
import FieldRenderer from '../forms/FieldRenderer';
import SectionDivider from '../layout/SectionDivider';

type Props = {
  tabs: NeedsCalculatorTab[];
  copy: SiteContent['coverage']['needsCalculator'];
  title: string;
};

export default function CoverageNeedsCalculator({ tabs, copy, title }: Props) {
  const [activeTab, setActiveTab] = useState<NeedsCalculatorTab['id']>('life');
  const [results, setResults] = useState<Partial<Record<NeedsCalculatorTab['id'], number>>>({});
  const tabId = useId();
  const { control, handleSubmit, formState: { errors } } = useForm<Record<string, string | boolean | string[]>>({ defaultValues: {} });
  const calculate = handleSubmit(values => {
    const tab = tabs.find(tab => tab.id === activeTab)!;
    const inputs = Object.fromEntries(tab.sections.flatMap(section =>
      Object.entries(section.mapping.fieldToKey).map(([id, key]) => [id, values[key]])));
    setResults(current => ({ ...current, [activeTab]: calculateCoverageNeed(activeTab, inputs) }));
  });
  const result = results[activeTab];
  let estimate: string | undefined;
  if (result !== undefined) {
    if (result < 0) {
      estimate = copy['no-additional-coverage'];
    } else {
      const amount = formatUSD(roundCoverageNeed(result), 0);
      estimate = activeTab === 'disability' && Number.isFinite(result)
        ? copy['monthly-result'].replace('{{amount}}', amount)
        : amount;
    }
  }

  return (
    <Stack spacing={2}>
      <Tabs value={activeTab} onChange={(_, value: NeedsCalculatorTab['id']) => setActiveTab(value)}
        aria-label={title} variant="fullWidth"
        sx={{ '& .MuiTab-root': { minWidth: 0, px: 1, whiteSpace: 'normal' } }}>
        {tabs.map(tab => (
          <Tab key={tab.id} value={tab.id} label={copy[tab.labelKey]}
            id={`${tabId}-tab-${tab.id}`} aria-controls={`${tabId}-panel-${tab.id}`} />
        ))}
      </Tabs>
      <Typography variant="body2" color="text.secondary">{copy.intro}</Typography>

      {tabs.map(tab => (
        <Box key={tab.id} id={`${tabId}-panel-${tab.id}`} role="tabpanel"
          aria-labelledby={`${tabId}-tab-${tab.id}`} hidden={tab.id !== activeTab}>
          {tab.id === activeTab && tab.sections.map(section => (
            <SectionDivider key={section.id} label={section.label} variant="subsection">
              {section.mapping.fields.map(field => {
                const id = section.mapping.fieldToKey[field.id];
                return <FieldRenderer key={id} field={{ ...field, id }} control={control} errors={errors}
                  onValueChange={() => setResults(current => ({ ...current, [tab.id]: undefined }))} />;
              })}
            </SectionDivider>
          ))}
        </Box>
      ))}

      <Button type="button" variant="contained" fullWidth onClick={calculate}>
        {copy.calculate}
      </Button>

      <Stack component="section" spacing={1} textAlign="center" sx={{ borderTop: 1, borderColor: 'divider', pt: 2 }}>
        <Typography component="h3" variant="h6">{copy[`${activeTab}-estimate`]}</Typography>
        <Box component="output" role="status" aria-label={copy[`${activeTab}-estimate`]} sx={{ minHeight: '1.5em' }}>
          {estimate}
        </Box>
      </Stack>
    </Stack>
  );
}
