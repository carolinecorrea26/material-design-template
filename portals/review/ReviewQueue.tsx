import type { MouseEvent } from 'react';
import CaseQueue from '../CaseQueue';
import type { ReviewSummary } from './ReviewWorkspace';

export type ReviewQueueView = {
  id: string;
  label: string;
  queueLabel: string;
  date: 'submitted' | 'sent' | 'decided';
  emptyTitle: string;
  emptyBody: string;
};

const dates = {
  submitted: { column: 'Submitted', prefix: 'Submitted', value: (record: ReviewSummary) => record.submittedAt },
  sent: { column: 'Sent to underwriting', prefix: 'Sent', value: (record: ReviewSummary) => record.review.sentToUnderwritingAt },
  decided: { column: 'Decision date', prefix: 'Decided', value: (record: ReviewSummary) => record.review.decidedAt },
};

export default function ReviewQueue({ id, title, reviewer, active, views, onViewChange, onOpenCase }: {
  id: 'tpa' | 'underwriter';
  title: string;
  reviewer: string;
  active: string;
  views: (ReviewQueueView & { records: ReviewSummary[] })[];
  onViewChange: (value: string) => void;
  onOpenCase: (reference: string, event?: MouseEvent<HTMLTableRowElement>) => void;
}) {
  return <CaseQueue id={id} title={title} context={`Demo reviewer · ${reviewer}`} active={active} primaryColumn="Applicant" secondaryColumn="Application"
    onViewChange={onViewChange} onOpenCase={onOpenCase} views={views.map(view => {
      const date = dates[view.date];
      return {
        ...view,
        dateColumn: date.column,
        datePrefix: date.prefix,
        records: view.records.map(record => ({
          reference: record.reference,
          name: record.applicantName,
          secondary: record.product,
          status: record.review.status,
          date: date.value(record),
        })),
      };
    })} />;
}
