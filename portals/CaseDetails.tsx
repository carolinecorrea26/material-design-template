import { Box, Typography } from '@mui/material';
type CaseDetailsRecord = { applicant: { name: string; email: string }; product: string; coverageAmount: string };

export function CaseDetails({ record, productLabel = 'Product' }: { record: CaseDetailsRecord; productLabel?: string }) {
  return <Box component="dl" sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' }, gap: 2, m: 0 }}>
    {([
      ['Applicant', record.applicant.name], ['Email', record.applicant.email], [productLabel, record.product], ['Requested coverage', record.coverageAmount],
    ] as const).map(([label, value]) => <Box key={label}>
      <Typography component="dt" variant="body2" color="text.secondary">{label}</Typography>
      <Typography component="dd" sx={{ m: 0, overflowWrap: 'anywhere' }}>{value}</Typography>
    </Box>)}
  </Box>;
}
