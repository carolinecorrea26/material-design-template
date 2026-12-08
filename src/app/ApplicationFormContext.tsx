import { clearReceiptConfirmation } from '../domain/receiptConfirmation';
import { activeCoverageApplicantRestriction } from '../config/client/coverageApplicantScope';
import { activeFirstCoverageCategory } from "../config/client/coverageProductScope";
import { requirementAnswerKey } from "../domain/requirementFields";
import { FieldDefinitionsContext } from "../components/forms/FieldDefinitionsContext";
import { getPrototypeLibrary } from "../domain/prototypeLibrary";
import { activeCoverageCategoryRestriction, coverageCategoryParameter } from "../config/client/coverageCategoryScope";
import { captureCoverageAmountParameters, activeFeaturedProduct, activeCoverageProductRestriction, withCapturedCoverageEntryScope, restoreCoverageEntryScope } from "../config/client/coverageProductScope";
import {
  createContext,
  useContext,
  useEffect,
  useCallback,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { withApplicantsApplying } from "../utils/applicantsApplying";
import { generateFormDataUpToPage } from "../dev/utils/generateFormData";
import type { PageId } from "../types";
import type { AssociationId } from "../data/model";
import { resolveSiteId } from "../data/activeSite";
import { clearSiteSessionStorage, readSiteSessionStorage } from '../data/siteSessionStorage';
import { resolveActiveAssociationFromApplication } from "../data/activeAssociation";
import { createApplicantSaveClient, forgetAdvisorRecoveryLookup, forgetResumeSession, forgetSavedApplication, readSavedApplication, rememberSavedApplication, type ApplicationSavePage, type RecoveredApplication, type SavedApplication } from '../services/applicantSaveService';
import { Alert } from '@mui/material';
import { resetApplicationTimeout } from './applicationTimeout';

const AUTOFILL_QUERY_PARAM = "autofill";

export type ApplicationFormValues = Record<
  string,
  | string
  | boolean
  | unknown[]
  | number
  | Record<string, number>
  | Record<string, boolean>
  | Record<string, string>
  | Record<string, unknown[]>
>;

type ApplicationFormContextValue = {
  values: ApplicationFormValues;
  setPageValues: (pageValues: ApplicationFormValues) => void;
  resetValues: () => void;
  activeAssociationId?: AssociationId | null;
  setActiveAssociationId?: (associationId: AssociationId | null) => void;
  saveApplication?: (values: ApplicationFormValues, submittedPage?: ApplicationSavePage) => Promise<SavedApplication | null>;
  restoreApplication?: (application: RecoveredApplication) => void;
  requiresRevalidation?: boolean;
  savedApplicationExpiresAt?: number;
};

export const STORAGE_KEY = "applicationFormValues";
export const applicationStorageKey = (siteKey: string) => `${STORAGE_KEY}:${siteKey}`;

// Exported (not just the hook) so Storybook stories for consumers like
// ProgressStep can supply fixed demo values without going through the real
// provider's sessionStorage-backed persistence.
export const ApplicationFormContext =
  createContext<ApplicationFormContextValue | null>(null);

type ApplicationFormProviderProps = {
  children: ReactNode;
};

export function normalizeChildValues<T extends Record<string, unknown>>(values: T): T {
  if (!Array.isArray(values.children)) return values;
  const keys: Record<string, string> = {
    firstName: requirementAnswerKey("first-name", "child"), lastName: requirementAnswerKey("last-name", "child"), birthDate: requirementAnswerKey("birth-date", "child"),
    gender: requirementAnswerKey("gender", "child"), fullTimeStudent: requirementAnswerKey("full-time-student", "child"),
    honorablyDischargedServiceMember: requirementAnswerKey("honorably-discharged-service-member", "child"),
  };
  return { ...values, children: values.children.map(item => {
    if (!item || typeof item !== "object" || Array.isArray(item)) return item;
    const child = { ...(item as Record<string, unknown>) };
    for (const [oldKey, newKey] of Object.entries(keys)) {
      if (Object.hasOwn(child, oldKey)) {
        if (!Object.hasOwn(child, newKey)) child[newKey] = child[oldKey];
        delete child[oldKey];
      }
    }
    return child;
  }) } as T;
}

function loadStoredValues(): ApplicationFormValues {
  const siteKey = resolveSiteId();
  const storageKey = applicationStorageKey(siteKey);
  // Historical unscoped values cannot safely be assigned to a household or Site.
  const storedValues = readSiteSessionStorage(applicationStorageKey, siteKey);
  let parsedValues: ApplicationFormValues = {};

  if (storedValues) {
    try {
      parsedValues = JSON.parse(storedValues) as ApplicationFormValues;
    } catch {
      clearSiteSessionStorage(applicationStorageKey, siteKey);
      parsedValues = {};
    }
  }

  const entryParams = new URLSearchParams(window.location.search);
  if (coverageCategoryParameter(entryParams) !== null || entryParams.has("prods")) {
    activeFeaturedProduct(siteKey); activeFirstCoverageCategory(siteKey); activeCoverageCategoryRestriction(siteKey); activeCoverageProductRestriction(siteKey);
  } else {
    restoreCoverageEntryScope(siteKey, parsedValues.coverageEntryScope);
    if (entryParams.has("featured_prod")) activeFeaturedProduct(siteKey);
    if (entryParams.has("firstCategory")) activeFirstCoverageCategory(siteKey);
  }
  activeCoverageApplicantRestriction(siteKey);
  captureCoverageAmountParameters(siteKey);
  parsedValues = withCapturedCoverageEntryScope(siteKey, normalizeChildValues(parsedValues));

  // Some links (e.g. the Information Architecture "Pages" table) need to
  // switch the active client to reach a gated page, which requires a full
  // reload. They pass ?autofill=<pageId> so that, once the app has booted
  // with the right client active, dummy data can be generated here — after
  // getActiveClient() reflects the new client, but before the first render.
  const url = new URL(window.location.href);
  const route = import.meta.env.VITE_STANDALONE_HTML && url.hash.startsWith('#/')
    ? new URL(url.hash.slice(1), 'https://prototype.invalid') : null;
  const routeAutofill = route?.searchParams.get(AUTOFILL_QUERY_PARAM);
  const autofillPageId = (routeAutofill ?? url.searchParams.get(AUTOFILL_QUERY_PARAM)) as PageId | null;

  if (autofillPageId) {
    parsedValues = {
      ...parsedValues,
      ...generateFormDataUpToPage(autofillPageId),
    };
    window.sessionStorage.setItem(storageKey, JSON.stringify(parsedValues));

    if (route && routeAutofill) {
      route.searchParams.delete(AUTOFILL_QUERY_PARAM);
      url.hash = route.pathname + route.search + route.hash;
      window.history.replaceState(window.history.state, "", url);
    } else if (url.protocol !== 'file:') {
      url.searchParams.delete(AUTOFILL_QUERY_PARAM);
      window.history.replaceState(window.history.state, "", url);
    }
  }

  return Object.keys(parsedValues).length > 0
    ? (withApplicantsApplying(parsedValues) as ApplicationFormValues)
    : parsedValues;
}

export function ApplicationFormProvider({
  children,
}: ApplicationFormProviderProps) {
  const [siteKey] = useState(resolveSiteId);
  const saveClient = useMemo(() => createApplicantSaveClient(siteKey), [siteKey]);
  const [savedApplication, setSavedApplication] = useState(() => readSavedApplication(siteKey));
  const [saveError, setSaveError] = useState('');
  const [initialValues] = useState<ApplicationFormValues>(loadStoredValues);
  const [values, setValues] = useState<ApplicationFormValues>(initialValues);
  const [activeAssociationId, setActiveAssociationId] = useState<AssociationId | null>(
    () =>
      resolveActiveAssociationFromApplication(resolveSiteId(), initialValues)
        .association?.id ?? null,
  );

  useEffect(() => {
    try { window.sessionStorage.setItem(applicationStorageKey(siteKey), JSON.stringify(values)); }
    catch { setSaveError('Application changes could not be cached in this browser.'); }
    // This cache preserves local drafts only. Application saves run on successful page submission.
  }, [values, siteKey]);

  const setPageValues = useCallback((pageValues: ApplicationFormValues) => {
    if (Object.hasOwn(pageValues, "membership")) {
      setActiveAssociationId(
        resolveActiveAssociationFromApplication(resolveSiteId(), pageValues)
          .association?.id ?? null,
      );
    }
    setValues(
      (currentValues) =>
        withApplicantsApplying(withCapturedCoverageEntryScope(siteKey, {
          ...currentValues,
          ...pageValues,
        })) as ApplicationFormValues,
    );
  }, [siteKey]);

  const resetValues = useCallback(() => {
    saveClient.cancelPending();
    resetApplicationTimeout(siteKey);
    setValues(withCapturedCoverageEntryScope(siteKey, {}));
    setActiveAssociationId(
      resolveActiveAssociationFromApplication(resolveSiteId()).association?.id ?? null,
    );
    clearSiteSessionStorage(applicationStorageKey, siteKey);
    forgetSavedApplication(siteKey);
    forgetResumeSession(siteKey);
    forgetAdvisorRecoveryLookup(siteKey);
    clearReceiptConfirmation(siteKey);
    setSavedApplication(null);
    setSaveError('');
  }, [siteKey, saveClient]);

  const contextValue = useMemo<ApplicationFormContextValue>(
    () => ({
      values,
      setPageValues,
      resetValues,
      activeAssociationId,
      setActiveAssociationId,
      requiresRevalidation: savedApplication?.requiresRevalidation ?? false,
      savedApplicationExpiresAt: savedApplication?.expiresAt,
      saveApplication: async (nextValues, submittedPage) => {
        try {
          const saved = await saveClient.save(nextValues, submittedPage);
          if (saved) setSavedApplication(saved);
          setSaveError('');
          return saved;
        } catch (error) {
          setSaveError('Progress could not be saved. Retry before continuing.');
          throw error;
        }
      },
      restoreApplication: application => {
        if (application.siteKey !== siteKey) throw new Error('Cannot restore an application from another Site');
        resetApplicationTimeout(siteKey);
        saveClient.cancelPending();
        rememberSavedApplication(application);
        setSavedApplication(application);
        restoreCoverageEntryScope(siteKey, application.values.coverageEntryScope);
        const restored = withApplicantsApplying(withCapturedCoverageEntryScope(siteKey, normalizeChildValues(application.values))) as ApplicationFormValues;
        setValues(restored);
        setActiveAssociationId(resolveActiveAssociationFromApplication(siteKey, restored).association?.id ?? null);
        setSaveError('');
          },
    }),
    [activeAssociationId, values, savedApplication, saveClient, siteKey, resetValues, setPageValues],
  );

  return (
    <ApplicationFormContext.Provider value={contextValue}>
      <FieldDefinitionsContext value={getPrototypeLibrary()?.fields}>
      {saveError && <Alert severity="error">{saveError}</Alert>}
      {children}
    </FieldDefinitionsContext>
    </ApplicationFormContext.Provider>
  );
}

export function useApplicationForm() {
  const context = useContext(ApplicationFormContext);

  if (!context) {
    throw new Error(
      "useApplicationForm must be used within an ApplicationFormProvider",
    );
  }

  return context;
}
