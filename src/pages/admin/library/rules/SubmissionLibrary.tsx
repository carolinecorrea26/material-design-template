import { Box, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Typography } from '@mui/material';
import { useMemo } from 'react';
import express from '../../../../../requirements/global/express.json';
import handoffDefaults from '../../../../../requirements/global/prototype-fixtures/handoffs.json';
import receiptDefaults from '../../../../../requirements/global/content/wording/receipt.json';
import paymentDefaults from '../../../../../requirements/global/content/wording/payment.json';
import paymentDefinitions from '../../../../../requirements/global/configurations/settings/payment.json';
import libraryLabels from '../../../../../requirements/global/admin/library.json';
import CollectionStoryExamples from '../shared/CollectionStoryExamples';
import ExpandableCell from '../../../../components/docs/ExpandableCell';
import { futurePortalsEnabled } from '../../../../../portals/paths';
import { resolveCoverageJourneyPolicy } from '../../../../domain/coverageJourneyPolicy';
import { orderCoveragePresentation } from '../../../../domain/coveragePresentation';
import { freshStartSource } from '../../../../domain/freshStartCatalog';
import { validatePageNotes } from '../../../../domain/pageNotes.mjs';
import { validatePrototypeHandoffs } from '../../../../domain/prototypeHandoffs.mjs';
import { resolveCompiledPrototypeLibrary } from '../../../../domain/prototypeLibrary';
import { confirmedRequirementBehaviors } from '../../../../domain/requirementBehaviors';
import type { ReviewPolicy } from '../../../../domain/reviewPolicy';
import { compileLibraryCatalog } from '../../../../services/libraryCatalogService';
import { configurationRows } from '../configurations/configurationRows';
import { productPayment } from '../coverage/coverageProductPolicies';
import EffectiveRequirementSettings, { type RequirementSetting } from '../configurations/EffectiveRequirementSettings';
import { libraryApplicantLabel } from '../shared/libraryApplicants';
import { humanize, libraryImplementation } from '../shared/libraryRecordColumns';
import LibraryLink from '../shared/LibraryLink';
import { useLibraryCatalog } from '../shared/LibraryCatalogContext';
import OrderedRequirementCards from '../shared/OrderedRequirementCards';
import StoryExampleLinks, { type StoryExampleLink } from '../shared/StoryExampleLinks';
import { contentProjectionKey, reviewPolicyAssignment, reviewPresentationKey, signingPreviewPath } from '../shared/submissionRequirements';
import { reviewBlockConditions } from '../validation/reviewValidationRows';

