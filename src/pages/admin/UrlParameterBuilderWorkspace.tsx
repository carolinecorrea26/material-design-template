import { useMemo, useState } from 'react';
import { Alert, Autocomplete, Box, Button, Checkbox, FormControlLabel, Paper, Stack, TextField, Typography } from '@mui/material';
import ContentCopyRoundedIcon from '@mui/icons-material/ContentCopyRounded';
import OpenInNewRoundedIcon from '@mui/icons-material/OpenInNewRounded';
import AdminSiteSelector from '../../components/admin/AdminSiteSelector';
import { Section, Workspace, WorkspaceHeader } from '../../components/admin/AdminPrimitives';
import { buildSiteParameterUrl, initialUrlParameterSelection, urlHomeVariants, urlParameterChoices, validUrlBenefitAmount, type UrlParameterSelection } from '../../admin/urlParameterBuilder';
import { getSitePrototypeUrl } from '../../config/sitePrototype';
import { getRelatedPrototypeLibrary, validatePrototypeEnvelope, type PrototypeLibrary } from '../../domain/prototypeLibrary';
import { requirementUrlValues } from '../../domain/requirementUrlParameters';
import { useServiceData } from '../../hooks/useServiceData';
import { mockRequest } from '../../mock/client';
import { portalDatabaseEnabled } from '../../services/portalClient';

const nativeSelect = { select: { native: true }, inputLabel: { shrink: true } } as const;
const fields = { display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, minmax(0, 1fr))' }, gap: 2 };
const templateLabels: Record<string, string> = { single: 'Single-page layout', multi: 'Multi-page layout' };
const variantLabels: Record<string, string> = { default: 'Standard', 'hero-image': 'Hero image', 'welcome-back': 'Welcome back', quoteFirst: 'Quote first' };
const applicantLabels: Record<string, string> = { member: 'Member only', 'member,spouse': 'Member and spouse only' };

async function loadSite(siteKey: string) {
  if (!portalDatabaseEnabled && import.meta.env.VITE_MOCK_PLATFORM_ENABLED) {
    return validatePrototypeEnvelope(await mockRequest('/prototype/library', { siteKey }), siteKey);
  }
  const library = getRelatedPrototypeLibrary(siteKey);
  if (!library) throw new Error('This Site is unavailable in the prototype catalog.');
  return library;
}

export default function UrlParameterBuilderWorkspace() {
  const [siteKey, setSiteKey] = useState<string | null>(null);
  return <Workspace>
    <WorkspaceHeader title="URL Parameter Builder" description="Choose a Site and configure what applicants see when they open your link." />
    <AdminSiteSelector siteId={siteKey} defaultSiteId={null} onChange={setSiteKey} selectionPrompt="Choose a Site to start building a link.">
      {selected => <SelectedSiteBuilder key={selected} siteKey={selected} />}
    </AdminSiteSelector>
  </Workspace>;
}

function SelectedSiteBuilder({ siteKey }: { siteKey: string }) {
  const { data, error, refresh } = useServiceData(() => loadSite(siteKey), [siteKey]);
  if (error) return <Alert severity="error" action={<Button onClick={refresh}>Retry</Button>}>{error.message}</Alert>;
  if (!data) return <Typography role="status">Loading Site settings…</Typography>;
  return <SiteParameterForm library={data} />;
}

