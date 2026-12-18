import { useEffect } from 'react';
import { useRevalidator } from 'react-router-dom';

export default function useRefreshOnReturn() {
  const revalidator = useRevalidator();
  const { revalidate } = revalidator;

  useEffect(() => {
    const refresh = () => { void revalidate(); };
    window.addEventListener('focus', refresh);
    window.addEventListener('pageshow', refresh);
    return () => {
      window.removeEventListener('focus', refresh);
      window.removeEventListener('pageshow', refresh);
    };
  }, [revalidate]);

  return revalidator;
}
