import { createRoot } from 'react-dom/client';
import { ThemeProvider } from '@mui/material/styles';
import LoadingSpinner from './components/feedback/LoadingSpinner';
import { startupMessages } from './app/homeStartupMessages';
import { createAppTheme } from './app/theme';
import { isAdminCenterRoute } from './config/portalRoutes';
import { PublishedCatalogMismatchError, readSharedCatalog } from './persistence/sharedCatalog';

const root = createRoot(document.getElementById('root')!);
const standalone = Boolean(import.meta.env.VITE_STANDALONE_HTML);
if (!standalone && !isAdminCenterRoute()) {
  const messages = startupMessages(new URL(window.location.href), import.meta.env.BASE_URL);
  root.render(<ThemeProvider theme={createAppTheme()}><LoadingSpinner fullPage variant="logo" messages={messages} /></ThemeProvider>);
}

function showStartupError(error: unknown, message = 'The shared catalog is unavailable. Restore the catalog and reload to continue.') {
  console.error('Portal startup failed', error);
  root.render(message);
}

void Promise.all([import('./app/startPortal'), readSharedCatalog()])
  .then(([{ startPortal }, catalog]) => startPortal(root, catalog))
  .catch((error: unknown) => showStartupError(error, error instanceof PublishedCatalogMismatchError ? error.message : undefined));