function SiteParameterForm({ library }: { library: PrototypeLibrary }) {
  const [selection, setSelection] = useState(initialUrlParameterSelection);
  const [copy, setCopy] = useState<{ url: string; message: string }>();
  const choices = useMemo(() => urlParameterChoices(library, selection), [library, selection]);
  const { applicantOptions, categoryOptions, productOptions, offeredCategories, presentationProducts } = choices;
  const variants = urlHomeVariants(library, selection.template);
  const enabledPages = library.pages.filter(page => page.enabled);
  const hasPage = (id: string) => enabledPages.some(page => page.key === id);
  const homePath = library.pages.find(page => page.key === 'home')?.definition.path;
  const needsAssociation = library.associationContext.selection?.mode === 'url-parameter';
  const amountInvalid = Boolean(selection.amountProduct && selection.amount && !validUrlBenefitAmount(selection.amount));
  const amountMissing = Boolean(selection.amountProduct && !selection.amount);
  const url = (!needsAssociation || selection.association) && !amountInvalid && !amountMissing
    ? buildSiteParameterUrl(getSitePrototypeUrl(library.site.siteKey, homePath), selection, Boolean(import.meta.env.VITE_STANDALONE_HTML))
    : null;

  function update(patch: Partial<UrlParameterSelection>) {
    setSelection(current => ({ ...current, ...patch }));
  }

  function updateTemplate(template: string) {
    const variant = urlHomeVariants(library, template).some(value => value === selection.variant) ? selection.variant : '';
    update({ template, variant });
  }

  function updateCoverageScope(patch: Partial<UrlParameterSelection>) {
    setSelection(current => {
      const next = { ...current, ...patch };
      const available = urlParameterChoices(library, next);
      next.categories = next.categories.filter(value => available.categoryOptions.some(option => option.value === value));
      next.products = next.products.filter(value => available.productOptions.some(option => option.value === value));
      if (!available.offeredCategories.some(option => option.value === next.firstCategory)) next.firstCategory = '';
      if (!available.presentationProducts.some(option => option.value === next.featuredProduct)) next.featuredProduct = '';
      if (!available.presentationProducts.some(option => option.value === next.amountProduct)) {
        next.amountProduct = '';
        next.amount = '';
        next.lockAmount = false;
      }
      return next;
    });
  }

  async function copyValue(value: string, label: string) {
    if (!url) return;
    const href = url.href;
    try {
      await navigator.clipboard.writeText(value);
      setCopy({ url: href, message: `${label} copied.` });
    } catch {
      setCopy({ url: href, message: 'Clipboard unavailable. Select the text in the field and copy it manually.' });
    }
  }

  return <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'minmax(0, 1fr)', lg: 'minmax(0, 3fr) minmax(0, 2fr)' }, gap: 2.5, alignItems: 'start' }}>
    <Stack spacing={2}>
      <Paper variant="outlined" sx={{ p: 2.5 }}>
        <Section title="Application entry">
          <Box sx={fields}>
            <TextField fullWidth select label="Open to" value={selection.entry} onChange={event => update({ entry: event.target.value })} slotProps={nativeSelect}>
              <option value="">Landing page</option>
              {enabledPages.some(page => page.definition.flow === 'application' && page.definition.type === 'form') && <option value="start">First application step</option>}
              {hasPage('advisor-login') && <option value="advisor">Advisor login</option>}
              {hasPage('resume') && <option value="resume">Resume a saved application</option>}
            </TextField>
            <TextField fullWidth select label="Application layout" value={selection.template} onChange={event => updateTemplate(event.target.value)} slotProps={nativeSelect}>
              <option value="">Site default</option>
              {requirementUrlValues('template').map(value => <option key={value} value={value}>{templateLabels[value] ?? value}</option>)}
            </TextField>
            {!selection.entry && <TextField fullWidth select label="Landing page presentation" value={selection.variant} onChange={event => update({ variant: event.target.value })} slotProps={nativeSelect}>
              <option value="">Site default</option>
              {variants.map(value => <option key={value} value={value}>{variantLabels[value] ?? value}</option>)}
            </TextField>}
            {needsAssociation && <TextField fullWidth select required label="Association" value={selection.association} onChange={event => update({ association: event.target.value })} slotProps={nativeSelect}>
              <option value="">Choose an Association</option>
              {library.associationContext.associations.map(association => <option key={association.id} value={association.id}>{association.name}</option>)}
            </TextField>}
          </Box>
        </Section>
      </Paper>
      <Paper variant="outlined" sx={{ p: 2.5 }}>
        <Section title="Coverage" description="Choose who can apply, which products to show, and what to highlight.">
          <Stack spacing={2}>
            <Box sx={fields}>
              {applicantOptions.length > 0 && <TextField fullWidth select label="Applicants" value={selection.applicant} onChange={event => updateCoverageScope({ applicant: event.target.value })} slotProps={nativeSelect}>
                <option value="">Site default</option>
                {applicantOptions.map(value => <option key={value} value={value}>{applicantLabels[value] ?? value}</option>)}
              </TextField>}
              <Autocomplete multiple options={categoryOptions} value={categoryOptions.filter(option => selection.categories.includes(option.value))}
                isOptionEqualToValue={(a, b) => a.value === b.value}
                onChange={(_, options) => updateCoverageScope({ categories: options.map(option => option.value) })}
                disabled={!categoryOptions.length} renderInput={params => <TextField {...params} label="Coverage categories" placeholder={selection.categories.length ? undefined : 'All available'} />} />
              <Autocomplete multiple options={productOptions} value={productOptions.filter(option => selection.products.includes(option.value))}
                isOptionEqualToValue={(a, b) => a.value === b.value}
                onChange={(_, options) => updateCoverageScope({ products: options.map(option => option.value) })}
                disabled={!productOptions.length} renderInput={params => <TextField {...params} label="Coverage products" placeholder={selection.products.length ? undefined : 'All available'} />} />
              <Autocomplete options={presentationProducts} value={presentationProducts.find(option => option.value === selection.featuredProduct) ?? null}
                isOptionEqualToValue={(a, b) => a.value === b.value}
                onChange={(_, option) => update({ featuredProduct: option?.value ?? '' })}
                disabled={!presentationProducts.length} renderInput={params => <TextField {...params} label="Featured product" />} />
              {!selection.featuredProduct && <TextField fullWidth select label="Show category first" value={selection.firstCategory} onChange={event => update({ firstCategory: event.target.value })}
                disabled={!offeredCategories.length} slotProps={nativeSelect}>
                <option value="">Site default</option>
                {offeredCategories.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
              </TextField>}
              <Autocomplete options={presentationProducts} value={presentationProducts.find(option => option.value === selection.amountProduct) ?? null}
                isOptionEqualToValue={(a, b) => a.value === b.value}
                onChange={(_, option) => update({ amountProduct: option?.value ?? '', amount: '', lockAmount: false })}
                disabled={!presentationProducts.length} renderInput={params => <TextField {...params} label="Preset amount for" />} />
              {selection.amountProduct && <TextField fullWidth required label="Benefit amount" value={selection.amount} error={amountInvalid}
                helperText={amountInvalid ? 'Enter a positive whole number without separators.' : 'Applies where the amount is available to the applicant.'}
                slotProps={{ htmlInput: { inputMode: 'numeric' } }} onChange={event => update({ amount: event.target.value })} />}
            </Box>
            {selection.amountProduct && <FormControlLabel label="Lock the preset amount" control={<Checkbox checked={selection.lockAmount} onChange={event => update({ lockAmount: event.target.checked })} />} />}
            <FormControlLabel label="Preselect eligible coverage" control={<Checkbox checked={selection.preselect} onChange={event => update({ preselect: event.target.checked })} />} />
          </Stack>
        </Section>
      </Paper>
    </Stack>
    <Paper variant="outlined" sx={{ p: 2.5, minWidth: 0, position: { lg: 'sticky' }, top: { lg: 88 } }}>
      <Section title="Generated link">
        {url ? <Stack spacing={2}>
          <TextField fullWidth multiline label="Query string" value={url.search} slotProps={{ input: { readOnly: true, sx: { fontFamily: 'monospace' } } }} />
          <TextField fullWidth multiline label="Prototype URL" value={url.href} slotProps={{ input: { readOnly: true, sx: { fontFamily: 'monospace' } } }} />
          <Stack direction="row" gap={1} flexWrap="wrap">
            <Button variant="outlined" startIcon={<ContentCopyRoundedIcon />} onClick={() => void copyValue(url.search, 'Query string')}>Copy query string</Button>
            <Button variant="contained" startIcon={<ContentCopyRoundedIcon />} onClick={() => void copyValue(url.href, 'Link')}>Copy link</Button>
            <Button component="a" href={url.href} target="_blank" rel="noopener noreferrer" endIcon={<OpenInNewRoundedIcon />}>Open prototype</Button>
          </Stack>
          {copy?.url === url.href && <Typography role="status" variant="body2">{copy.message}</Typography>}
        </Stack> : <Typography variant="body2" color="text.secondary">
          {needsAssociation && !selection.association ? 'Choose an Association to generate the link.' : 'Enter a valid benefit amount to generate the link.'}
        </Typography>}
      </Section>
    </Paper>
  </Box>;
}
