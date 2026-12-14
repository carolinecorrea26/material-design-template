import { createApplicantHandler } from '../server/applicant.mjs';

export default createApplicantHandler(process.env.PORTAL_SANDBOX_SIGNING_KEY);
