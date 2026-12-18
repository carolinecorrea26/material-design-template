import type { FlowId } from './flows';
import { expressIntakeRedirect } from '../config/template/express';
import { requirementText } from './requirementContent';
import currentAdvisor from '../../requirements/global/tutorials/advisor-current.json';
import advisor from '../../requirements/global/tutorials/advisor.json';
import applicationAccess from '../../requirements/global/tutorials/application-access.json';
import type { PageId } from '../types';
import type { MockEmailType } from '../utils/mockEmail';
import type { PrototypeLibrary } from './prototypeLibrary';
export type TutorialPreview = { pageId: PageId; mode: string };
export type TutorialStep = { flowNodeIds?: string[]; title: string; paragraphs: string[]; actor: string; activeUser: string; accessStage: keyof typeof applicationAccess.stages | 'Current person'; preview?: TutorialPreview; emailType?: MockEmailType; note?: string; placeholder?: string; screens?: string[]; recovery?: { label: string; pageId?: PageId; mode?: string; emailType?: MockEmailType } };
export type TutorialSection = { id: string; title: string; actor: string; description: string; entries: Array<string | { sequence: string }> };
export type TutorialDefinition = { flowId?: FlowId; variant?: 'new' | 'current'; referenceNote?: string; exampleParticipants?: Record<string, { name?: string; email: string }>; referenceScreens?: Record<string, { path: string; caption: string; source: string; sha256: string }>; notificationReferences?: Record<string, { whenNotified: string; screens: Record<string, string[]>; notes?: Record<string, string> }>; id: string; title: string; summary: string; audience: string; ownership: string; source: { workbook: string; sheet: string; range: string }; steps: Record<string, TutorialStep>; sequences: Record<string, string[]>; sections: TutorialSection[] };
const multiPageAdvisor = advisor as TutorialDefinition;
export const expressAdvisorTutorial: TutorialDefinition = {
  ...multiPageAdvisor,
  id: 'advisor-express',
  title: 'Advisor model (Express)',
  steps: {
    ...multiPageAdvisor.steps,
    coverage: { ...multiPageAdvisor.steps.coverage, paragraphs: [
      'Choose the coverage and review the estimate. Continue from Coverage to Contact.',
    ] },
    health: { ...multiPageAdvisor.steps.health, paragraphs: [
      'Complete any health questions required by the chosen coverage and continue to DocuSign.',
    ] },
    receipt: { ...multiPageAdvisor.steps.receipt, paragraphs: [
      'Use the confirmation ID to find the submission.', requirementText('receipt.express.next-steps'),
    ] },
  },
};
export const tutorials = [multiPageAdvisor, currentAdvisor as TutorialDefinition, expressAdvisorTutorial];
export function tutorialSectionSteps(tutorial: TutorialDefinition, section: TutorialSection, library?: PrototypeLibrary) {
  const stepIds = section.entries.flatMap(entry => typeof entry === 'string' ? [entry] : tutorial.sequences[entry.sequence]).map(id => ({ id, ...tutorial.steps[id] }));
  const steps = tutorial.id === expressAdvisorTutorial.id
    ? stepIds.filter(step => !step.preview || !expressIntakeRedirect(step.preview.pageId)) : stepIds;
  if (!library || tutorial.variant === 'current') return steps;
  const disabledPages = new Set(library.pages.filter(page => !page.enabled).map(page => page.key));
  return steps.filter(step => !step.preview || !disabledPages.has(step.preview.pageId));
}

export function tutorialSiteDetails(
  site: { key: string; name: string; displayName?: string },
  library: PrototypeLibrary,
) {
  return {
    key: site.key,
    name: site.displayName || site.name,
    products: library.products.map(product => product.name),
  };
}

/** Tutorial guidance only; these indicators do not grant application access. */
export function tutorialApplicationAccess(step: TutorialStep, actor: string) {
  const stageId = step.accessStage === 'Current person' ? (actor === 'Advisor' ? 'Advisor' : 'Applicant') : step.accessStage;
  const stage = applicationAccess.stages[stageId];
  const availablePeople: readonly string[] = stage.canAccess;
  return {
    explanation: stage.explanation,
    legend: applicationAccess.legend,
    people: ['Advisor', 'Applicant'].map(person => {
      const status = !availablePeople.includes(person) ? 'unavailable' : step.activeUser === person ? 'active' : 'available';
      return { person, status, label: `${person}: ${applicationAccess.labels[status]}` };
    }),
  };
}
