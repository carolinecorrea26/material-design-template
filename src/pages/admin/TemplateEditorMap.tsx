import {
  Alert, Box, Breadcrumbs, Button, ButtonBase, Chip, Divider, Link, Paper, Stack, Typography,
} from '@mui/material';
import AltRouteRoundedIcon from '@mui/icons-material/AltRouteRounded';
import FactCheckOutlinedIcon from '@mui/icons-material/FactCheckOutlined';
import BadgeOutlinedIcon from '@mui/icons-material/BadgeOutlined';
import { Link as RouterLink } from 'react-router-dom';
import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { progressSteps } from '../../config/progressSteps';
import { getSitePagePrototypeUrl } from '../../config/sitePrototype';
import { supportAddressLines, type ClientSupport } from '../../domain/configuration';
import { supportPhoneHref } from '../../data/siteSupport';
import { resolveCompiledEffectiveSite } from '../../domain/effectiveSite';
import { resolvePageCatalog } from '../../domain/pageCatalog';
import { getPrototypeLibrary } from '../../domain/prototypeLibrary';
import { globalTemplateAmountTarget, templateProperties, usesTemplateAmount, type TemplateProperty } from '../../domain/templateEdits.mjs';
import type { Page } from '../../domain/pages';
import type { LibraryCatalog } from '../../services/libraryCatalogService';
import type { TemplateEditorData } from '../../services/templateEditor';
import { fieldDisplayName } from './library/fieldCatalogRows';
import { humanize, readableValue } from './library/libraryRecordColumns';

const areas = [
  { id: 'journey', name: 'Application journey', description: 'Follow what applicants see and do from the first visit through confirmation.', icon: AltRouteRoundedIcon },
  { id: 'products', name: 'Products & eligibility', description: 'Find the coverage this Site offers, who qualifies, and which limits and options apply.', icon: FactCheckOutlinedIcon },
  { id: 'identity', name: 'Site identity & support', description: 'Find branding, association information, and the ways applicants can get help.', icon: BadgeOutlinedIcon },
];
const productGroups = [
  { id: 'limits', name: 'Coverage limits' },
  { id: 'eligibility', name: 'Applicant eligibility' },
  { id: 'options', name: 'Coverage options' },
];
const identityGroups = [
  { id: 'branding', name: 'Branding' },
  { id: 'associations', name: 'Association information' },
  { id: 'support', name: 'Applicant support' },
];
const supportFields = {
  contactName: 'Name', address: 'Address', phone: 'Phone',
  helpPhone: 'Applicant support phone', email: 'Email', website: 'Website', phoneHours: 'Phone hours', salesContact: 'Sales contact',
} satisfies Record<Exclude<keyof ClientSupport, 'phoneDisplay'>, string>;

export function editorLocation(site: string, path: string[] = []) {
  const search = new URLSearchParams();
  if (site) search.set('site', site);
  if (path.length) search.set('map', path.join('/'));
  return { search: search.size ? '?' + search.toString() : '' };
}

export function propertyLocation(property: TemplateProperty) {
  if (property.productAmount) return ['products', property.productAmount.product, 'limits', property.id];
  const page = property.pages[0];
  const stage = progressSteps.find(step => step.pageIds.includes(page)) ?? progressSteps[0];
  return ['journey', stage.id, page, property.id];
}

const groupGrid = { display: 'grid', gridTemplateColumns: { xs: '1fr', md: 'repeat(2, minmax(0, 1fr))' }, gap: 1.5 };
const mapGrid = { ...groupGrid, gridTemplateColumns: { xs: '1fr', md: 'repeat(3, minmax(0, 1fr))' } };
const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });
export const formatEditorValue = (property: TemplateProperty | undefined, value: string) => property?.productAmount ? dollars.format(Number(value)) : value;

function Choice({ to, name, detail, icon, featured }: {
  to: ReturnType<typeof editorLocation>; name: string; detail?: string; icon?: ReactNode; featured?: boolean;
}) {
  return <ButtonBase component={RouterLink} to={to} sx={{
    p: featured ? 2.5 : 2, textAlign: 'left', border: 1, borderColor: 'divider', borderRadius: 2,
    bgcolor: 'background.paper', display: 'flex', width: '100%', alignItems: featured ? 'flex-start' : 'center',
    '&:hover, &.Mui-focusVisible': { borderColor: 'primary.main', bgcolor: 'action.hover' },
    '&.Mui-focusVisible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 2 },
  }}>
    <Stack gap={featured ? 1.25 : 0.5} sx={{ flex: 1, alignSelf: 'stretch', minWidth: 0 }}>
      {icon && <Box sx={{ display: 'grid', placeItems: 'center', width: 44, height: 44, borderRadius: 1.5, bgcolor: 'action.selected', color: 'primary.main', mb: 0.5 }}>{icon}</Box>}
      <Typography component="span" variant={featured ? 'subtitle1' : 'body1'} fontWeight={750}>{name}</Typography>
      {detail && <Typography component="span" variant="body2" color="text.secondary">{detail}</Typography>}
    </Stack>
  </ButtonBase>;
}

