import { useCallback } from "react";
import { useApplicationForm, type ApplicationFormValues } from "./ApplicationFormContext";
import { useApplicationSession } from "./ApplicationSessionContext";

/** Explicit new entry resets the prior application before the form guard mounts.
 * Ordinary navigation/activity must never revive an expired application. */
export function useStartApplication() {
  const { resetValues, setPageValues } = useApplicationForm();
  const { resetApplicationSession } = useApplicationSession();
  return useCallback((carryForward?: ApplicationFormValues) => {
    resetValues();
    resetApplicationSession();
    if (carryForward) setPageValues(carryForward);
  }, [resetValues, resetApplicationSession, setPageValues]);
}
