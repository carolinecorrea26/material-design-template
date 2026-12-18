import { createRoot } from 'react-dom/client';
import { ThemeProvider } from '@mui/material/styles';
import LoadingSpinner from './components/feedback/LoadingSpinner';
import { homeStartupMessages, startupMessages } from './app/homeStartupMessages';
import { createAppTheme } from './app/theme';

const root = createRoot(document.getElementById('root')!);
const standalone = Boolean(import.meta.env.VITE_STANDALONE_HTML);
const initialMessages = startupMessages(new URL(window.location.href), import.meta.env.BASE_URL, standalone);
function showStartup(messages?: readonly string[]) {
  root.render(<ThemeProvider theme={createAppTheme()}><LoadingSpinner fullPage variant="logo" messages={messages} /></ThemeProvider>);
}
if (!standalone || initialMessages) showStartup(initialMessages);

function showStartupError(error: unknown, message = 'The shared catalog is unavailable. Restore the catalog and reload to continue.') {
  console.error('Portal startup failed', error);
  root.render(message);
}

void import('./app/startPortal').then(
  ({ startPortal, startupFailureMessage }) => startPortal(root, initialMessages ? ({ client, content }) => {
    showStartup(homeStartupMessages(client.branding.acronym || client.branding.name, content.home.startupMessages));
  } : undefined).catch(error => showStartupError(error, startupFailureMessage(error))),
  showStartupError,
);
