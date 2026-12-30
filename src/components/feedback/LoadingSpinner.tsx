import { useEffect, useRef, useState } from 'react';
import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { keyframes } from '@mui/material/styles';
import insurer from '../../../requirements/global/content/wording/insurer.json';
import interfaceCopy from '../../../requirements/global/content/wording/application-ui.json';

const minimumMessageDurationMs = 2200;
const readingTimePerCharacterMs = 75;
const hover = keyframes`
  0%, 100% { transform: translateY(0); }
  50% { transform: translateY(-4px); }
`;

export default function LoadingSpinner({ messages, fullPage = false, variant = 'spinner', ariaLabel }: {
  messages?: string | readonly string[];
  fullPage?: boolean;
  variant?: 'logo' | 'spinner';
  ariaLabel?: string;
}) {
  const [index, setIndex] = useState(0);
  const reading = useRef<{ index: number; message: string; startedAt: number }>(undefined);
  const count = typeof messages === 'string' ? 1 : messages?.length ?? 0;
  const message = typeof messages === 'string' ? messages : messages?.[Math.min(index, count - 1)] ?? '';
  const logo = insurer['insurer.logo'];
  useEffect(() => {
    const now = performance.now();
    if (reading.current?.index !== index || reading.current.message !== message) {
      reading.current = { index, message, startedAt: now };
    }
    if (index >= count - 1) return;
    const duration = Math.max(minimumMessageDurationMs, Array.from(message).length * readingTimePerCharacterMs);
    const remaining = Math.max(0, duration - (now - reading.current.startedAt));
    const timer = window.setTimeout(() => setIndex(current => current + 1), remaining);
    return () => window.clearTimeout(timer);
  }, [index, count, message]);

  return (
    <Stack
      role="status"
      aria-label={ariaLabel ?? (message ? undefined : interfaceCopy['interface.loading-page'])}
      spacing={2}
      alignItems="center"
      justifyContent="center"
      sx={{ minHeight: fullPage ? '100vh' : undefined, boxSizing: 'border-box', px: 2, py: 6, textAlign: 'center' }}
    >
      {variant === 'logo' ? (
        <Box
          component="img"
          src={logo.src}
          alt={message ? logo.alt : ''}
          sx={{
            display: 'block',
            animation: `${hover} 3s ease-in-out infinite`,
            '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
          }}
        />
      ) : <CircularProgress color="primary" size={fullPage ? 56 : 32} aria-hidden="true" />}
      {message && <Typography variant={fullPage ? 'body1' : 'body2'} color="text.secondary">
        {message}
      </Typography>}
    </Stack>
  );
}
