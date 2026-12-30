import emails from '../../../requirements/global/emails/templates.json';
import { confirmedRequirementBehaviors } from '../../domain/requirementBehaviors';
import { requirementText } from '../../domain/requirementContent';
import type { DatabaseSchema } from '../../persistence/types';
import type { MockEmailType } from "../../utils/mockEmail";

export type EmailFlowId = "Consumer" | "Advisor" | "Resume";
export type EmailRecipient = 'Advisor' | 'Applicant';

export type EmailTemplateRow = {
  id: string;
  flows: EmailFlowId[];
  type: MockEmailType;
  recipient: EmailRecipient;
  recipients: EmailRecipient[];
  title: string;
  description: string;
  whenSent: string;
  notes: string;
  trigger: { rule: string; view: string; name: string };
  localDelivery: 'sample' | 'simulated-recovery-link';
  globalSubject: string;
  /** True when this email includes the "Questions? We're here to help" contact box, i.e. is affected by ClientConfig.emailSupport. */
  usesSupportBox: boolean;
};

const triggers = new Map(confirmedRequirementBehaviors().map(rule => [rule.id, rule]));

/** Templates link to shared requirements for timing, and to shared content for subjects. */
export const emailTemplateRows: EmailTemplateRow[] = emails.emailTemplates.map(({ key, definition }) => {
  const trigger = triggers.get(definition.trigger.rule);
  if (!trigger) throw new Error(`Unknown email trigger: ${definition.trigger.rule}`);
  return {
    ...definition.library,
    flows: [definition.library.flow, ...(definition.library.additionalFlows ?? [])] as EmailFlowId[],
    type: key as MockEmailType,
    recipient: definition.recipient as EmailRecipient,
    recipients: (definition.recipientVariants ?? [definition.recipient]) as EmailRecipient[],
    whenSent: trigger.statement,
    trigger: { ...definition.trigger, name: trigger.name },
    localDelivery: definition.localDelivery === 'simulated-recovery-link' ? definition.localDelivery : 'sample',
    globalSubject: requirementText(definition.subjectContentKey),
    usesSupportBox: definition.supportComponent === 'site-support',
  };
});

export function emailSiteAssignments(rows: DatabaseSchema['siteEmailTemplates'], siteId: string) {
  return new Map(rows.filter(row => row.siteKey === siteId).map(row => [row.emailTemplateKey, row]));
}
