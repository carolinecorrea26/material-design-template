import library from '../../requirements/global/admin/library.json';
import { Alert } from "@mui/material";
import ProjectDetailPage, { type RequirementsTab } from "../components/docs/ProjectDetailPage";
import { portalProjectSummaries } from "../content/docs/portalProject";

const project = portalProjectSummaries.find((p) => p.id === "portal-requirements-project")!;

const requirementsTabs: RequirementsTab[] = [
  {
    id: "resources",
    label: "Resources",
    content: <Alert severity="info">{library.labels.projectResourcesEmpty}</Alert>,
  },
];

const timelineContent = (
  <Alert severity="info">{library.labels.projectMilestonesEmpty}</Alert>
);

export default function PortalRequirementsProject() {
  return (
    <ProjectDetailPage
      project={project}
      requirementsTabs={requirementsTabs}
      timelineContent={timelineContent}
    />
  );
}
