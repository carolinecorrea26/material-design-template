import { useEffect, useState, type ReactNode } from 'react';
import { Alert } from '@mui/material';
import { MemoryRouter } from 'react-router-dom';
import ApplicationPageExample, { type ApplicationPageScenario } from './ApplicationPageExample';
import type { ApplicationFormValues } from '../../app/ApplicationFormContext';
import { applicationPageComponents } from '../../app/pageComponents';
import { getActiveClientCoverages } from '../../config/client/getActiveClientCoverages';
import { BENEFICIARY_INFO_OPT_IN_FIELD_ID } from '../../config/fields/beneficiaryFields';
import { resolvePageParticipation } from '../../config/flowGates';
import { getPagePath } from '../../config/pages';
import { readApplicantAdminAnswers } from '../../domain/applicantAdminDemo';
import { applicationPaymentAnswers } from '../../domain/paymentAnswers';
import { requirementText } from '../../domain/requirementContent';
import { getPrototypeLibrary, type PrototypeLibrary } from '../../domain/prototypeLibrary';
import type { SharedCatalog } from '../../persistence/sharedCatalog';
import sandbox from '../../../portals/local.json';
import type { ApprovedSetup } from '../../../portals/applicant/api';
import { usePreviewTemplate } from './usePreviewTemplate';

type SetupPage = 'payment' | 'beneficiary';

export default function ApprovedApplicantPreview({ record, pageId }: { record: string; pageId: SetupPage }) {
  const library = getPrototypeLibrary()!;
  const site = library.site.siteKey;
  const [setup, setSetup] = useState<ApprovedSetup>();
  const storageKey = `applicant-approved-setup:${site}:${record}:${pageId}`;

  useEffect(() => {
    function receive(event: MessageEvent) {
      if (event.origin !== window.location.origin || event.source !== window.parent
        || event.data?.type !== 'applicant-setup-context' || event.data.record !== record
        || event.data.pageId !== pageId || event.data.setup?.site !== site) return;
      setSetup(event.data.setup);
    }
    window.addEventListener('message', receive);
    window.parent.postMessage({ type: 'applicant-setup-ready', record, pageId }, window.location.origin);
    return () => window.removeEventListener('message', receive);
  }, [record, pageId, site]);

  if (!setup) return <Alert severity="info">{requirementText('application.ui.loading-approved-coverage')}</Alert>;

  let saved: ApplicationFormValues = {};
  try {
    const previous = sessionStorage.getItem(storageKey);
    if (previous) saved = JSON.parse(previous);
    else if (record === sandbox.approvedExample.reference) {
      const legacyAnswers = readApplicantAdminAnswers(sandbox.approvedExample.record);
      saved = approvedPageAnswers(pageId, library, legacyAnswers);
    }
  } catch {
    // The isolated form can still be filled out when previous session data is unavailable.
  }

  const scenario = { capability: 'standard' as const, description: 'Post-approval coverage setup.',
    values: { ...setup.values, ...saved }, estimatedRates: true };
  return <MemoryRouter initialEntries={[`${getPagePath(pageId)}?site=${site}`]}>
    <ApprovedCollectionForm pageId={pageId} library={library} scenario={scenario} approvedValues={setup.values} onSave={answers => {
      sessionStorage.setItem(storageKey, JSON.stringify(answers));
      window.parent.postMessage({ type: 'applicant-setup-saved', record, pageId }, window.location.origin);
    }} />
  </MemoryRouter>;
}

function approvedPageAnswers(pageId: SetupPage, library: PrototypeLibrary, values: ApplicationFormValues): ApplicationFormValues {
  if (pageId === 'payment') return applicationPaymentAnswers(library, values, getActiveClientCoverages()) as ApplicationFormValues;
  const optIn = values[BENEFICIARY_INFO_OPT_IN_FIELD_ID];
  return {
    ...(values.beneficiaries ? { beneficiaries: values.beneficiaries } : {}),
    ...(optIn ? { [BENEFICIARY_INFO_OPT_IN_FIELD_ID]: optIn } : {}),
  };
}

function ApprovedCollectionPage({ pageId, approvedValues, children }: { pageId: SetupPage; approvedValues: ApplicationFormValues; children?: ReactNode }) {
  if (!resolvePageParticipation(pageId, approvedValues)) return <Alert severity="info">
    {requirementText(pageId === 'payment' ? 'application.ui.approved-payment-unavailable' : 'application.ui.approved-beneficiary-unavailable')}
  </Alert>;
  if (children) return children;
  const Page = applicationPageComponents[pageId]!;
  return <Page />;
}

/** Stories pass the page statically so the Storybook audit can trace it; the
 *  Admin Center preview resolves it from the shared page registry. */
export function ApprovedCollectionForm({ pageId, library, catalog, scenario, approvedValues, onSave, children }: {
  pageId: SetupPage; library?: PrototypeLibrary; catalog?: SharedCatalog; scenario: ApplicationPageScenario;
  approvedValues: ApplicationFormValues; onSave: (answers: ApplicationFormValues) => void; children?: ReactNode;
}) {
  usePreviewTemplate('express');
  return <ApplicationPageExample library={library} catalog={catalog} scenario={scenario}
    onSave={values => onSave(approvedPageAnswers(pageId, getPrototypeLibrary()!, values))}>
    <ApprovedCollectionPage pageId={pageId} approvedValues={approvedValues}>{children}</ApprovedCollectionPage>
  </ApplicationPageExample>;
}
