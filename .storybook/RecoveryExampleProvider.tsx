import { useMemo, type ReactNode } from 'react';
import { ApplicantRecoveryContext } from '../src/app/ApplicantRecoveryContext';
import { useApplicationForm } from '../src/app/ApplicationFormContext';
import { getPrototypeLibrary } from '../src/domain/prototypeLibrary';
import { createRecoveryExample } from '../src/dev/preview/recoveryExample';

export default function RecoveryExampleProvider({ children }: { children: ReactNode }) {
  const library = getPrototypeLibrary()!;
  const { values } = useApplicationForm();
  const recovery = useMemo(() => createRecoveryExample(library.revision, values ?? {}), [library.revision, values]);
  return <ApplicantRecoveryContext.Provider value={recovery}>{children}</ApplicantRecoveryContext.Provider>;
}
