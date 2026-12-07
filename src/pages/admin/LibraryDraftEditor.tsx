import DerivedBenefitEditor from './DerivedBenefitEditor';
import LibraryCompositionEditor from './LibraryCompositionEditor';
import SiteBuildReview from './SiteBuildReview';
import DraftPageSettings from './DraftPageSettings';
import DraftProductEligibility from './DraftProductEligibility';
import DraftFieldPreview from './DraftFieldPreview';
import { editDraftLibraryValue } from '../../domain/libraryDraft';
import { getCoverageAmountChoices } from "../../utils/coverageAmounts";
import { importRateTable } from "../../domain/rateTableImport";
import { resolvePrototypeLibrary } from "../../domain/prototypeLibrary";
import { resolveCoverageJourneyPolicy } from "../../domain/coverageJourneyPolicy";
import { mockRequest, type MockQuote, type MockPayment } from "../../mock/client";
import { useState } from "react";
import { Alert, Box, Button, FormControlLabel, MenuItem, Paper, Stack, Switch, Tabs, Tab, TextField, Typography } from "@mui/material";
import { editDraftRiders, editDraftBilling, editDraftField, editDraftRates, type LibraryDraft } from "../../domain/libraryDraft";
import { resolveRatePresentation, defaultRatePresentation, type ReferenceRateTable } from "../../domain/ratePresentation";
import ReferenceRateTableLink from "../../components/coverage/ReferenceRateTableLink";

