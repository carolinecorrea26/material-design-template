import { createContext, useContext, type ReactNode } from 'react';

export type DrawerView = { title: ReactNode; content: ReactNode };
export const DrawerNavigation = createContext<((view: DrawerView) => void) | null>(null);
export const useDrawerNavigation = () => useContext(DrawerNavigation);
