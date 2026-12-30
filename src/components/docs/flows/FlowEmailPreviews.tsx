import { useState } from 'react';
import { Accordion, AccordionDetails, AccordionSummary, Stack, Typography } from '@mui/material';
import ExpandMoreIcon from '@mui/icons-material/ExpandMore';
import EmailPreview from '../EmailPreview';
import type { EmailTemplateRow } from '../emailTemplateRows';
import { getMockEmailSamples } from '../../../utils/mockEmail';
import LibraryLink from '../../../pages/admin/library/shared/LibraryLink';
import type { PrototypeLibrary } from '../../../domain/prototypeLibrary';
import type { FormTemplate } from '../../../config/template/resolveTemplate';

export type FlowEmail = EmailTemplateRow & { key: string; label: string };
function FlowEmailItem({ email, siteId, initiallyExpanded, library, template }: { email: FlowEmail; siteId: string; initiallyExpanded: boolean; library?: PrototypeLibrary; template?: FormTemplate }) {
  const [expanded, setExpanded] = useState(initiallyExpanded);
  const message = expanded ? getMockEmailSamples(siteId, { resumeRecipient: email.recipient, library, template }).find(message => message.type === email.type) : undefined;
  return <Accordion expanded={expanded} onChange={(_, open) => setExpanded(open)} disableGutters>
    <AccordionSummary expandIcon={<ExpandMoreIcon />}><Typography variant="body2"><strong>{email.recipient}</strong> · {email.label}</Typography></AccordionSummary>
    <AccordionDetails><Stack spacing={1.5}>
      <Typography variant="body2">{email.trigger.name}</Typography>
      <LibraryLink domain="emails" filters={{ q: email.key, ...(email.recipients.length > 1 && { recipient: email.recipient }) }}>Email definition</LibraryLink>
      {message && <EmailPreview message={message} />}
    </Stack></AccordionDetails>
  </Accordion>;
}

export default function FlowEmailPreviews({ emails, siteId, initiallyExpanded = false, library, template }: { emails: FlowEmail[]; siteId: string; initiallyExpanded?: boolean; library?: PrototypeLibrary; template?: FormTemplate }) {
  return <Stack spacing={1} aria-label="Email previews">{emails.map(email => <FlowEmailItem key={`${siteId}:${email.key}:${email.recipient}`} email={email} siteId={siteId} initiallyExpanded={initiallyExpanded} library={library} template={template} />)}</Stack>;
}