export default function LibraryDraftEditor({ draft, browserDraft = false, onSave, onViewChange }: { draft: LibraryDraft; browserDraft?: boolean; onViewChange?: (view: 'configure' | 'review') => void; onSave: (draft: LibraryDraft) => Promise<LibraryDraft> }) {
  const [working, setWorking] = useState(() => ({ draft, prototype: resolvePrototypeLibrary(draft.data, draft.siteKey, draft.baseRevision) }));
  const [mode, setMode] = useState('configure');
  const [area, setArea] = useState('pages');
  const [pageKey, setPageKey] = useState(draft.data.sitePages.find(p => p.siteKey === draft.siteKey)?.pageKey ?? "eligibility");
  const [saved, setSaved] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [valueId, setValueId] = useState('');
  const [valueJson, setValueJson] = useState('');
  const [valueTable, setValueTable] = useState<'configurationValues' | 'contentValues'>('configurationValues');
  const [selectedProduct, setSelectedProduct] = useState("");
  const [error, setError] = useState(""); const [saving, setSaving] = useState(false);
  const [mockQuote, setMockQuote] = useState<MockQuote | null>(null), [mockPayment, setMockPayment] = useState<MockPayment | null>(null);
  const [quoteAmount, setQuoteAmount] = useState(100000);
  const [rateTarget, setRateTarget] = useState("product");
  const [referenceKind, setReferenceKind] = useState<"pdf" | "image" | "xml" | "link">("pdf");
  const [importing, setImporting] = useState(false);
  const [importNote, setImportNote] = useState("");
  const [tableUrl, setTableUrl] = useState("");
  const { draft: current, prototype } = working;
  const requiresResave = !!current.mockTransport?.requiresResave;
  const site = prototype.site;
  const page = site.configuration.pages.find(p => p.key === pageKey);
  const fields = page?.fields.filter(f => f.included) ?? [];
  const fieldOverrides = pageKey === 'membership' ? fields.filter(field => field.key !== 'membership' && field.key !== 'member-id') : fields;
  const product = site.products.find(row => row.productKey === selectedProduct) ?? site.products[0];
  const productKey = product?.productKey;
  const journey = productKey ? resolveCoverageJourneyPolicy(site, productKey) : null;
  const rate = productKey ? resolveRatePresentation(site, productKey) : null;
  const policy = site.configuration.ratePresentationPolicies[0]?.value ?? defaultRatePresentation;
  const ratePolicy = policy as typeof defaultRatePresentation;
  const riders = prototype.products.find(p => p.id === productKey)?.riders ?? [];
  const setReference = (table: ReferenceRateTable | null) => rateTarget === "product" ? editDraftRates(current, ratePolicy, productKey, table) : editDraftRiders(current, productKey, riders.map(r => r.id === rateTarget ? { ...r, referenceRateTable: table ?? undefined } : r));
  const update = (fn: () => LibraryDraft) => {
    if (saving) return;
    try {
      const next = fn();
      setWorking({ draft: next, prototype: resolvePrototypeLibrary(next.data, next.siteKey, next.baseRevision) });
      setDirty(true);
      setSaved(false);
      setError('');
    } catch (error) { setError(error instanceof Error ? error.message : String(error)); }
  };
  const save = async () => {
    setSaving(true);
    try {
      const savedDraft = await onSave(current);
      setWorking({ draft: savedDraft, prototype });
      setSaved(true);
      setDirty(false);
      setError('');
    } catch (error) { setError(error instanceof Error ? error.message : String(error)); }
    finally { setSaving(false); }
  };
  return <Stack spacing={2}>
    <Typography variant="h6">{site.name.value} · Library prototype configuration</Typography>
    <Alert severity="info">{browserDraft ? 'Save your edits, then open View coverage or View site to review the saved draft.' : 'Save your edits to update this Site’s working draft. Open View coverage or View site to review the saved revision.'}</Alert>
    {requiresResave && <Alert severity="info">Save this draft with its current Site identity before running a new review.</Alert>}
    {saved && <Alert severity="success">Draft saved. Reload the matching prototype to apply this revision.</Alert>}
    {error && <Alert severity="error">{error}</Alert>}
    <Tabs value={mode} onChange={(_, value) => { setMode(value); onViewChange?.(value); }} aria-label="Site build workflow"><Tab value="configure" label="Build / Library editing" /><Tab value="review" label={browserDraft ? "Site review" : "Site review / Launch"} /></Tabs>
    <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
      {mode === 'configure' && area === 'pages' && <TextField select label="Page" value={pageKey} onChange={e => setPageKey(e.target.value)} sx={{ minWidth: 220 }}>
        {site.configuration.pages.filter(p => current.data.pages.find(row => row.key === p.key)?.definition.type !== 'internal').map(p => <MenuItem key={p.key} value={p.key}>{current.data.pages.find(row => row.key === p.key)?.definition.displayName ?? p.key}</MenuItem>)}
      </TextField>}
      <Button disabled={saving || (!dirty && !requiresResave)} variant="contained" onClick={() => void save()}>{saving ? 'Saving draft…' : 'Save draft'}</Button>
    </Stack>
    {mode === 'configure' && <Stack spacing={2} inert={saving || undefined}>
      <Tabs value={area} onChange={(_, value) => setArea(value)} aria-label="Site configuration" variant="scrollable">
        <Tab value="pages" label="Pages and fields" /><Tab value="products" label="Products and rates" /><Tab value="advanced" label="Advanced values" />
      </Tabs>
      {area === 'pages' && <>
        <LibraryCompositionEditor draft={current} update={update} area="pages" pageKey={pageKey} />
        {page && <DraftPageSettings key={pageKey} draft={current} update={update} page={page} />}
        {fields.length > 0 && <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", lg: "1fr 1fr" }, gap: 2 }}>
          <Paper variant="outlined" sx={{ p: 2 }}><Stack spacing={2}><Typography variant="h6">Field overrides</Typography>
        {fieldOverrides.map(f => <Stack key={f.key} spacing={1}><TextField label={`Label · ${f.key}`} key={f.definition.label} defaultValue={f.definition.label ?? f.key} onBlur={e => { if (e.target.value !== f.definition.label) update(() => editDraftField(current, pageKey, f.key, { label: e.target.value })); }} /><FormControlLabel label="Required" control={<Switch checked={!!f.definition.required} onChange={(_, required) => update(() => editDraftField(current, pageKey, f.key, { required }))} />} /></Stack>)}
          </Stack></Paper>
          <DraftFieldPreview key={pageKey} fields={fields.map(field => field.definition)} conditions={site.configuration.conditions.map(row => row.value.definition)} />
        </Box>}
      </>}
      {area === 'products' && <>
        <LibraryCompositionEditor draft={current} update={update} area="products" />
        {product && <>
          <TextField select label="Product to configure" value={productKey} onChange={event => { setSelectedProduct(event.target.value); setRateTarget('product'); }}>
            {site.products.map(row => <MenuItem key={row.productKey} value={row.productKey}>{prototype.products.find(option => option.id === row.productKey)?.name ?? row.productKey}</MenuItem>)}
          </TextField>
          <DraftProductEligibility key={productKey} draft={current} product={product} update={update} />
          <DerivedBenefitEditor key={`benefit-${product.productKey}`} draft={current} update={update} site={site} productKey={product.productKey} />
        </>}
        <Paper variant="outlined" sx={{ p: 2 }}><Stack spacing={2}>
        {productKey && <><Typography variant="subtitle1">Rates and reference table</Typography>{(["praseConfigured", "quoteToolEnabled", "coverageQuoteEnabled"] as const).map(key => <FormControlLabel key={key} label={{ praseConfigured: "Rates configured in PRASE", quoteToolEnabled: "Homepage quote tool", coverageQuoteEnabled: "Coverage estimates" }[key]} control={<Switch checked={ratePolicy[key]} onChange={(_, checked) => update(() => editDraftRates(current, { ...ratePolicy, [key]: checked }, productKey, rate?.referenceTable ?? null))} />} />)}
          {journey && <><Typography variant="subtitle1">Billing</Typography><TextField label="Annual credit" type="number" value={journey.billing.annualCredit} onChange={e => update(() => editDraftBilling(current, productKey, { ...journey.billing, annualCredit: Number(e.target.value) }))} /><TextField label="Bill me fee per collection" type="number" value={journey.billing.feePerCollection["bill-me"]} onChange={e => update(() => editDraftBilling(current, productKey, { ...journey.billing, feePerCollection: { ...journey.billing.feePerCollection, "bill-me": Number(e.target.value) } }))} /></>}
          <Typography variant="subtitle1">Optional benefits / dependent elections</Typography>
          {riders.map(rider => <Stack key={rider.id} spacing={1}><TextField label={`Benefit label · ${rider.id}`} value={rider.name} onChange={e => update(() => editDraftRiders(current, productKey, riders.map(r => r.id === rider.id ? { ...r, name: e.target.value } : r)))} /><TextField select label={`Beneficiary · ${rider.id}`} value={rider.dependentApplicant ?? "base"} onChange={e => update(() => editDraftRiders(current, productKey, riders.map(r => r.id === rider.id ? { ...r, dependentApplicant: e.target.value === "base" ? undefined : e.target.value as "spouse" | "child" } : r)))}><MenuItem value="base">Base applicant</MenuItem><MenuItem value="spouse">Spouse attached benefit</MenuItem><MenuItem value="child">Child attached benefit</MenuItem></TextField><TextField label={`Benefit description · ${rider.id}`} multiline value={rider.description} onChange={e => update(() => editDraftRiders(current, productKey, riders.map(r => r.id === rider.id ? { ...r, description: e.target.value } : r)))} />{rider.hasAmount && <><TextField label={`Amount choices · ${rider.id}`} defaultValue={getCoverageAmountChoices(rider, "member").join(", ")} onBlur={e => update(() => editDraftRiders(current, productKey, riders.map(r => r.id === rider.id ? { ...r, coverageAmounts: [{ scope: { applicantType: "member" }, selections: [{ type: "amountList", values: e.target.value.split(",").map(v => Number(v.trim())) }] }] } : r)))} helperText="Comma-separated positive amounts" /><TextField label={`Default amount · ${rider.id}`} type="number" value={rider.defaultAmount ?? ""} onChange={e => update(() => editDraftRiders(current, productKey, riders.map(r => r.id === rider.id ? { ...r, defaultAmount: Number(e.target.value) } : r)))} /></>}<FormControlLabel label="Included benefit" control={<Switch checked={!!rider.included} onChange={(_, checked) => update(() => editDraftRiders(current, productKey, riders.map(r => r.id === rider.id ? { ...r, included: checked } : r)))} />} /><FormControlLabel label="Display as attached product" control={<Switch checked={!!rider.displayAsProduct} onChange={(_, checked) => update(() => editDraftRiders(current, productKey, riders.map(r => r.id === rider.id ? { ...r, displayAsProduct: checked } : r)))} />} /><FormControlLabel label="Selected by default when eligible" control={<Switch checked={!!rider.defaultSelected || !!rider.included} disabled={rider.included} onChange={(_, checked) => update(() => editDraftRiders(current, productKey, riders.map(r => r.id === rider.id ? { ...r, defaultSelected: checked } : r)))} />} /></Stack>)}
          <TextField select label="Reference table target" value={rateTarget} onChange={e => setRateTarget(e.target.value)}><MenuItem value="product">Base product</MenuItem>{riders.map(r => <MenuItem key={r.id} value={r.id}>{r.name}</MenuItem>)}</TextField>
          <TextField select label="Reference source type" value={referenceKind} onChange={e => setReferenceKind(e.target.value as typeof referenceKind)}>{(["pdf","image","xml","link"] as const).map(kind => <MenuItem key={kind} value={kind}>{kind}</MenuItem>)}</TextField>
          <TextField label="Reference source URL" value={tableUrl} onChange={e => setTableUrl(e.target.value)} helperText="HTTPS or local asset path. Uploaded tables are previewed before you save." />
          <Button onClick={() => update(() => setReference(tableUrl ? { version: 1, kind: referenceKind, title: "Reference rate table", url: tableUrl } : null))}>Set / remove reference table</Button>
          <Button component="label" disabled={importing}>{importing ? "Extracting reference table…" : "Upload rate table"}<input hidden type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.xml,.csv,.tsv,.html,.json" onChange={async e => { const file = e.target.files?.[0]; e.target.value = ""; if (!file) return; setImporting(true); try { const result = await importRateTable(file); update(() => setReference(result.table)); setImportNote(result.warning); } catch (error) { setError(error instanceof Error ? error.message : String(error)); } finally { setImporting(false); } }} /></Button>
          {importNote && <Alert severity="info">{importNote}</Alert>}
          {rateTarget === "product" && rate?.referenceTable && <ReferenceRateTableLink table={rate.referenceTable} />}
          {rateTarget !== "product" && riders.find(r => r.id === rateTarget)?.referenceRateTable && <ReferenceRateTableLink table={riders.find(r => r.id === rateTarget)!.referenceRateTable!} />}</>}
        </Stack></Paper>
    {mode === 'configure' && import.meta.env.VITE_MOCK_PLATFORM_ENABLED && <Paper variant="outlined" sx={{ p: 2 }}><Stack spacing={1}>
      <Typography variant="h6">PRASE / payment integration test</Typography>
      <TextField label="Test coverage amount" type="number" value={quoteAmount} onChange={e => { setQuoteAmount(Number(e.target.value)); setMockQuote(null); setMockPayment(null); }} />
      <Button disabled={browserDraft || !rate?.praseConfigured || !productKey} onClick={() => void mockRequest<MockQuote>("/rates/quote", { siteKey: current.siteKey, productKey, amount: quoteAmount, frequency: "monthly" }).then(q => { setMockQuote(q); setMockPayment(null); setError(""); }).catch(e => setError(e.message))}>Request estimate</Button>
      {mockQuote && <><Typography>Estimate: ${(mockQuote.premiumCents / 100).toFixed(2)} / {mockQuote.frequency}</Typography><Stack direction="row" spacing={1}>{(["mock-approved", "mock-declined"] as const).map(paymentToken => <Button key={paymentToken} onClick={() => void mockRequest<MockPayment>("/payments/authorize", { quoteId: mockQuote.quoteId, paymentToken, idempotencyKey: crypto.randomUUID() }).then(setMockPayment).catch(e => setError(e.message))}>{paymentToken === "mock-approved" ? "Test approved payment" : "Test declined payment"}</Button>)}</Stack></>}
      {mockPayment && <Typography>Payment: {mockPayment.status}. No funds moved.</Typography>}
    </Stack></Paper>}
      </>}
      {area === 'advanced' && <>
        <LibraryCompositionEditor draft={current} update={update} area="advanced" />
    <Paper variant="outlined" sx={{ p: 2 }}><Stack spacing={2}>
      <Typography variant="h6">Structured Site values</Typography>
      <Typography variant="body2">Review or edit structured records for this draft, including fields whose policies use tables instead of simple options.</Typography>
      <TextField select label="Library domain" value={valueTable} onChange={e => { setValueTable(e.target.value as typeof valueTable); setValueId(''); setValueJson(''); }}><MenuItem value="configurationValues">Configuration / rules / derived values</MenuItem><MenuItem value="contentValues">Page content</MenuItem></TextField>
      <TextField select label="Stored Site value" value={valueId} onChange={e => { setValueId(e.target.value); setValueJson(JSON.stringify(current.data[valueTable].find(r => r.id === e.target.value)?.value, null, 2)); }}>{current.data[valueTable].filter(r => r.scope === 'site' && r.siteKey === current.siteKey).map(row => <MenuItem key={row.id} value={row.id}>{'configurationKey' in row ? row.configurationKey : row.contentKey}</MenuItem>)}</TextField>
      {valueId && <><TextField multiline minRows={4} maxRows={14} label="Structured Library value (JSON)" value={valueJson} onChange={e => setValueJson(e.target.value)} /><Button onClick={() => update(() => editDraftLibraryValue(current, valueTable, valueId, JSON.parse(valueJson)))}>Apply and validate value</Button></>}
    </Stack></Paper>
        <Typography variant="caption" sx={{ overflowWrap: 'anywhere' }}>Base: {current.baseRevision} · edit {current.editVersion}</Typography>
      </>}
    </Stack>}
    {mode === 'review' && browserDraft && <Typography>Open View coverage or View site in the Sites in progress table to review the saved draft.</Typography>}
    {mode === 'review' && !browserDraft && import.meta.env.VITE_MOCK_PLATFORM_ENABLED && <SiteBuildReview key={`${current.siteKey}-${current.mockTransport?.version}-${current.editVersion}`} draft={current} dirty={dirty || requiresResave} />}
  </Stack>;
}
