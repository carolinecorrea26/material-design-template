import { useMemo } from 'react';
import { Alert } from '@mui/material';
import EmailPreview from '../../../components/docs/EmailPreview';
import { getMockEmailSamples, type MockEmailType } from '../../../utils/mockEmail';
import type { PrototypeLibrary } from '../../../domain/prototypeLibrary';

/** The existing email renderer owns wording, recipients and applicant details. */
export default function TutorialEmailPreview({ library, type, onContinue }: { library: PrototypeLibrary; type: MockEmailType; onContinue?: () => void }) {
  const message = useMemo(() => getMockEmailSamples(library.site.siteKey, { library }).find(item => item.type === type), [library, type]);
  if (!message) return <Alert severity="info">No example is available for this message.</Alert>;
  return <EmailPreview message={message} onContinue={onContinue} />;
}
