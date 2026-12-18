import { useLayoutEffect } from 'react';
import type { FormTemplate } from '../../config/template/resolveTemplate';

/** Exercise the real URL template resolution in an isolated preview frame. */
export function usePreviewTemplate(template: FormTemplate) {
  useLayoutEffect(() => {
    const previous = window.location.href;
    const stored = sessionStorage.getItem('activeFormTemplate');
    const url = new URL(previous);
    url.searchParams.set('template', template);
    window.history.replaceState(null, '', url);
    return () => {
      window.history.replaceState(null, '', previous);
      if (stored === null) sessionStorage.removeItem('activeFormTemplate');
      else sessionStorage.setItem('activeFormTemplate', stored);
    };
  }, [template]);
}
