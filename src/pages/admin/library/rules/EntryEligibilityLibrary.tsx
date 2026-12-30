import { Box, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material';
import { useMemo } from 'react';
import { effectiveMembershipQuestion } from '../fields/membershipInspection';
import { tpaVerificationFlow } from '../../../../content/docs/flows/tpaVerificationFlow';
import { resolveCompiledPrototypeLibrary } from '../../../../domain/prototypeLibrary';
import { compileLibraryCatalog } from '../../../../services/libraryCatalogService';
import { configurationRows } from '../configurations/configurationRows';
import StoryExampleLinks from '../shared/StoryExampleLinks';
import { entryEligibilityExamples } from '../shared/entryEligibilityExamples';
import { eligibilityConfigurationPaths, membershipConfigurationPaths } from '../shared/entryEligibilityRequirements';
import { humanize } from '../shared/libraryRecordColumns';
import { useLibraryCatalog } from '../shared/LibraryCatalogContext';
import LibraryLink from '../shared/LibraryLink';
import OrderedRequirementCards from '../shared/OrderedRequirementCards';
import { effectiveFlow } from '../flows/effectiveFlow';

const paths = [
  'membership-entry-and-submit', 'eligibility-participation-and-submit',
  'membership-attestation-inline-stop', 'membership-follow-up-fields',
  'membership-core-configuration-constraints', 'membership-submit-disqualification',
  'eligibility-configuration-boundary', 'state-province-from-postal-code', 'dependents-from-site-people',
  'applicant-disqualifying-answer', 'eligibility-dependent-collection', 'tpa-member-lookup',
];
const settingPaths = [...membershipConfigurationPaths, ...eligibilityConfigurationPaths];

export default function EntryEligibilityLibrary({ siteKey }: { siteKey: string }) {
  const catalog = useLibraryCatalog();
  const { data } = useMemo(() => compileLibraryCatalog(catalog, siteKey), [catalog, siteKey]);
  const site = useMemo(() => siteKey === 'all' ? undefined : resolveCompiledPrototypeLibrary(data, siteKey, catalog.revision), [catalog.revision, data, siteKey]);
  const settings = useMemo(() => {
    const rows = configurationRows(catalog, siteKey);
    return settingPaths.flatMap(path => rows.filter(row => row.path === path));
  }, [catalog, siteKey]);
  const settingsByPath = new Map(settings.map(row => [row.path, row]));
  const membership = site?.site.configuration.pages.find(page => page.key === 'membership');
  const globalMembershipField = data.fields.find(field => field.key === 'membership')?.definition;
  const baseMembership = membership?.fields.find(field => field.key === 'membership')?.definition ?? globalMembershipField;
  const context = site?.associationContext;
  const selection = context?.selection;
  const membershipField = baseMembership && site
    ? effectiveMembershipQuestion(baseMembership, site.site, site.associationContext) : baseMembership;
  const membershipOverride = membershipField?.label !== globalMembershipField?.label
    || membershipField?.configuration !== globalMembershipField?.configuration
    || JSON.stringify(membershipField?.options) !== JSON.stringify(globalMembershipField?.options);
  const followUpSection = data.pageSections.find(section => section.pageKey === 'membership' && section.definition.id === 'membershipInformation');
  const followUpKeys = new Set(data.pageSectionFields.filter(field => field.sectionKey === followUpSection?.key).map(field => field.fieldKey));
  const followUp = membership?.fields.filter(field => field.included && followUpKeys.has(field.key));
  const childNotice = site?.content.pages?.eligibility?.sectionNotes?.childSection;
  const tpaMode = site?.client.tpaIntegration?.mode ?? 'none';
  const { nodes, edges } = effectiveFlow(tpaVerificationFlow, {
    selectedSite: !!site,
    pages: site?.pages ?? [],
    routedQuote: false,
    settings: [
      { key: 'tpaIntegration.mode', value: tpaMode },
      { key: 'tpaIntegration.requireAddressBeforeVerification', value: site?.client.tpaIntegration?.requireAddressBeforeVerification },
    ],
  });
  const branchTargets = new Map(nodes.map((node, index) => [node.id, `${index + 1}. ${node.label}`]));
  return <Stack component="section" spacing={2} aria-labelledby="entry-eligibility-paths">
    <Typography component="h2" id="entry-eligibility-paths" variant="h6">Membership and Eligibility paths</Typography>
    <Stack direction="row" useFlexGap gap={2} flexWrap="wrap" sx={{ typography: 'body2' }}>
      <LibraryLink domain="rules" filters={{ view: 'form-transitions' }}>Form transitions and saving</LibraryLink>
      <LibraryLink domain="validation" filters={{ pages: 'membership', view: 'pages' }}>Membership validations</LibraryLink>
      <LibraryLink domain="validation" filters={{ pages: 'eligibility', view: 'pages' }}>Eligibility validations</LibraryLink>
      <LibraryLink domain="coverage" filters={{ projectState: 'All' }}>Product eligibility by Site</LibraryLink>
    </Stack>
    <Box component="details" open>
      <Box component="summary" sx={{ cursor: 'pointer', color: 'primary.main', fontWeight: 600 }}>
        {site ? 'Effective Site Membership and Eligibility settings' : 'Global Membership and Eligibility settings'}
      </Box>
      <Table aria-label="Membership and Eligibility settings" size="small">
        <TableHead><TableRow><TableCell>Setting</TableCell><TableCell>{site ? 'Effective value' : 'Global value'}</TableCell><TableCell>Source</TableCell></TableRow></TableHead>
        <TableBody>
          {membershipField && <TableRow>
            <TableCell><LibraryLink domain="fields" filters={{ q: 'membership', pages: 'membership', projectState: 'All' }}>Membership question</LibraryLink></TableCell>
            <TableCell>
              {selection?.mode === 'url-parameter' ? 'Membership attestation for the Association named in the application link' : membershipField.label}
              {membershipField.options?.map(option => <Typography key={option.value} variant="body2">{option.label}{option.outcome && ` · ${humanize(option.outcome)}`}</Typography>)}
            </TableCell>
            <TableCell>{selection?.mode === 'select' || selection?.mode === 'url-parameter' ? 'Site Association policy' :
              membershipOverride ? 'Site field configuration' : 'Global field definition'}</TableCell>
          </TableRow>}
          {selection && <TableRow>
            <TableCell><LibraryLink domain="overview" filters={{ projectState: 'All' }}>Association selection</LibraryLink></TableCell>
            <TableCell>{selection.mode === 'fixed'
              ? context.associations.find(association => association.id === selection.fixedAssociationId)?.name ?? 'Fixed Association'
              : selection.mode === 'select' ? 'Applicant selects from the Membership options above'
                : `Required in the application link · ${context.associations.map(association => association.name).join(', ')}`}</TableCell>
            <TableCell>Site association policy</TableCell>
          </TableRow>}
          {followUp && <TableRow>
            <TableCell><LibraryLink domain="pages" filters={{ q: 'membership', projectState: 'All' }}>Assigned Membership follow-up fields</LibraryLink></TableCell>
            <TableCell>{followUp.map(field => field.definition.label).join(', ') || 'None'}</TableCell>
            <TableCell>Effective page fields</TableCell>
          </TableRow>}
          {settings.map(row => <TableRow key={row.key}>
            <TableCell><LibraryLink domain="configurations" filters={{ view: 'applicants', q: row.path!, projectState: 'All' }}>{row.name}</LibraryLink></TableCell>
            <TableCell sx={{ whiteSpace: 'pre-line' }}>{(row.effectiveValue ?? row.values) === '—' ? 'None assigned' : row.effectiveValue ?? row.values}</TableCell>
            <TableCell>{row.valueSource ?? (site ? row.source : 'Global definition')}</TableCell>
          </TableRow>)}
          {childNotice && <TableRow>
            <TableCell><LibraryLink domain="content" filters={{ usedInPage: 'eligibility', projectState: 'All' }}>Child section notice</LibraryLink></TableCell>
            <TableCell>{childNotice}</TableCell>
            <TableCell>Effective page content</TableCell>
          </TableRow>}
        </TableBody>
      </Table>
    </Box>
    <OrderedRequirementCards ids={paths} details={id => <>
      {id === paths[0] && <Stack direction="row" useFlexGap gap={2} flexWrap="wrap" sx={{ typography: 'body2' }} aria-label="Initial save follow-up">
        <LibraryLink domain="rules" filters={{ q: 'membership-initial-autosave-email' }}>Initial autosave email</LibraryLink>
        <LibraryLink domain="rules" filters={{ q: 'abandoned-lead-nightly-batch' }}>Nightly incomplete-application batch</LibraryLink>
        <LibraryLink domain="validation" filters={{ view: 'fields', pages: 'membership' }}>Membership field checks</LibraryLink>
      </Stack>}
      {id === paths[1] && <LibraryLink domain="validation" filters={{ view: 'fields', pages: 'eligibility' }}>Eligibility and verification field checks</LibraryLink>}
      {id === 'tpa-member-lookup' && <Typography variant="body2">{!site
        ? 'The effective TPA mode determines which branch runs after Eligibility saves.'
        : tpaMode === 'coverage-verification' ? 'A matching member with active coverage enters verification after the save.'
          : tpaMode === 'membership-auto-approval' ? 'The lookup decides automatic approval for new members and manual review for existing members.'
            : 'Eligibility continues to Coverage after saving. This Site has no TPA lookup.'}</Typography>}
      <StoryExampleLinks stories={entryEligibilityExamples[id]} />
    </>} />
    <Box component="section" aria-labelledby="entry-tpa-flow">
      <Typography component="h3" id="entry-tpa-flow" variant="subtitle1" fontWeight={700}>{tpaVerificationFlow.title}</Typography>
      <LibraryLink domain="flows" filters={{ flow: 'tpaVerification', view: 'steps', projectState: 'All' }}>Open the full verification flow</LibraryLink>
      <Stack component="ol" spacing={1} sx={{ pl: 3 }}>
        {nodes.map(node => <Box component="li" key={node.id}>
          <Typography variant="subtitle2">{node.label}</Typography>
          <Typography variant="body2">{node.description}</Typography>
          {node.configurationPaths?.map(path => {
            const setting = settingsByPath.get(path);
            return <Typography key={path} variant="body2">
              <LibraryLink domain="configurations" filters={{ view: 'applicants', q: path, projectState: 'All' }}>
                {setting?.name ?? humanize(path.split('.').at(-1)!)}
              </LibraryLink>
            </Typography>;
          })}
          {edges.filter(edge => edge.source === node.id).map(edge => <Typography key={edge.id} variant="body2" color="text.secondary">
            {edge.condition ? `${edge.condition} → ` : 'Next → '}{branchTargets.get(edge.target)}
          </Typography>)}
          <StoryExampleLinks stories={entryEligibilityExamples[node.id]} />
        </Box>)}
      </Stack>
    </Box>
  </Stack>;
}
