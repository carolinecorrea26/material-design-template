import { useContext, useMemo, useState } from 'react';
import { Box, Link, Stack, Tab, Table, TableBody, TableCell, TableHead, TableRow, Tabs, Typography } from '@mui/material';
import { useSearchParams } from 'react-router-dom';
import type { SiteId } from '../../data';
import type { PrototypeLibrary } from '../../domain/prototypeLibrary';
import { LibraryProjectContext, matchesLibraryProject } from '../../domain/libraryProjectState';
import type { DatabaseSchema } from '../../persistence/types';
import { getMockEmailSamples } from '../../utils/mockEmail';
import LibraryLink from '../../pages/admin/library/shared/LibraryLink';
import AppModal from '../layout/AppModal';
import EmailPreview from './EmailPreview';
import { emailSiteAssignments, emailTemplateRows, type EmailRecipient, type EmailTemplateRow } from './emailTemplateRows';
import { LibraryProjectCells, LibraryProjectHeaders } from './LibraryProjectCells';
import ResponsiveTableContainer from './ResponsiveTableContainer';
import ResizableHeaderCell from './ResizableHeaderCell';
import useResizableColumns from './useResizableColumns';

const columns = { flow: ['Flow', 120], recipient: ['Recipient', 160], email: ['Email and subject', 340], trigger: ['Trigger', 370], assignment: ['Site assignment', 190] } as const;

