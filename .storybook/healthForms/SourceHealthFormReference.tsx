import { Box, Link, Stack, Typography } from '@mui/material';
import PageShell from '../../src/components/layout/PageShell';
import FormShell from '../../src/components/layout/FormShell';
import { sourceHealthForm } from './catalog';

export const sourceHealthReferenceParameters = {
  standalone: true,
  layout: 'fullscreen',
  controls: { disable: true },
  docs: { description: { component: 'Supplied Health form wording and instructions for source review.' } },
} as const;

export default function SourceHealthFormReference({ formKey }: { formKey: string }) {
  const form = sourceHealthForm(formKey);
  return <Box component="main" sx={{ width: '100%', p: { xs: 2, md: 4 } }}>
    <PageShell title={form.key} subhead={`${form.sheet} workbook · Section ${form.section}`}>
      <Stack spacing={2}>
        <Link href="./?path=/story/pages-health-tele--full-source-questionnaire" target="_top">
          Open the current Health questionnaire example
        </Link>
        <FormShell>
          <Stack spacing={2.5}>
            {form.rows.map(row => <Box component="section" key={row.row} data-source-row={row.row}>
              <Typography component="h3" variant="subtitle2" color="text.secondary">
                Workbook row {row.row}{row.id ? ` · ID ${row.id}` : ''}
              </Typography>
              {row.text && <Typography component="p" sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{row.text}</Typography>}
              {row.notes && <Typography component="p" variant="body2" sx={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere', mt: row.text ? 1 : 0 }}>{row.notes}</Typography>}
            </Box>)}
          </Stack>
        </FormShell>
        <Box component="details" sx={{ p: 1, overflowWrap: 'anywhere' }}>
          <Typography component="summary" sx={{ cursor: 'pointer' }}>Captured form text</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>{form.sourceReference}</Typography>
          <Typography component="div" sx={{ whiteSpace: 'pre-wrap', mt: 1 }}>{form.sourceText}</Typography>
        </Box>
      </Stack>
    </PageShell>
  </Box>;
}
