import { requirementValidationMessage } from "../../domain/requirementValidations";
// ---------------------------------------------------------------------------
// Error messages data
//
// Extracted from src/pages/InformationArchitecture.tsx (Validation section).
// ---------------------------------------------------------------------------

// Grouping key for each error message, ordered to match how pages are
// actually encountered while moving through the app: pre-application
// (global rules, Home, Resume) followed by the application form flow order.
export type ErrorMessagePageKey =
  | "global"
  | "home"
  | "resume"
  | "membership"
  | "eligibility"
  | "coverage"
  | "beneficiary"
  | "payment";

export const errorMessagePageOrder: { key: ErrorMessagePageKey; label: string }[] = [
  { key: "global", label: "Global (all pages)" },
  { key: "home", label: "Home / Quick Quote" },
  { key: "resume", label: "Resume Flow" },
  { key: "membership", label: "Membership" },
  { key: "eligibility", label: "Eligibility" },
  { key: "coverage", label: "Coverage" },
  { key: "beneficiary", label: "Beneficiary" },
  { key: "payment", label: "Payment" },
];

export type ErrorMessageEntry = {
  page: ErrorMessagePageKey;
  level: "Page" | "Field";
  trigger: string;
  message: string;
};

export const errorMessages: ErrorMessageEntry[] = [
  {
    page: "global",
    level: "Field",
    trigger:
      "A required text/select/dropdown/radio/date field is left blank on submit.",
    message: requirementValidationMessage("required-fields"),
  },
  {
    page: "global",
    level: "Field",
    trigger: "A required checkbox is left unchecked on submit.",
    message: requirementValidationMessage("required-fields"),
  },
  {
    page: "global",
    level: "Field",
    trigger:
      "A required checkbox-group or multi-select field has no options selected on submit.",
    message: "Select at least one option.",
  },
  {
    page: "global",
    level: "Field",
    trigger:
      "A ZIP/postal-code field (id includes 'zip' or autoComplete='postal-code') has fewer than 5 characters entered.",
    message: "Enter a valid ZIP / Postal Code.",
  },
  {
    page: "global",
    level: "Field",
    trigger: "A field with format='email' fails the email pattern check.",
    message: "Enter a valid email address.",
  },
  {
    page: "global",
    level: "Field",
    trigger:
      "A field with format='phone' does not resolve to exactly 10 digits.",
    message: "Enter a valid 10-digit phone number.",
  },
  {
    page: "global",
    level: "Field",
    trigger: "A field with format='ssn' does not resolve to exactly 9 digits.",
    message: "Enter a valid 9-digit SSN.",
  },
  {
    page: "global",
    level: "Field",
    trigger: "A field with format='percent' has more than 3 digits entered.",
    message: "Enter a percent value with up to 3 digits.",
  },
  {
    page: "global",
    level: "Field",
    trigger:
      "A field with format='month-year' does not resolve to exactly 6 digits (MM/YYYY).",
    message: "Enter a valid month and year (MM/YYYY).",
  },
  {
    page: "global",
    level: "Field",
    trigger:
      "A field with inputType='number' contains non-digit characters.",
    message: "Enter numbers only.",
  },
  {
    page: "global",
    level: "Field",
    trigger:
      "A phone-format field's paired Mobile/Home/Business type selector is left unselected on submit.",
    message: "Phone Type is required",
  },
];