function Facts({ rows }: { rows: { key?: string; name: string; value: ReactNode; scope?: string }[] }) {
  return <Stack component="dl" divider={<Divider />} sx={{ m: 0 }}>
    {rows.map(row => <Box key={row.key ?? row.name} sx={{ py: 1.25, display: 'grid', gridTemplateColumns: { xs: '1fr', sm: 'minmax(10rem, 1fr) 2fr' }, gap: 0.5 }}>
      <Typography component="dt" fontWeight={600}>{row.name}</Typography>
      <Stack component="dd" direction="row" gap={1} alignItems="start" flexWrap="wrap" sx={{ m: 0 }}>
        <Typography sx={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{row.value}</Typography>
        {row.scope && <Chip size="small" variant="outlined" label={row.scope} />}
      </Stack>
    </Box>)}
  </Stack>;
}

function editorPagePreviewUrl(site: string, page: Page, template: 'single' | 'multi' | undefined) {
  const url = new URL(getSitePagePrototypeUrl(site, page.id, page.path, { template }));
  url.searchParams.set('editorPreview', '1');
  return url.href;
}

function PagePreview({ page, site, siteName, template }: { page: Page; site: string; siteName?: string; template?: 'single' | 'multi' }) {
  const name = page.displayName ?? page.id;
  const url = editorPagePreviewUrl(site, page, template);
  return <Paper component="section" aria-label="Page preview" variant="outlined" sx={{ overflow: 'hidden' }}>
    <Stack direction="row" gap={1} alignItems="center" justifyContent="space-between" flexWrap="wrap" sx={{ p: 1.5 }}>
      <Typography component="h3" fontWeight={700}>{name} preview{siteName && ` · ${siteName}`}</Typography>
      <Button href={url} target="_blank" rel="noopener noreferrer">Open full preview</Button>
    </Stack>
    <Divider />
    <Box component="iframe" title={`${name} applicant preview`} src={url} sx={{ display: 'block', width: '100%', height: { xs: 340, sm: 440 }, border: 0 }} />
  </Paper>;
}

type Props = {
  catalog: LibraryCatalog;
  editor: TemplateEditorData;
  site: string;
  path: string[];
  renderProperty: (property: TemplateProperty) => ReactNode;
};

export default function TemplateEditorMap({ catalog, editor, site, path, renderProperty }: Props) {
  const { data } = catalog;
  const [areaId, node, child, leaf] = path;
  const pathKey = path.join('/');
  const previousPath = useRef(pathKey);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (previousPath.current !== pathKey) heading.current?.focus();
    previousPath.current = pathKey;
  }, [pathKey]);
  const area = areas.find(entry => entry.id === areaId);
  const needsEffectiveSite = areaId === 'identity' && Boolean(node) || areaId === 'products' || areaId === 'journey' && child === 'coverage';
  const effective = useMemo(() => site && needsEffectiveSite && data.sites.some(row => row.key === site)
    ? resolveCompiledEffectiveSite(data, site) : null, [data, site, needsEffectiveSite]);
  const pages = useMemo(() => areaId === 'journey' ? resolvePageCatalog(data, site || undefined).filter(row => row.definition.flow === 'application') : [], [data, site, areaId]);
  const go = (...next: string[]) => editorLocation(site, next);
  const publishedGlobal = (property: TemplateProperty) => editor.values[property.id]?.global;
  const breadcrumbs: { name: string; path: string[] }[] = [{ name: 'Site map', path: [] }];
  let title = 'Site map';
  let body: ReactNode = <Box sx={mapGrid}>
    {areas.map(({ id, name, description, icon: Icon }) => <Choice key={id} to={go(id)} name={name} detail={description} icon={<Icon />} featured />)}
  </Box>;

  if (area) {
    title = area.name;
    breadcrumbs.push({ name: title, path: [areaId] });
  }

  const products = useMemo(() => {
    if (!needsEffectiveSite) return [];
    const identities = new Set(data.sites.filter(row => !site || row.key === site).map(row => row.id));
    const assigned = new Set(data.siteProducts.filter(row => row.enabled && identities.has(row.siteId)).map(row => row.productKey));
    return data.products.filter(row => assigned.has(row.key)).sort((a, b) => a.definition.name.localeCompare(b.definition.name));
  }, [data, needsEffectiveSite, site]);
  const productName = (key: string) => {
    const name = effective?.configuration.products.find(row => row.productKey === key)?.presentation.find(row => row.key === 'name')?.value;
    return typeof name === 'string' ? name : data.products.find(row => row.key === key)?.definition.name ?? key;
  };

  if (areaId === 'journey') {
    const stage = progressSteps.find(step => step.id === node);
    body = <Stack gap={1.25}>
      {progressSteps.map(step => <Choice key={step.id} to={go(areaId, step.id)} name={step.label} />)}
    </Stack>;
    if (stage) {
      title = stage.label;
      breadcrumbs.push({ name: title, path: [areaId, node] });
      // Landing and confirmation frame the progress control, which is absent on those two pages.
      const stagePages = pages.filter(row => stage.pageIds.includes(row.definition.id)
        || stage === progressSteps[0] && row.definition.type === 'home'
        || stage === progressSteps.at(-1) && row.definition.type === 'receipt');
      body = <Box sx={groupGrid}>
        {stagePages.map(row => <Choice key={row.key} to={go(areaId, node, row.key)} name={row.definition.displayName ?? row.key} detail={row.enabled || !site ? undefined : 'Unavailable on this Site'} />)}
      </Box>;
      const page = stagePages.find(row => row.key === child);
      if (page) {
        title = page.definition.displayName ?? page.key;
        breadcrumbs.push({ name: title, path: [areaId, node, child] });
        const sections = data.pageSections.filter(row => row.pageKey === page.key).sort((a, b) => a.position - b.position);
        const sectionName = (row: typeof sections[number]) => row.definition.display?.label ?? row.definition.title ?? row.definition.description ?? humanize(row.definition.id);
        const section = sections.find(row => row.key === leaf);
        const pageSettings = templateProperties.filter(property => !property.productAmount && property.pages.includes(page.definition.id) && publishedGlobal(property));
        const property = pageSettings.find(entry => entry.id === leaf && propertyLocation(entry)[2] === page.key);
        const primary = getPrototypeLibrary()?.site.siteKey;
        const available = new Set(data.sitePages.filter(row => row.pageKey === page.key && row.requirement !== 'none').map(row => row.siteKey));
        const previewSites = editor.sites.filter(entry => available.has(entry.key));
        const previewSite = site || previewSites.find(entry => entry.key === primary)?.key || previewSites[0]?.key;
        if (section) {
          title = sectionName(section);
          breadcrumbs.push({ name: title, path: [areaId, node, child, leaf] });
        }
        if (property) {
          title = property.label;
          breadcrumbs.push({ name: title, path: [areaId, node, child, leaf] });
        }
        const fields = section ? data.pageSectionFields.filter(row => row.sectionKey === section.key).sort((a, b) => a.position - b.position) : [];
        const showProductLinks = page.key === 'coverage' && !property && (!section || section.definition.role === 'products');
        body = <Stack gap={3}>
          {previewSite && page.enabled ? <PagePreview page={page.definition} site={previewSite} siteName={editor.sites.find(entry => entry.key === previewSite)?.name}
            template={data.sites.find(entry => entry.key === previewSite)?.templateType} />
            : <Alert severity="info">{site ? 'This page is unavailable in the selected Site’s applicant journey.' : 'Choose a Site to preview this page.'}</Alert>}
          {!section && !property && sections.length > 0 && <Stack gap={1}>
            <Typography component="h3" fontWeight={700}>Page sections</Typography>
            <Box sx={groupGrid}>{sections.map(row => <Choice key={row.key} to={go(areaId, node, child, row.key)} name={sectionName(row)} />)}</Box>
          </Stack>}
          {section && fields.length > 0 && <Box>
            <Typography component="h3" fontWeight={700}>Fields in this section</Typography>
            <Box component="ul" sx={{ pl: 2.5, mb: 0 }}>{fields.map(row => <Typography component="li" key={row.id}>{fieldDisplayName(row.fieldKey, catalog)}</Typography>)}</Box>
          </Box>}
          {!section && !property && pageSettings.length > 0 && <Stack gap={1}>
            <Typography component="h3" fontWeight={700}>Page settings</Typography>
            <Box sx={groupGrid}>{pageSettings.map(entry => <Choice key={entry.id} to={go(...propertyLocation(entry))} name={entry.label} />)}</Box>
          </Stack>}
          {showProductLinks && products.length > 0 && <Stack gap={1}>
            <Typography component="h3" fontWeight={700}>Product settings used here</Typography>
            <Box sx={groupGrid}>{products.map(row => {
              const setting = templateProperties.find(item => item.productAmount?.product === row.key && editor.values[item.id]?.[site || 'global']);
              return <Choice key={row.key} to={setting ? go(...propertyLocation(setting)) : go('products', row.key, 'limits')}
                name={`${productName(row.key)} coverage limits`} detail={setting?.label} />;
            })}</Box>
          </Stack>}
          {property && renderProperty(property)}
        </Stack>;
      }
    }
  }

  if (areaId === 'products') {
    body = products.length ? <Box sx={groupGrid}>
      {products.map(row => <Choice key={row.key} to={go(areaId, row.key)} name={productName(row.key)} />)}
    </Box> : <Alert severity="info">There are no products assigned to this Site.</Alert>;
    const product = products.find(row => row.key === node);
    if (product) {
      title = productName(node);
      breadcrumbs.push({ name: title, path: [areaId, node] });
      body = <Box sx={groupGrid}>{productGroups.map(group => <Choice key={group.id} to={go(areaId, node, group.id)} name={group.name} />)}</Box>;
      const group = productGroups.find(entry => entry.id === child);
      if (group) {
        title = group.name;
        breadcrumbs.push({ name: group.name, path: [areaId, node, child] });
        const policy = effective?.configuration.products.find(row => row.productKey === node);
        if (child === 'limits') {
          const settings = templateProperties.flatMap(entry => {
            const value = editor.values[entry.id]?.[site || 'global'];
            return entry.productAmount?.product === node && value ? [{ entry, value }] : [];
          });
          const property = settings.find(({ entry }) => entry.id === leaf)?.entry;
          const limits = (policy?.amounts ?? []).flatMap(row => {
            const amount = row.amount;
            if (!amount || settings.some(({ entry }) => usesTemplateAmount({
              key: amount.pattern.key,
            }, entry))) return [];
            return [{ row, amount }];
          });
          const amountRange = (amount: { minimum: number | null; maximum: number | null }) =>
            amount.maximum === null ? null : amount.minimum === null || amount.minimum === amount.maximum ? dollars.format(amount.maximum) :
              `${dollars.format(amount.minimum)} to ${dollars.format(amount.maximum)}`;
          if (property) {
            title = property.label;
            breadcrumbs.push({ name: title, path: [areaId, node, child, leaf] });
            body = renderProperty(property);
          } else {
            body = <Stack gap={2}>
              {settings.map(({ entry, value }) => <Choice key={entry.id} to={go(...propertyLocation(entry))} name={entry.label}
                detail={formatEditorValue(entry, value.effective)} />)}
              {limits.length > 0 && <Facts rows={limits.map(({ row, amount }) => {
                const { pattern, options, bands } = amount;
                const name = humanize(row.value.applicantTypeKey ?? 'All applicants');
                const value = bands.length ? bands.map(band => amountRange(band.value)).filter(Boolean).join('\n')
                  : options.length ? options.map(option => option.value.label ?? option.value.value).join(', ')
                    : amountRange(pattern.value) ?? pattern.value.formula ?? 'See the eligibility and coverage rules for this amount.';
                const scope = globalTemplateAmountTarget(pattern.key) || !row.value.siteKey ? 'Inherited' : 'Site assignment';
                return { key: row.key, name: row.value.applicantClass ? `${name} · ${humanize(row.value.applicantClass)}` : name, value, scope };
              })} />}
              {!settings.length && !limits.length && <Alert severity="info">{site ? 'No coverage limit is recorded for this product.' : 'Choose a Site to see its coverage limits.'}</Alert>}
            </Stack>;
          }
        }
        if (child === 'eligibility') {
          const applicants = effective?.products.find(row => row.productKey === node)?.applicants ?? [];
          body = applicants.length ? <Facts rows={applicants.map(applicant => ({
            name: humanize(applicant.applicantKey),
            value: readableValue(applicant.constraints?.value ?? applicant.eligibility?.value ?? 'See the product’s eligibility rules.'),
          }))} /> : <Alert severity="info">{site ? 'No applicant eligibility is recorded for this product.' : 'Choose a Site to see who qualifies.'}</Alert>;
        }
        if (child === 'options') {
          const riders = policy?.riders?.filter(rider => rider.enabled) ?? [];
          const plans = policy?.plans ?? [];
          body = riders.length || plans.length ? <Facts rows={[
            ...plans.map(plan => ({ key: plan.key, name: plan.definition?.value.name ?? humanize(plan.key), value: 'Plan' })),
            ...riders.map(rider => ({ key: rider.key, name: rider.definition?.value.name ?? humanize(rider.key), value: 'Rider' })),
          ]} /> : <Alert severity="info">{site ? 'No plans or riders are recorded for this product.' : 'Choose a Site to see its coverage options.'}</Alert>;
        }
      }
    }
  }

  if (areaId === 'identity') {
    const group = identityGroups.find(entry => entry.id === node);
    body = <Box sx={groupGrid}>{identityGroups.map(entry => <Choice key={entry.id} to={go(areaId, entry.id)} name={entry.name} />)}</Box>;
    if (group) {
      title = group.name;
      breadcrumbs.push({ name: title, path: [areaId, node] });
      const identity = data.sites.find(row => row.key === site);
      const profiles = node === 'branding' ? data.brandingProfiles : data.supportProfiles;
      const supportRows = effective?.configuration.support ?? [];
      const support = Object.fromEntries(supportRows.map(row => [row.key, row.value])) as ClientSupport;
      const administratorPhone = support.phone ?? support.phoneDisplay;
      const distinctHelpPhone = support.helpPhone && (!administratorPhone || supportPhoneHref(support.helpPhone.phone) !== supportPhoneHref(administratorPhone));
      const profile = node === 'branding' ? effective?.configuration.branding : node === 'support'
        ? Object.keys(supportFields).flatMap(key => {
          if (key === 'helpPhone' && !distinctHelpPhone) return [];
          const displayKey = key === 'phone' && support.phoneDisplay ? 'phoneDisplay' : key;
          const row = supportRows.find(entry => entry.key === displayKey);
          return row ? [row] : [];
        }) : undefined;
      const records = profile?.filter(row => row.value != null && row.value !== '').map(row => {
        const owner = profiles.find(candidate => candidate.key === row.provenance.at(-1)?.key);
        const scope = owner?.scope === 'global' ? 'Inherited' : owner?.scope === 'site'
          ? row.provenance.length > 1 ? 'Overridden' : 'Site assignment' : 'Association assignment';
        let name = humanize(row.key);
        let value = readableValue(row.value);
        if (node === 'support') {
          const key = row.key as keyof ClientSupport;
          if (key === 'phone' || key === 'phoneDisplay') {
            name = distinctHelpPhone ? 'Administrator phone' : 'Phone';
            value = support.phoneDisplay || administratorPhone || '';
          } else {
            name = supportFields[key];
            if (key === 'address') value = supportAddressLines(support.address, support.contactName ?? '').join('\n');
            if (key === 'helpPhone') value = support.helpPhone?.phoneDisplay || support.helpPhone?.phone || '';
          }
        }
        return { name, value, scope };
      }) ?? [];
      if (identity && node === 'associations') {
        const associationIds = new Set([identity.hostingAssociationId, ...data.siteAssociationContexts.filter(row => row.siteId === identity.id).map(row => row.associationId)]);
        for (const association of data.associationEntities.filter(row => associationIds.has(row.id))) {
          records.push({ name: association.name, value: association.id === identity.hostingAssociationId ? 'Hosting association' : 'Participating association', scope: 'Site assignment' });
        }
      }
      body = records.length ? <Facts rows={records} /> : <Alert severity="info">{site ? 'No information is recorded for this Site.' : 'Choose a Site to see this information.'}</Alert>;
    }
  }

  return <Stack spacing={2.5}>
    {breadcrumbs.length > 1 && <Breadcrumbs aria-label="Site map path">
      {breadcrumbs.map((crumb, index) => index === breadcrumbs.length - 1
        ? <Typography key={crumb.path.join('/')} aria-current="page" color="text.primary">{crumb.name}</Typography>
        : <Link key={crumb.path.join('/')} component={RouterLink} to={go(...crumb.path)} underline="hover">{crumb.name}</Link>)}
    </Breadcrumbs>}
    <Typography ref={heading} tabIndex={-1} component="h2" variant="h5" fontWeight={800} sx={{ '&:focus': { outline: 'none' } }}>{title}</Typography>
    {body}
  </Stack>;
}
