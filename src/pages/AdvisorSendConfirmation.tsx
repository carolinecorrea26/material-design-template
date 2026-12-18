import { useMemo } from "react";
import {
  Alert,
  Box,
  Button,
  Stack,
} from "@mui/material";
import SendRoundedIcon from "@mui/icons-material/SendRounded";
import AddCircleOutlineRoundedIcon from "@mui/icons-material/AddCircleOutlineRounded";
import { useNavigate } from "react-router-dom";
import FormRoutePage from "../app/RoutePage";
import { useApplicationForm } from "../app/ApplicationFormContext";
import { getPagePath } from "../config/pages";
import {
  getApplicantEmail,
  getApplicantName,
} from "../utils/applicantIdentity";
import DetailsTable from "../components/layout/DetailsTable";
import { requirementText } from "../domain/requirementContent";
import { futurePortalsEnabled } from '../../portals/paths';
import { applicantHandoffPath } from '../../portals/prototypeLinks';
import { isExpressTemplate } from '../config/template/resolveTemplate';
import { resolveSiteId } from '../data/activeSite';
import { readSavedApplication } from '../services/applicantSaveService';
import { advisorEntryValues } from '../domain/advisorFlow';
import { useStartApplication } from '../app/useStartApplication';

function formatDateTime(date: Date) {
  return new Intl.DateTimeFormat("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date);
}

export default function AdvisorSendConfirmation() {
  const { values, savedApplicationExpiresAt } = useApplicationForm();
  const startApplication = useStartApplication();
  const navigate = useNavigate();

  const saved = futurePortalsEnabled && isExpressTemplate() ? readSavedApplication(resolveSiteId()) : null;
  const handoffUrl = saved?.workflowStage === 'applicant' ? applicantHandoffPath(saved.applicationId) : undefined;

  const applicantName = getApplicantName(values) || "\u2014";
  const applicantEmail = getApplicantEmail(values) || "\u2014";

  const sentDate = useMemo(() => new Date(), []);
  const deletionDate = typeof savedApplicationExpiresAt === 'number' && Number.isFinite(savedApplicationExpiresAt) ? formatDateTime(new Date(savedApplicationExpiresAt)) : requirementText('confirmation.advisor.deadline-unavailable');

  const details = [
    { label: requirementText('confirmation.advisor.applicant-name'), value: applicantName },
    { label: requirementText('confirmation.advisor.applicant-email'), value: applicantEmail },
    { label: requirementText('confirmation.advisor.sent'), value: formatDateTime(sentDate) },
    { label: requirementText('confirmation.advisor.deletion'), value: deletionDate },
  ];

  return (
    <FormRoutePage
      pageId="advisor-send-confirmation"
      hideActions
    >
      {() => (
        <Stack spacing={3}>
          <Alert severity="success" icon={<SendRoundedIcon fontSize="small" />}>
            {requirementText('confirmation.advisor.message')}
          </Alert>

          <DetailsTable rows={details} />

          <Box sx={handoffUrl ? { display: 'flex', flexWrap: 'wrap', gap: 2 } : undefined}>
            {handoffUrl && <Button href={handoffUrl} variant="outlined" target="_blank" rel="noreferrer">Open in Applicant Admin</Button>}
            <Button
              variant="contained"
              startIcon={<AddCircleOutlineRoundedIcon />}
              onClick={() => {
                startApplication(advisorEntryValues(values));
                navigate(getPagePath("advisor-login"));
              }}
            >
              {requirementText('confirmation.advisor.start')}
            </Button>
          </Box>
        </Stack>
      )}
    </FormRoutePage>
  );
}