export default function EmailTemplatesTable({ siteId, library, assignments }: {
  siteId: SiteId;
  library?: PrototypeLibrary;
  assignments?: DatabaseSchema['siteEmailTemplates'];
}) {
  const [openRow, setOpenRow] = useState<EmailTemplateRow>();
  const [recipient, setRecipient] = useState<EmailRecipient>('Applicant');
  const [modalView, setModalView] = useState<'mockup' | 'html'>('mockup');
  const [search] = useSearchParams();
  const project = useContext(LibraryProjectContext);
  const template = project?.template !== 'all' ? project?.template : undefined;
  const global = siteId === 'all';
  const assignmentByTemplate = useMemo(() => emailSiteAssignments(assignments ?? [], siteId), [assignments, siteId]);
  const { widths, resize } = useResizableColumns(Object.fromEntries(Object.entries(columns).map(([key, [, width]]) => [key, width])));
  const query = search.get('q')?.trim().toLowerCase() ?? '';
  const emailPath = search.get('emailPath');
  const exact = emailTemplateRows.find(row => row.id === query || row.type === query);
  const groups = new Map<string, EmailTemplateRow[]>();
  for (const row of emailTemplateRows) {
    if (!matchesLibraryProject(row, project && { ...project, state: 'All' })) continue;
    if (emailPath && row.trigger.view !== emailPath) continue;
    if (exact ? row !== exact : query && ![row.title, row.type, row.flows.join(' and '), row.globalSubject, ...row.recipients].join(' ').toLowerCase().includes(query)) continue;
    const group = groups.get(row.trigger.rule) ?? [];
    group.push(row);
    groups.set(row.trigger.rule, group);
  }

  const previews = useMemo(() => global ? [] : getMockEmailSamples(siteId, { library, template }), [global, siteId, library, template]);
  const openPreview = useMemo(() => {
    if (openRow?.recipients.length && openRow.recipients.length > 1 && recipient === 'Advisor') {
      return getMockEmailSamples(siteId, { library, template, resumeRecipient: recipient }).find(message => message.type === openRow.type);
    }
    return previews.find(message => message.type === openRow?.type);
  }, [openRow, previews, recipient, siteId, library, template]);

  function open(row: EmailTemplateRow) {
    setOpenRow(row);
    setRecipient(row.recipients.length > 1 && search.get('recipient') === 'Advisor' ? 'Advisor' : row.recipient);
    setModalView('mockup');
  }

  const columnKeys = (Object.keys(columns) as Array<keyof typeof columns>).filter(key => key !== 'assignment' || assignments && !global);
  return <Stack spacing={2}>
    <Typography variant="body2" color="text.secondary">
      The triggers describe production delivery. {global ? 'Select a Site to preview its effective wording and links.' : 'Previews use fictional recipients and application details. The local Resume workflow simulates eligible link requests.'}
    </Typography>
    {project && <Stack direction="row" gap={2} useFlexGap flexWrap="wrap">
      {(query || emailPath) && <LibraryLink domain="emails">Browse all templates</LibraryLink>}
      <LibraryLink domain="configurations" filters={{ view: 'contacts' }}>Email contact settings</LibraryLink>
    </Stack>}
    <ResponsiveTableContainer variant="library" scrollLabel="Email templates table scroll area" libraryTable="emailTemplates">
      <Table size="small" aria-label="Email templates" sx={{ tableLayout: 'fixed', width: 'max-content', '& td': { verticalAlign: 'top', whiteSpace: 'normal', overflowWrap: 'anywhere' } }}>
        <colgroup>
          {columnKeys.map(key => <col key={key} style={{ width: widths[key] }} />)}
          {project && <><col style={{ width: 124 }} /><col style={{ width: 180 }} /></>}
        </colgroup>
        <TableHead><TableRow>
          {columnKeys.map(key => <ResizableHeaderCell key={key} width={widths[key]} onResize={value => resize(key, value)}>{columns[key][0]}</ResizableHeaderCell>)}
          {project && <LibraryProjectHeaders />}
        </TableRow></TableHead>
        <TableBody>{[...groups.values()].map(group => group.map((row, index) => {
          const assignment = assignmentByTemplate.get(row.type);
          const subject = previews.find(message => message.type === row.type)?.subject ?? row.globalSubject;
          return <TableRow key={row.id}>
            <TableCell>{row.flows.join(' and ')}</TableCell>
            <TableCell>{row.recipients.join(' or ')}</TableCell>
            <TableCell><Stack spacing={0.5}>
              {global ? <Typography variant="body2" fontWeight={600}>{row.title}</Typography> :
                <Link component="button" type="button" onClick={() => open(row)} sx={{ textAlign: 'left' }}>{row.title}</Link>}
              <Typography variant="body2">{subject}</Typography>
              {subject !== row.globalSubject && <details><summary>Global subject</summary>{row.globalSubject}</details>}
              {row.localDelivery === 'simulated-recovery-link' && <Typography variant="caption">Local Resume link simulation</Typography>}
              {row.notes !== '—' && <Typography variant="caption">{row.notes}</Typography>}
            </Stack></TableCell>
            {index === 0 && <TableCell rowSpan={group.length}><Stack spacing={0.5}>
              <LibraryLink domain="rules" filters={{ q: row.trigger.rule }}>{row.trigger.name}</LibraryLink>
              <details><summary>Trigger details</summary><Typography variant="body2">{row.whenSent}</Typography></details>
              <LibraryLink domain="rules" filters={{ view: row.trigger.view }}>Ordered path</LibraryLink>
            </Stack></TableCell>}
            {columnKeys.includes('assignment') && <TableCell>{assignment ? assignment.enabled ? 'Enabled in Site records' : 'Disabled in Site records' : 'No Site assignment recorded'}</TableCell>}
            {project && <LibraryProjectCells row={row} />}
          </TableRow>;
        }))}
        {!groups.size && <TableRow><TableCell colSpan={columnKeys.length + (project ? 2 : 0)}>No matching email templates.</TableCell></TableRow>}
        </TableBody>
      </Table>
    </ResponsiveTableContainer>

    <AppModal open={Boolean(openRow && openPreview)} onClose={() => setOpenRow(undefined)} title={openRow?.title ?? ''} maxWidth={860}>
      {openRow && openPreview && <Stack spacing={2}>
        {openRow.recipients.length > 1 && <Tabs aria-label="Preview recipient" value={recipient} onChange={(_, next: EmailRecipient) => setRecipient(next)}>
          {openRow.recipients.map(value => <Tab key={value} value={value} label={value} />)}
        </Tabs>}
        <Tabs aria-label="Email preview format" value={modalView} onChange={(_, value: 'mockup' | 'html') => setModalView(value)}>
          <Tab value="mockup" label="Mockup" /><Tab value="html" label="HTML" />
        </Tabs>
        {modalView === 'mockup' ? <EmailPreview message={openPreview} /> : <Box component="pre" sx={{ m: 0, p: 2, bgcolor: 'action.hover', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{openPreview.html}</Box>}
      </Stack>}
    </AppModal>
  </Stack>;
}
