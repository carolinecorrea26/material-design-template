import InformationAlert from '../feedback/InformationAlert';
import AppSnackbar from '../feedback/AppSnackbar';
import { Button, Stack, Typography } from '@mui/material';
import FileDownloadRoundedIcon from '@mui/icons-material/FileDownloadRounded';
import { useState } from 'react';
import type { ReceiptContent } from '../../content/types';
import { requirementText } from '../../domain/requirementContent';

type ReceiptConfirmationProps = {
  title: string;
  description?: string;
  content: ReceiptContent;
  confirmationNumber: string;
  hasActivePaymentInformation: boolean;
  documentsNote?: string;
  underwritingNote?: ReceiptContent["underwritingNote"];
};

/** Submission receipt header, security notice and available document downloads. */
export default function ReceiptConfirmation({ title, description, content, confirmationNumber, hasActivePaymentInformation, documentsNote, underwritingNote }: ReceiptConfirmationProps) {
  const [documentFeedbackOpen, setDocumentFeedbackOpen] = useState(false);
  const showDocumentFeedback = () => setDocumentFeedbackOpen(true);
  return <Stack spacing={2.5}>
    <AppSnackbar open={documentFeedbackOpen} autoHideDuration={4000} onClose={() => setDocumentFeedbackOpen(false)} severity="info" message={requirementText('application.ui.document-downloads-unavailable')} />
    <Stack spacing={1}>
      <Typography variant="h3" component="h1">{title}</Typography>
      {description && <Typography variant="body2" color="text.secondary">{description}</Typography>}
      <Typography variant="body2" color="text.secondary">{content.confirmationNumberLabel} <Typography component="span" variant="inherit" fontWeight={700} color="text.primary">{confirmationNumber || "—"}</Typography></Typography>
    </Stack>
    <InformationAlert title={content.whatHappensNext.title} description={hasActivePaymentInformation ? content.paymentNotice : undefined}>
      <Stack spacing={2}>
        {underwritingNote && <Stack spacing={0.5}>
          {underwritingNote.title && <Typography variant="subtitle2" fontWeight={700}>{underwritingNote.title}</Typography>}
          <Typography variant="body2">{underwritingNote.text}</Typography>
        </Stack>}
        <Typography variant="body2" fontWeight={700}>{documentsNote ?? content.documentsNote}</Typography>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} useFlexGap>
          <Button variant="contained" startIcon={<FileDownloadRoundedIcon />} onClick={showDocumentFeedback}>{content.documentDownloadLabels.application}</Button>
          {hasActivePaymentInformation && <Button variant="outlined" startIcon={<FileDownloadRoundedIcon />} onClick={showDocumentFeedback}>{content.documentDownloadLabels.payment}</Button>}
        </Stack>
      </Stack>
    </InformationAlert>
  </Stack>;
}
