import type { Meta, StoryObj } from '@storybook/react-vite';
import Eligibility from '../../pages/Eligibility';
import ApplicationPageExample, { type ApplicationPageScenario } from '../../../.storybook/applicationPageExample';
import { readSharedCatalog, type SharedCatalog } from '../../persistence/sharedCatalog';
import { buildGlobalTemplate } from '../../dev/storybook/globalTemplate';

const meta = { id: 'pages-eligibility-whole-page', title: 'Components/Pages/Eligibility/Whole page', component: Eligibility,
  loaders: [async () => ({ catalog: await readSharedCatalog() })], parameters: { layout: 'fullscreen', catalog: { pages: { Member: 'eligibility' } } },
} satisfies Meta<typeof Eligibility>;
export default meta;
const renderExample = (dependents: string[] = [], eligibility?: ApplicationPageScenario['eligibility']): NonNullable<StoryObj['render']> => (_args, context) => <ApplicationPageExample key={context.id} catalog={context.loaded.catalog as SharedCatalog}
  scenario={{ capability: 'standard', eligibility, description: 'Eligibility uses the compiled section composition, covered people, repeated child fields and effective Site settings.', values: {
    membership: 'yes', 'first-name': 'Jordan', 'last-name': 'Rivera', 'birth-date': '1990-01-15',
    'zip-postal-code': '10001', 'state-province': 'NY', gender: 'female', dependents,
    ...(dependents.includes('spouse') ? { 'spouse-membership': 'yes', 'spouse-first-name': 'Alex', 'spouse-last-name': 'Rivera', 'spouse-birth-date': '1991-01-15', 'spouse-gender': 'male' } : {}),
    ...(dependents.includes('child') ? { children: [{ 'child-first-name': 'Avery', 'child-last-name': 'Rivera', 'child-birth-date': '2015-05-14', 'child-gender': 'female', 'child-full-time-student': 'yes' }] } : {}),
  } }}><Eligibility /></ApplicationPageExample>;

export const Member = { name: 'Applicant facts · Member only', render: renderExample() };
export const MemberAndSpouse = { name: 'Dependent collection · Spouse', render: renderExample(['spouse']) };
export const MemberAndChild = { name: 'Dependent collection · Child records', render: renderExample(['child']) };
export const NoticeOnlyChildren = { name: 'Dependent collection · Child notice only', render: renderExample(['child'], { childMode: 'notice-only' }) };
export const ApplicantOnly = { name: 'Covered people · Applicant-only setting', render: renderExample(['spouse', 'child'], { coveredPeople: ['self'] }) };

// The fictional lookup record comes from the same global template the example renders.
const matchedMember = (catalog: SharedCatalog) => buildGlobalTemplate(catalog, 'standard').client.tpaIntegration!.prototypeRecords!.find(record => record.activeCoverage)!.facts;

export const MatchedMemberVerification: StoryObj<typeof meta> = {
  name: 'TPA lookup · Matched member with active coverage',
  render: (_args, context) => <ApplicationPageExample key={context.id} catalog={context.loaded.catalog as SharedCatalog}
    scenario={{
      capability: 'standard',
      values: { ...matchedMember(context.loaded.catalog as SharedCatalog), membership: 'yes', 'zip-postal-code': '10001', gender: 'female', dependents: [] },
      description: 'Select Next to run the simulated lookup for the fictional member. The Site requires a residential address before choosing a simulated verification method.',
    }}><Eligibility /></ApplicationPageExample>,
};
