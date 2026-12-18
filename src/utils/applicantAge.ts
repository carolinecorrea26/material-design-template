/** Calendar age, evaluated in UTC from explicit ISO dates, unaffected by browser timezone. */
export function applicantAge(birthDate: string, applicationDate: string) {
  const date = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().slice(0, 10) === s ? new Date(s) : null;
  const birth = date(birthDate), application = date(applicationDate);
  if (!birth || !application || birth > application) return null;
  const ageDays = Math.floor((application.getTime() - birth.getTime()) / 86400000);
  // Feb 29 birthdays use March 1 in non-leap years provisionally.
  const birthdayPassed = application.getUTCMonth() > birth.getUTCMonth() || application.getUTCMonth() === birth.getUTCMonth() && application.getUTCDate() >= birth.getUTCDate();
  const yearDifference = application.getUTCFullYear() - birth.getUTCFullYear();
  const lastDayOfMonth = new Date(Date.UTC(application.getUTCFullYear(), application.getUTCMonth() + 1, 0)).getUTCDate();
  const monthlyAnniversaryPassed = application.getUTCDate() >= Math.min(birth.getUTCDate(), lastDayOfMonth);
  const ageMonths = yearDifference * 12 + application.getUTCMonth() - birth.getUTCMonth() - Number(!monthlyAnniversaryPassed);
  return { ageDays, ageMonths, ageYears: yearDifference - Number(!birthdayPassed) };
}
