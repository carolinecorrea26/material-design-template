import { Box, Button, Link, Stack, TextField, Typography } from '@mui/material';
import { useState, type FormEvent } from 'react';
import { Link as RouterLink, useInRouterContext } from 'react-router-dom';
import { getConfiguredPages } from '../../config/pages';
import { useComponentContent } from '../content/ComponentContentContext';
import { useInterfaceText } from '../content/useInterfaceText';

export default function AssistantSiteHelp({ onResume }: { onResume: () => void }) {
  const text = useInterfaceText();
  const inRouter = useInRouterContext();
  const resumePath = getConfiguredPages().find(page => page.id === 'resume')?.path;
  const { technicalEmailAddress } = useComponentContent().shared.support;
  const [issue, setIssue] = useState('');
  const [preview, setPreview] = useState('');

  function previewMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPreview(issue.trim());
  }

  return (
    <Stack spacing={1.5}>
      <Stack spacing={1} sx={{ p: 1.5, bgcolor: 'action.hover', borderRadius: 2 }}>
        {resumePath && (
          <Typography variant="body2">
            {inRouter
              ? <Link component={RouterLink} to={resumePath} onClick={onResume}>{text('assistant-site-help-resume-action')}</Link>
              : <Link href={resumePath}>{text('assistant-site-help-resume-action')}</Link>}
            {'. '}{text('assistant-site-help-resume-description')}
          </Typography>
        )}
        <Typography variant="body2">{text('assistant-site-help-email-description')}</Typography>
        {technicalEmailAddress && <Typography variant="body2" sx={{ overflowWrap: 'anywhere' }}>
          {text('assistant-site-help-message-description', { email: technicalEmailAddress })}
        </Typography>}
      </Stack>
      {technicalEmailAddress && (
        <Stack component="form" spacing={1} onSubmit={previewMessage}>
          <TextField label={text('assistant-site-help-issue-label')} value={issue} onChange={event => {
            setIssue(event.target.value);
            setPreview('');
          }} multiline minRows={3} required slotProps={{ htmlInput: { maxLength: 2000 } }} />
          <Button type="submit" variant="outlined" disabled={!issue.trim()} sx={{ alignSelf: 'flex-start' }}>
            {text('assistant-site-help-preview-action')}
          </Button>
          {preview && <Box role="status" sx={{ p: 1, bgcolor: 'action.hover', borderRadius: 1, overflowWrap: 'anywhere' }}>
            <Typography variant="body2">{text('assistant-site-help-preview-status', { email: technicalEmailAddress })}</Typography>
            <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', mt: 0.5 }}>{preview}</Typography>
          </Box>}
        </Stack>
      )}
    </Stack>
  );
}
