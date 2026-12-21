import type { Meta, StoryObj } from '@storybook/react-vite';
import Beneficiary from '../../pages/Beneficiary';
import { useState } from 'react';
import { Alert } from '@mui/material';
import { ApprovedCollectionForm } from '../../dev/preview/ApprovedApplicantPreview';
import BeneficiaryPageExample, { type BeneficiaryPageScenario } from '../../../.storybook/beneficiaryPageExample';
import { readSharedCatalog, type SharedCatalog } from '../../persistence/sharedCatalog';

import { beneficiaryScenarios as scenarios } from '../../../.storybook/beneficiaryScenarios';

const meta = {
  id: "pages-beneficiary-whole-page",
  title: "Components/Pages/Beneficiary/Whole page",
  component: Beneficiary,
  loaders: [async () => ({ catalog: await readSharedCatalog() })],
  parameters: { layout: 'fullscreen', docs: { description: { component: 'The real Beneficiary page: optional participation, applicant/product cards, beneficiary editing, help and copy dialogs, and Next validation. Saved Site configuration with fictional local answers. Shared layout and controls retain their existing reference stories.' } } },
} satisfies Meta<typeof Beneficiary>;
export default meta;

const example = (scenario: BeneficiaryPageScenario): StoryObj<typeof meta> => ({ render: (_args, context) => <BeneficiaryPageExample pageId="beneficiary" key={context.id} catalog={context.loaded.catalog as SharedCatalog} scenario={scenario}><Beneficiary /></BeneficiaryPageExample> });
export const Empty = example(scenarios.empty);
export const IndividualsAndTrust = example(scenarios.completed);
export const MemberAndSpouse = example(scenarios.spouse);
export const OptionalParticipation = example(scenarios.optional);
export const NoApplicableCoverage = example(scenarios.noProducts);

function ApprovedBeneficiaryExample({ catalog }: { catalog: SharedCatalog }) {
  const [saved, setSaved] = useState(false);
  return saved ? <Alert severity="success">Beneficiaries saved in this approved application example.</Alert>
    : <ApprovedCollectionForm pageId="beneficiary" catalog={catalog} approvedValues={scenarios.completed.values}
      scenario={{ ...scenarios.completed, description: 'Approved coverage with saved beneficiaries. Next checks the same records and saves them locally.' }}
      onSave={() => setSaved(true)}><Beneficiary /></ApprovedCollectionForm>;
}

export const AfterApproval: StoryObj<typeof meta> = {
  name: 'Express · Beneficiary after approval',
  render: (_args, context) => <ApprovedBeneficiaryExample catalog={context.loaded.catalog as SharedCatalog} />,
};
