import library from "../../../../../requirements/global/admin/library.json";

type LibraryApplicant = keyof typeof library.applicants;
const applicants = Object.entries(library.applicants) as [LibraryApplicant, (typeof library.applicants)[LibraryApplicant]][];
const aliases = new Map(applicants.flatMap(([key, definition]) => [key, ...definition.aliases].map(alias => [alias, definition.label] as const)));

/** Review labels use the template’s role names alongside applicant-facing wording. */
export function libraryApplicantLabel(value: string): string | undefined {
  return aliases.get(value.trim().toLowerCase());
}

const terms = [...aliases.keys()].sort((a, b) => b.length - a.length)
  .map(alias => alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
const applicantTerms = new RegExp(`(?<![\\w-])(?:${terms.join("|")})(?![\\w-])`, "gi");

/** Normalize descriptive headings without rewriting field IDs embedded in them. */
export function libraryApplicantText(value: string): string {
  return value.replace(applicantTerms, term => libraryApplicantLabel(term)!);
}