const sharedScope = { projectState: 'All', libraryTemplate: 'all' };
const expressScope = { projectState: 'All', libraryTemplate: 'express' };
const alsoInApproval = express.records.find(record => record.id === 'express-payment-collection')!;
const reviewPath = 'review-and-consent-path';
const paymentIntakePath = 'payment-intake-path';
const paymentFormPath = 'payment-entry-and-validation';
const signingPath = 'sign-and-submit-path';
const receiptPath = 'receipt-after-submission';
const paths = [reviewPath, paymentIntakePath, paymentFormPath, signingPath, receiptPath];
const examples: Record<string, readonly StoryExampleLink[]> = {
  [reviewPath]: [
    ['pages-review-whole-page--empty', 'Review and required consent'],
    ['pages-review-whole-page--member-and-spouse', 'Separate adult acknowledgements'],
    ['pages-review-whole-page--missing-applicant-type', 'Consent awaiting applicant type'],
    ['pages-review-whole-page--dividend-election', 'Assigned legal fields'],
    ['pages-review-whole-page--important-notice-new-mexico', 'Jurisdiction-specific notice viewer'],
    ['pages-review-whole-page--advisor-edit-request', 'Return to the advisor for edits'],
    ['pages-review-whole-page--locked-after-review', 'Review after the save'],
  ],
  [signingPath]: [
    ['pages-esign-whole-page--site-assigned-screen', 'Prototype stand-in image'],
  ],
  [receiptPath]: [
    ['pages-receipt-whole-page--received', 'Conditionally approved'],
    ['pages-receipt-whole-page--referred', 'Referred for review'],
    ['pages-receipt-whole-page--unable-to-offer', 'Unable to offer'],
    ['pages-receipt-whole-page--service-unavailable', 'Explicit database unavailable outcome'],
    ['pages-receipt-whole-page--missing-result', 'Missing outcome recovery'],
    ['pages-receipt-whole-page--no-payment-information', 'Receipt without active payment'],
    ['pages-receipt-whole-page--express-next-steps', 'Express after submission'],
  ],
};
const { pageDefaults, configurationBindings, sitePrototypeHandoffs } = freshStartSource();
const { pageRequirements } = libraryLabels;
const authorizationLabels: Record<NonNullable<ReviewPolicy['authorization']>['when'], string> = {
  'underwriting-flag': 'Product-based underwriting flag',
  'participating-health-questions': 'Participating Health questions',
  'health-questions-or-underwriting': 'Participating Health questions or configured underwriting types',
};
export default function SubmissionLibrary({ siteKey }: { siteKey: string }) {
  const catalog = useLibraryCatalog();
  const { data, library, settings } = useMemo(() => {
    const { data } = compileLibraryCatalog(catalog, siteKey);
    return {
      data,
      library: siteKey === 'all' ? undefined : resolveCompiledPrototypeLibrary(data, siteKey, catalog.revision),
      settings: configurationRows(catalog, siteKey),
    };
  }, [catalog, siteKey]);
  const names = useMemo(() => new Map(confirmedRequirementBehaviors().map(rule => [rule.id, rule.name])), []);
  const current = library?.site.configuration;
  const { policy, source } = reviewPolicyAssignment(data, library?.site);
  const reviewSource = libraryImplementation(source ?? undefined, 'Global Review policy');
  const handoff = validatePrototypeHandoffs(library?.settings.prototypeHandoffs ?? handoffDefaults).docusign;
  const handoffSource = sitePrototypeHandoffs[siteKey]?.docusign
    ? `Site assignment · requirements/sites/${siteKey}/configurations/prototype-handoffs.json` : 'Global preview settings';
  const paymentMode = current?.pages.find(page => page.key === 'payment')?.requirement ?? pageDefaults.pages.payment.requirement;
  const sourceForContent = (key: string) => libraryImplementation(current?.content.find(row => row.key === contentProjectionKey(key))?.provenance.at(-1)?.sourceReference ?? undefined, 'Global content');
  const notes = validatePageNotes(current?.content.find(row => row.key === 'payment.notes')?.value ?? paymentDefaults['payment.notes']);
  const productName = (key: string) => library?.products.find(product => product.id === key)?.name ?? data.products.find(product => product.key === key)?.definition.name ?? key;
  const applicantLabel = (value: string) => libraryApplicantLabel(value) ?? humanize(value);
  const reviewRule = (id: string, label: string) => <LibraryLink domain="rules" filters={{ q: id, ...sharedScope }}>{label}</LibraryLink>;
  const products = library && orderCoveragePresentation(library.products, library.client.coverages).products.flatMap(product => {
    const journey = resolveCoverageJourneyPolicy(library.site, product.id);
    return journey ? [{ product, collects: journey.payment.collection !== 'none', ...productPayment(journey, library.fieldSurfaces) }] : [];
  });
  const paymentModeSetting = settings.find(row => row.key === 'pages.requirements.payment');
  const paymentSettings: RequirementSetting[] = [{
    key: 'mode', label: <LibraryLink domain="configurations" filters={{ view: 'portal', q: 'pages.requirements.payment', ...sharedScope }}>Collection mode</LibraryLink>,
    value: paymentModeSetting?.effectiveValue ?? pageRequirements[paymentMode as keyof typeof pageRequirements], source: paymentModeSetting?.valueSource ?? 'Global page default',
  }, ...paymentDefinitions.configurations.map(definition => {
    const path = configurationBindings[definition.id];
    const setting = settings.find(row => row.path === path);
    return {
      key: definition.id, label: <LibraryLink domain="configurations" filters={{ view: 'portal', q: path, ...sharedScope }}>{definition.name}</LibraryLink>,
      value: setting?.effectiveValue ?? (definition.default ? 'Yes' : 'No'), source: setting?.valueSource ?? 'Global default',
    };
  }), {
    key: 'notes', label: <LibraryLink domain="content" filters={{ usedInPage: 'payment', q: 'payment.notes', ...sharedScope }}>Payment notes</LibraryLink>,
    value: notes.length ? <Stack spacing={0.5}>{notes.map(note => <Typography key={note.id} variant="body2">
      {note.productKeys.length ? note.productKeys.map(productName).join(', ') : 'All collecting products'} · {note.text}
    </Typography>)}</Stack> : 'None assigned',
    source: sourceForContent('payment.notes'),
  }];
  const legalDisplay = settings.find(row => row.key === reviewPresentationKey);
  const reviewSettings: RequirementSetting[] = [{
    key: reviewPresentationKey,
    label: <LibraryLink domain="configurations" filters={{ view: 'portal', q: reviewPresentationKey }}>Legal section presentation</LibraryLink>,
    value: legalDisplay?.effectiveValue ?? legalDisplay?.values,
    source: legalDisplay?.valueSource ?? 'Global Review page definition',
  }, {
    key: 'authorization', label: reviewRule('review-jurisdiction-and-consent', 'Medical authorization'),
    value: policy?.authorization ? <Stack spacing={0.5}>
      <Typography variant="body2">{authorizationLabels[policy.authorization.when]}{policy.authorization.underwritingTypes?.length ? ` · ${policy.authorization.underwritingTypes.join(', ')}` : ''}</Typography>
      {policy.authorization.wording?.variants.map(variant => <Typography variant="body2" key={variant.jurisdictions.join('/')}>
        Jurisdiction wording · {variant.jurisdictions.join(', ')}{variant.underwritingTypes?.length ? ` · ${variant.underwritingTypes.join(', ')}` : ''}
      </Typography>)}
      {policy.authorization.when !== 'underwriting-flag' && <Typography variant="body2">Participating pages · {policy.authorization.pageIds.map(humanize).join(', ')}</Typography>}
      {policy.authorization.wording?.processingVariants?.map(variant => <Typography key={variant.when} variant="body2">Processing wording · {humanize(variant.when)}</Typography>)}
    </Stack> : 'No conditional authorization policy assigned',
    source: reviewSource,
  }, {
    key: 'consent', label: reviewRule('review-next-checks', 'Consent conditions'),
    value: policy?.consent ? <Stack spacing={0.5}>
      {policy.consent.underwrittenWhenUnderwritingFlag && <Typography variant="body2">Product-based underwriting flag</Typography>}
      {policy.consent.underwrittenWhenHealthQuestions && <Typography variant="body2">Participating Health questions</Typography>}
      {!!policy.consent.underwrittenWhenUnderwritingTypes?.length && <Typography variant="body2">{policy.consent.underwrittenWhenUnderwritingTypes.join(', ')}</Typography>}
      {policy.consent.underwrittenWhen.map(row => <Typography variant="body2" key={row.productKey}>{productName(row.productKey)} · {row.applicants.map(applicantLabel).join(', ')}</Typography>)}
      {policy.consent.variants?.map(row => <Typography variant="body2" key={row.jurisdictions.join('/')}>{row.jurisdictions.join(', ')} · {row.underwritingTypes.join(', ')}</Typography>)}
      {policy.consent.otherOpening && <Typography variant="body2">
        Applicant type uses {humanize(policy.consent.otherOpening.fieldId)} · Accepted answers {policy.consent.otherOpening.acceptedAnswers.map(humanize).join(', ')}
      </Typography>}
    </Stack> : 'No consent policy assigned',
    source: reviewSource,
  }, {
    key: 'fraud', label: reviewRule('review-jurisdiction-and-consent', 'Fraud notice'),
    value: policy?.fraud.overrideText || (policy ? <ExpandableCell label="Show jurisdiction wording" details={<Stack spacing={0.5}>
      {Object.entries(policy.fraud.byJurisdiction).map(([jurisdiction, text]) => <Typography variant="body2" key={jurisdiction}>{jurisdiction} · {text}</Typography>)}
      <Typography variant="body2">NY Life-only shows the notice when an accident rider or configured product exception applies.</Typography>
    </Stack>}>
      <Typography variant="body2">Default · {policy.fraud.defaultText}</Typography>
      <Typography variant="caption">Jurisdiction-specific wording · {Object.keys(policy.fraud.byJurisdiction).join(', ')}</Typography>
    </ExpandableCell> : 'No fraud policy assigned'),
    source: reviewSource,
  }, {
    key: 'document-links', label: reviewRule('review-important-notice-viewer', 'Legal document links'),
    value: policy?.documentLinks?.length ? <Stack spacing={0.5}>{policy.documentLinks.map(link =>
      <Typography variant="body2" key={`${link.section}:${link.document}`}>{link.text} · {humanize(link.section)}</Typography>)}</Stack> : 'No document links assigned',
    source: reviewSource,
  }, {
    key: 'notice', label: reviewRule('review-important-notice-viewer', 'Important Notice destinations'),
    value: policy?.importantNotice ? <Stack spacing={0.5}>
      <Typography variant="body2">Default · {humanize(policy.importantNotice.defaultDocument)}</Typography>
      {Object.entries(policy.importantNotice.byJurisdiction).map(([jurisdiction, key]) =>
        <Typography variant="body2" key={jurisdiction}>{jurisdiction} · {humanize(key)}</Typography>)}
    </Stack> : policy?.importantNotice === null ? 'Destination pending' : 'No destination assigned',
    source: reviewSource,
  }, {
    key: 'blocks', label: <LibraryLink domain="content" filters={{ usedInPage: 'review', ...sharedScope }}>Assigned legal blocks</LibraryLink>,
    value: policy?.blocks.length ? <Stack spacing={0.75}>{policy.blocks.map(block => <Box key={block.key}>
      <Typography variant="body2">{block.title} · {humanize(block.placement ?? 'read-and-sign')}</Typography>
      {block.when && <Typography variant="caption">{reviewBlockConditions(block, productName,
        key => library?.associationContext.associations.find(association => association.id === key)?.name ?? key)}</Typography>}
    </Box>)}</Stack> : 'None assigned',
    source: reviewSource,
  }];
  const receiptContent = library?.content.receipt;
  const receiptSettings: RequirementSetting[] = [{
    key: 'email', label: <LibraryLink domain="emails" filters={{ q: 'Receipt', ...sharedScope }}>Confirmation email example</LibraryLink>,
    value: receiptContent?.email.subject ?? receiptDefaults['receipt.email.subject'],
    source: sourceForContent('receipt.email.subject'),
  }, {
    key: 'medical-note', label: reviewRule('receipt-underwriting-next-steps', 'Medical-review notice'),
    value: receiptContent ? (receiptContent.underwritingNote.text.trim() ? receiptContent.underwritingNote.title : 'No notice configured') : receiptDefaults['receipt.underwriting-note'].title,
    source: sourceForContent('receipt.underwriting-note'),
  }, {
    key: 'payment-notice', label: reviewRule('receipt-payment-notice-applicability', 'Payment notice'),
    value: (receiptContent ? receiptContent.paymentNotice : receiptDefaults['receipt.payment-notice'])?.trim() || 'No notice configured',
    source: sourceForContent('receipt.payment-notice'),
  }, {
    key: 'tracking', label: <LibraryLink domain="flows" filters={{ flow: 'express', ...expressScope }}>Express tracking</LibraryLink>,
    value: futurePortalsEnabled ? 'Tracking is available through the applicant workspace in this build.' : 'This build shows the Express next steps. Tracking is available when the applicant workspace is enabled.',
    source: 'Express template and applicant workspace availability',
  }];
  const signingSettings = [{
    key: signingPreviewPath, label: <LibraryLink domain="configurations" filters={{ view: 'portal', q: signingPreviewPath }}>Signing preview screens</LibraryLink>,
    value: handoff.map(screen => `${screen.alt} · ${screen.src ? 'Configured image' : 'Placeholder'}`).join('\n'),
    source: handoffSource,
  }];

  const pageDetails = {
    [reviewPath]: { page: 'review', name: 'Review', rows: reviewSettings },
    [paymentIntakePath]: { page: 'payment', name: 'Payment', rows: paymentSettings },
    [signingPath]: { page: 'docusign', name: 'DocuSign', rows: signingSettings },
    [receiptPath]: { page: 'receipt', name: 'Receipt', rows: receiptSettings },
  } as const;

  return <Stack component="section" spacing={2} aria-labelledby="submission-paths">
    <Typography component="h2" id="submission-paths" variant="h6">Review, Payment, DocuSign and Receipt paths</Typography>
    <Stack direction="row" useFlexGap gap={2} flexWrap="wrap" sx={{ typography: 'body2' }}>
      <LibraryLink domain="rules" filters={{ view: 'health-underwriting' }}>Participating Health pages</LibraryLink>
      <LibraryLink domain="rules" filters={{ view: 'form-transitions' }}>Form transitions and saving</LibraryLink>
    </Stack>
    <OrderedRequirementCards ids={paths} details={id => {
      const item = pageDetails[id as keyof typeof pageDetails];
      if (id === paymentFormPath) return <>
        <Stack direction="row" useFlexGap gap={2} flexWrap="wrap" sx={{ typography: 'body2' }}>
          <LibraryLink domain="validation" filters={{ view: 'fields', pages: 'payment' }}>Payment field checks</LibraryLink>
          <LibraryLink domain="validation" filters={{ view: 'pages', pages: 'payment' }}>Payment page checks</LibraryLink>
        </Stack>
        <CollectionStoryExamples page="payment" stage="entry" />
      </>;
      if (!item) return null;
      return <>
        <EffectiveRequirementSettings page={item.name} selected={!!library} rows={item.rows} />
        {id === paymentIntakePath && products && <Box component="details">
          <Box component="summary" sx={{ cursor: 'pointer', color: 'primary.main', fontWeight: 600 }}>Effective payment by product</Box>
          <Typography variant="body2">{paymentMode === 'none'
            ? 'The Site disables Payment for all products.'
            : products.some(row => row.collects)
              ? 'Payment opens only when an elected product collects. Optional collection also requires opt-in before payment details are shown.'
              : 'The assigned products collect no payment details. Intake skips Payment and Express setup is unavailable.'}</Typography>
          <TableContainer>
            <Table size="small" aria-label="Effective payment by product" sx={{ '& td, & th': { verticalAlign: 'top', whiteSpace: 'pre-line' } }}>
              <TableHead><TableRow><TableCell>Product</TableCell><TableCell>Collection and methods</TableCell><TableCell>Frequencies</TableCell><TableCell>Billing</TableCell></TableRow></TableHead>
              <TableBody>{products.map(row => <TableRow key={row.product.id}>
                <TableCell component="th" scope="row"><LibraryLink domain="coverage" filters={{ product: row.product.id, ...sharedScope }}>{row.product.name}</LibraryLink></TableCell>
                <TableCell>{row.paymentMethods}</TableCell><TableCell>{row.paymentFrequencies}</TableCell><TableCell>{row.billing}</TableCell>
              </TableRow>)}</TableBody>
            </Table>
          </TableContainer>
        </Box>}
        <Stack direction="row" useFlexGap gap={2} flexWrap="wrap" sx={{ typography: 'body2' }}>
          <LibraryLink domain="validation" filters={{ view: 'pages', pages: item.page, ...(id === paymentIntakePath ? sharedScope : {}) }}>
            {id === signingPath || id === receiptPath ? `${item.name} workflow checks` : `${item.name} validations`}
          </LibraryLink>
          {id === reviewPath && <LibraryLink domain="validation" filters={{ view: 'fields', pages: 'review' }}>Review acknowledgement and legal fields</LibraryLink>}
          {id === signingPath && <LibraryLink domain="rules" filters={{ q: 'signing-evidence-integrity' }}>Provider signing evidence requirement</LibraryLink>}
          {id === receiptPath && <LibraryLink domain="content" filters={{ usedInPage: 'receipt', ...sharedScope }}>Receipt content and Site values</LibraryLink>}
          {library && id !== paymentIntakePath && <LibraryLink domain="pages" filters={{ table: 'pages', q: item.page, ...sharedScope }}>Selected Site page and preview</LibraryLink>}
        </Stack>
        {id === paymentIntakePath && <>
          {library && <LibraryLink domain="pages" filters={{ table: 'pages', q: 'payment', ...sharedScope }}>Selected Site page and intake preview</LibraryLink>}
          <CollectionStoryExamples page="payment" stage="intake" />
        </>}
        <StoryExampleLinks stories={examples[id]} />
      </>;
    }} />
    <Box component="section" aria-labelledby="express-payment-path">
      <Typography id="express-payment-path" component="h3" variant="subtitle1" fontWeight={700}>Express Payment after approval</Typography>
      <Box component="ol" sx={{ pl: 3 }}>
        {alsoInApproval.steps?.map(step => <Typography key={typeof step === 'string' ? step : step.reference} component="li" variant="body2">
          {typeof step === 'string' ? step : <LibraryLink domain="rules" filters={{ q: step.reference, ...expressScope }}>{names.get(step.reference)}</LibraryLink>}
        </Typography>)}
      </Box>
      <Stack direction="row" gap={2} flexWrap="wrap" sx={{ typography: 'body2' }}>
        <LibraryLink domain="pages" filters={{ table: 'express-records', q: alsoInApproval.id, ...expressScope }}>{alsoInApproval.name}</LibraryLink>
        <LibraryLink domain="validation" filters={{ view: 'pages', pages: 'payment', ...expressScope }}>Post-approval validations</LibraryLink>
        <LibraryLink domain="flows" filters={{ flow: 'express', ...expressScope }}>Express application and review</LibraryLink>
      </Stack>
      <CollectionStoryExamples page="payment" stage="approval" />
    </Box>
  </Stack>;
}
