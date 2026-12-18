import { createContext } from 'react';
import type { PageId } from '../types';

/** Reports the active embedded form section to the assistant in the application shell. */
export const AssistantPageContext = createContext<((page: PageId | null) => void) | null>(null);
