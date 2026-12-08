import { Box, Link, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material';
import { ContactDetails } from '../../../components/layout/AssociationContactDetails';
import ResponsiveTableContainer from '../../../components/docs/ResponsiveTableContainer';
import { getSitePrototypeUrl } from '../../../config/sitePrototype';
import { applicantSupportPhone } from '../../../domain/configuration';
import { resolveCompiledEffectiveSite } from '../../../domain/effectiveSite';
import { resolvePageCatalog } from '../../../domain/pageCatalog';
import { projectSiteConfiguration, resolveSiteAdministrator } from '../../../domain/siteRequirements';
import { useLibraryCatalog } from './LibraryCatalogContext';

export default function SiteInformationLibrary({ siteKey }: { siteKey: string }) {
  const { data } = useLibraryCatalog();
  const sites = data.sites.filter(site => (siteKey === 'all' || site.key === siteKey) && !site.deletedAt && site.status === 'active');
  return <ResponsiveTableContainer>
    <Table size="small" aria-label="Site information" sx={{ minWidth: 680, '& td, & th': { verticalAlign: 'top', overflowWrap: 'anywhere' } }}>
      <TableHead><TableRow><TableCell>Site</TableCell><TableCell>Logo</TableCell><TableCell>TPA</TableCell><TableCell>Association</TableCell></TableRow></TableHead>
      <TableBody>{sites.map(site => {
        const effective = resolveCompiledEffectiveSite(data, site.key);
        const { client: { branding, support }, clientIdentity } = projectSiteConfiguration(data, effective);
        const { tpa } = resolveSiteAdministrator(data, clientIdentity.organizationId);
        const administratorContact = tpa.support && support.phone
          ? { ...tpa.support, phone: support.phone, phoneDisplay: support.phoneDisplay }
          : tpa.support ?? support;
        const sharedContact = !tpa.support && !support.helpPhone;
        const home = resolvePageCatalog(data, site.key).find(page => page.enabled && page.definition.type === 'home');
        const prototypeUrl = home && getSitePrototypeUrl(site.key, home.definition.path, { template: site.templateType });
        const logo = branding.logo && <Box component="img" src={branding.logo} alt={branding.logoAlt || `${site.name} logo`} sx={{ display: 'block', width: 160, maxWidth: '100%', maxHeight: 64, objectFit: 'contain', objectPosition: 'left center' }} />;
        return <TableRow key={site.key}>
          <TableCell component="th" scope="row" sx={{ fontWeight: 700 }}>{prototypeUrl
            ? <Link href={prototypeUrl} target="_blank" rel="noopener noreferrer" aria-label={`${site.name} prototype`}>{site.name}</Link> : site.name}</TableCell>
          <TableCell>{logo}</TableCell>
          <TableCell><ContactDetails name={tpa.name} support={administratorContact} /></TableCell>
          <TableCell>{sharedContact ? <Stack spacing={0.5}>
            <Typography variant="body2" fontWeight={600}>{clientIdentity.name}</Typography>
            <Typography variant="body2" color="text.secondary">Same contact as TPA</Typography>
          </Stack> : <ContactDetails name={clientIdentity.name} support={{ ...support, ...applicantSupportPhone(support) }} />}</TableCell>
        </TableRow>;
      })}{!sites.length && <TableRow><TableCell colSpan={4}>No Sites in this view.</TableCell></TableRow>}</TableBody>
    </Table>
  </ResponsiveTableContainer>;
}
