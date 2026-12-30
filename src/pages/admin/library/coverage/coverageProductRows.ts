import library from "../../../../../requirements/global/admin/library.json";
import { resolveAssociationAmounts } from "../../../../domain/associationAmountPolicy";
import { inspectSiteAggregates } from "../../../../domain/aggregateInspection";
import type { CoverageAmountSelection, CoverageDefinition } from "../../../../domain/coverage";
import { resolveCoverageJourneyPolicy, type CoverageJourneyPolicy, type IdentifierRoles, type MappingDimensions } from "../../../../domain/coverageJourneyPolicy";
import { getRiderOnlyOptions } from "../../../../domain/coverageRiderOnly";
import { isSelectionPolicy } from "../../../../domain/coverageSelectionPolicy";
import { requirementCoverageMinimumAmounts } from "../../../../domain/requirementCoveragePolicy";
import { coverageMinimumAmount } from "../../../../domain/coverageMinimumAmount";
import { getCoverageAmountControl, orderCoveragePresentation, singleCoverageAmount } from "../../../../domain/coveragePresentation";
import { resolveCompiledEffectiveSite, type EffectiveSiteData } from "../../../../domain/effectiveSite";
import { getCoverageAmountAssignment, getCoverageAmountChoices } from "../../../../utils/coverageAmounts";
import { requirementCoverageControl } from "../../../../domain/requirementFields";
import { resolveRatePresentation } from "../../../../domain/ratePresentation";
import { buildPrototypeClient } from "../../../../domain/prototypeConfigurationProjection";
import { buildPrototypeAmounts, buildPrototypeProduct } from "../../../../domain/prototypeProductProjection";
import { formatProductIdentifiers } from "../../../../utils/coverageIdentifiers";
import { formatUSD } from "../../../../utils/formatUSD";
import { defaultDetail, humanize, readableValue } from "../shared/libraryRecordColumns";
import { libraryApplicantText } from "../shared/libraryApplicants";
import { applicantDetail, applicantLabel, coverageAmountDetails, detailBlock, distinctLines, formatCoverageDetails, type CoverageDetail } from "./coverageDetails";
import { productBenefitDetails, productEligibility, productPayment, productResidency, productRiders } from "./coverageProductPolicies";

type IdentifierKind = "gNumber" | "planCode";
type CoverageProduct = Pick<CoverageDefinition, "id" | "categoryId" | "name" | "applicants"> &
  Partial<Pick<CoverageDefinition, IdentifierKind | "coverageAmounts" | "requirementPolicy" | "riders" | "brochureUrl" | "groupPolicySitus" | "definition" | "description" | "descriptionNotice" | "coverageNote" | "applicantNotes" | "productWarning" | "productContent">> & { code?: string | null };
const roleLabels = library.identifierRoles satisfies Record<keyof IdentifierRoles, string>;
const conditionLabels = library.identifierConditions;
const list = new Intl.ListFormat("en-US", { style: "long", type: "conjunction" });

function identifierApplicability(mappings: MappingDimensions[], choices: CoverageJourneyPolicy["associationChoices"]) {
  const contexts = new Map<string, {
    conditions: string[];
    applicants: Set<string>;
  }>();
  for (const { applicantKey, mode: _mode, ...dimensions } of mappings) {
    void _mode;
    const entries = (Object.entries(dimensions) as [keyof typeof conditionLabels, string][]).sort(([a], [b]) => a.localeCompare(b));
    const key = JSON.stringify(entries);
    if (!contexts.has(key)) contexts.set(key, {
      conditions: entries.map(([dimension, value]) =>
        `${conditionLabels[dimension]}: ${dimension === "associationKey" ? choices.find(choice => choice.key === value)?.label ?? value : humanize(value)}`),
      applicants: new Set(),
    });
    contexts.get(key)!.applicants.add(applicantKey);
  }
  return Array.from(contexts.values(), ({ conditions, applicants }) => ({ applicants: [...applicants], conditions }));
}

function identifierSummary(kind: IdentifierKind, identifiers: CoverageDefinition[IdentifierKind] | undefined, journey: CoverageJourneyPolicy | null) {
  if (!journey?.mappings.length) {
    const values = formatProductIdentifiers(identifiers);
    const summary = values === "—" ? "Unassigned" : values;
    return { summary, inline: summary, varies: false };
  }

  const mappingsByRoles = new Map<string, { roles: IdentifierRoles; mappings: MappingDimensions[] }>();
  for (const { identifiers, when } of journey.mappings) {
    const roles = identifiers[kind];
    const key = JSON.stringify(Object.keys(roleLabels).map(role => roles[role as keyof IdentifierRoles]));
    const variant = mappingsByRoles.get(key) ?? { roles, mappings: [] };
    variant.mappings.push(when);
    mappingsByRoles.set(key, variant);
  }
  const variants = Array.from(mappingsByRoles.values(), ({ roles, mappings }) => {
    const groups = new Map<string, (keyof IdentifierRoles)[]>();
    for (const role of Object.keys(roleLabels) as (keyof IdentifierRoles)[]) {
      const code = roles[role];
      if (code) groups.set(code, [...(groups.get(code) ?? []), role]);
    }
    return {
      codes: Array.from(groups, ([code, uses]) => ({ code, roles: uses, uses: list.format(uses.map(role => roleLabels[role])) })),
      appliesTo: identifierApplicability(mappings, journey.associationChoices),
    };
  });
  const varies = variants.length > 1 || variants.some(variant => variant.codes.length > 1 || variant.codes[0].roles.includes("portalDummy"));
  const inline = formatCoverageDetails(variants.flatMap((variant): CoverageDetail[] => {
    const codes = variant.codes.map(({ code, roles, uses }) => {
      if (variant.codes.length === 1) return roles.includes("portalDummy") ? `${code} · Also used as portal dummy` : code;
      return `${code} · ${humanize(uses)}`;
    });
    if (variants.length === 1) return codes;
    return variant.appliesTo.map(({ applicants, conditions }) => applicantDetail(applicants, ...codes, ...conditions));
  }));
  return {
    summary: [...new Set(journey.mappings.map(mapping => mapping.identifiers[kind].display))].join("\n"),
    inline,
    varies,
  };
}

function amountPolicyDetails(product: CoverageProduct): CoverageDetail[] {
  return (product.requirementPolicy ?? []).flatMap(row => {
    if (typeof row.value !== "number") return [];
    const amount = formatUSD(row.value, 0);
    if (row.configuration === "coverage-age-maximum-amount") return [applicantDetail(row.applicants, `Ages ${row.minimumAgeYears}–${row.maximumAgeYears} · Maximum ${amount}`)];
    if (row.configuration === "coverage-member-benefit-submit-minimum") return [applicantDetail(row.applicants, `When both apply, member benefit must be at least ${amount}`)];
    return [];
  });
}

function selectableAmountDetails(product: CoverageProduct) {
  return coverageAmountDetails(product.coverageAmounts?.map(assignment => {
    const minimum = coverageMinimumAmount(product.requirementPolicy, product.id, assignment.scope?.applicantType ?? "");
    const selections = assignment.selections?.flatMap((selection): CoverageAmountSelection[] => {
      if (selection.type === "optionList") return [selection];
      if (selection.type === "amountList") {
        const values = selection.values.filter(amount => amount > 0 && amount >= (minimum ?? 0));
        return values.length ? [{ ...selection, values }] : [];
      }
      const { min, max, increment } = selection;
      // Keep range steps aligned with the configured schedule when applying a minimum.
      const positiveStep = min <= 0 ? Math.floor(-min / increment) + 1 : 0;
      const minimumStep = Math.ceil(((minimum ?? 0) - min) / increment);
      const first = min + increment * Math.max(positiveStep, minimumStep);
      return first <= max ? [{ ...selection, min: first }] : [];
    });
    return { ...assignment, selections };
  }));
}

export function coverageProductRows(data: EffectiveSiteData, siteKey: string) {
  const site = siteKey === "all" ? null : resolveCompiledEffectiveSite(data, siteKey);
  const client = site && buildPrototypeClient(data, site).client;
  const products: CoverageProduct[] = site && client
    ? site.configuration.products.map(product => buildPrototypeProduct(data, site, client, product))
    : data.products.map(row => ({ ...row.definition, id: row.key, categoryId: row.categoryKey as CoverageDefinition["categoryId"] }));
  const productNames = new Map(products.map(product => [product.id, product.name]));
  const productName = (key: string) => productNames.get(key) ?? key;
  const categoryNames = new Map(data.coverageCategories.map(category => [category.key, category.definition.label]));
  const aggregates = site ? inspectSiteAggregates(site) : [];

  return orderCoveragePresentation(products, client?.coverages ?? {}).products.map(product => {
    const effective = site?.configuration.products.find(row => row.productKey === product.id);
    const selection = effective?.selectionPolicies[0]?.value;
    const childSchedule = isSelectionPolicy(selection) && selection.childSchedule;
    const selectableSchedules = (candidate: CoverageProduct) => selectableAmountDetails(childSchedule ? {
      ...candidate, coverageAmounts: candidate.coverageAmounts?.filter(assignment => assignment.scope?.applicantType !== "child"),
    } : candidate);
    const journey = site ? resolveCoverageJourneyPolicy(site, product.id) : null;
    const sharedIdentifiers = site ? [] : data.productIdentifiers.filter(row => row.scope === "global" && row.productKey === product.id);
    const identifiers = (kind: IdentifierKind) => {
      const shared = sharedIdentifiers.find(row => row.kind === kind)?.definition as CoverageDefinition[typeof kind] | undefined;
      const values = site ? product[kind] : shared;
      return identifierSummary(kind, values, journey);
    };
    const categoryKey = product.categoryId;
    const category = client?.coverages.categoryNames?.[categoryKey] ?? categoryNames.get(categoryKey) ?? categoryKey;
    const productCode = product.code ?? effective?.catalog?.value.code;
    const subtype = (categoryKey === "SH" && (productCode === "CI" || productCode === "HI")) || (categoryKey === "DI" && productCode === "BPP") ? productCode : "";
    const groups = aggregates.filter(group => group.productKeys.includes(product.id));
    const aggregateDetails = groups.flatMap(group => [
      `Aggregate · ${libraryApplicantText(group.maximum)}`,
      `Applies to: ${libraryApplicantText(group.applicants)}`,
      detailBlock("Includes", ...group.productKeys.map(productName)), ...group.notes,
    ]);
    const individual = aggregates.find(group => group.category === categoryKey && group.maximum === "Individual product limits only");
    if (!groups.length && individual) {
      aggregateDetails.push(individual.maximum, ...individual.notes);
    } else if (!groups.length && aggregates.some(group => group.category === categoryKey && group.maximum === "Not yet migrated")) {
      aggregateDetails.push("Aggregate policy unresolved");
    }
    const associationSchedules = new Map<string, string[]>();
    if (site && effective?.associationAmounts.length && journey) for (const choice of journey.associationChoices) {
      const result = resolveAssociationAmounts(site, product.id, choice.key);
      if (result.status === "resolved" && !result.overridden) continue;
      const schedule = result.status === "resolved"
        ? formatCoverageDetails(selectableSchedules({
          ...product, coverageAmounts: buildPrototypeAmounts({
            ...effective, amounts: result.rules.filter(rule => !effective.amounts.includes(rule)),
          }),
        }))
        : result.reason;
      if (schedule) associationSchedules.set(schedule, [...(associationSchedules.get(schedule) ?? []), choice.label]);
    }
    const associationAmounts = Array.from(associationSchedules, ([schedule, associations]) => detailBlock(list.format(associations), schedule));
    const projected = site && effective ? product as CoverageDefinition : null;
    const rate = site && resolveRatePresentation(site, product.id);
    const reference = rate && rate.configuredReferenceTable;
    const rateDetails = effective ? distinctLines([
      rate && rate.status === "resolved" ? `Prototype rating settings · Quote rate calculation ${rate.quoteToolEnabled ? "enabled" : "disabled"} · Coverage estimates ${rate.coverageQuoteEnabled ? "enabled" : "disabled"}` : "Rate configuration unresolved",
      rate && rate.praseConfigured ? "PRASE configured" : "",
      effective.rateInputPolicies.length || effective.rateModifierPolicies.length ? "Production rating requirements · Library reference" : "",
      ...(site?.configuration.ratePresentationPolicies ?? []).flatMap(({ value }) => {
        if (typeof value !== "object" || !value || !("suppressedAssociationKeys" in value) || !Array.isArray(value.suppressedAssociationKeys)) return [];
        return value.suppressedAssociationKeys.map(key => `Rates suppressed · ${journey?.associationChoices.find(choice => choice.key === key)?.label ?? key}`);
      }),
      reference ? `${reference.title} (${humanize(reference.kind)})` : "",
      ...(reference ? reference.notes ?? [] : []),
      ...(reference && reference.kind === "html-table" ? [reference.columns.join(" · "), ...reference.rows.map(row => row.join(" · "))] : []),
      ...(reference ? (reference.sources ?? []).map(source => source.label) : []),
      effective.rating.outcome ? readableValue(effective.rating.outcome.value) : "",
      ...effective.rating.adjustments.map(row => readableValue(row.value)),
      ...effective.rateInputPolicies.map(row => `Rate inputs · ${readableValue(row.value)}`),
      ...effective.rateModifierPolicies.map(row => `Rate modifiers · ${readableValue(row.value)}`),
    ]) : "";
    const fieldSurfaces = site?.fieldSurfaces;
    const amountControl = projected && client && fieldSurfaces
      ? formatCoverageDetails(projected.applicants.flatMap(applicant => {
        if (applicant === "child" && childSchedule) return [applicantDetail(applicant, "Calculated from the child benefit schedule")];
        const applicantClassIds = new Set([undefined, ...(projected.coverageAmounts ?? [])
          .filter(assignment => !assignment.scope?.applicantType || assignment.scope.applicantType === applicant)
          .map(assignment => assignment.scope?.applicantClassId)]);
        const election = journey?.dependentElections.find(election => election.applicantKey === applicant);
        const controlType = requirementCoverageControl("coverage-amount", applicant === "spouse" || applicant === "child" ? applicant : "member", { fieldSurfaces }).inputType;
        const hasStandaloneOption = getRiderOnlyOptions(projected, applicant).length > 0;
        return [...applicantClassIds].flatMap(classId => {
          const assignment = getCoverageAmountAssignment(projected, applicant, classId);
          const choices = requirementCoverageMinimumAmounts(projected, applicant, getCoverageAmountChoices(projected, applicant, classId));
          const displayOnly = controlType === "dropdown" && singleCoverageAmount(choices, hasStandaloneOption) !== undefined;
          const input = assignment?.selections?.length ? displayOnly ? library.labels.displayOnly : humanize(controlType) : assignment?.derivedFrom ? "Derived benefit"
            : election && !classId ? election.fixedAmount === null ? humanize(controlType) : "Fixed benefit" : "";
          if (!input) return [];
          const control = getCoverageAmountControl(projected, applicant, choices, client.coverages, null);
          const lines = [
            input, control.locked ? "Locked" : "",
            control.defaultAmount !== undefined ? defaultDetail(formatUSD(control.defaultAmount, 0)) : "",
            control.choices.length > 1 ? control.choices[0] > control.choices.at(-1)! ? "Highest first" : "Lowest first" : "",
          ];
          return [applicantDetail(applicant, classId ? detailBlock(humanize(classId), ...lines) : distinctLines(lines))];
        });
      })) : "";
    const benefit = projected && effective ? productBenefitDetails(projected, effective, journey) : undefined;
    const verifiedMinimums = formatCoverageDetails((product.requirementPolicy ?? []).flatMap(row =>
      row.configuration === "coverage-verified-existing-minimum-amount" && typeof row.value === "number" && row.value > 0
        ? [applicantDetail(row.applicants, `Minimum ${formatUSD(row.value, 0)} with verified existing coverage for this product`)] : []));
    const riderDetails = projected && effective ? productRiders(projected, effective, journey) : [];
    const riderOnlyPolicy = effective?.selectionPolicies.length === 1 && isSelectionPolicy(selection) && selection.modes.includes("rider-only") && selection.riderOnlyApplicants.length
      ? distinctLines([
        `Rider-only policy · ${list.format(selection.riderOnlyApplicants.map(applicantLabel))}${selection.provisional ? " · Provisional" : ""}`,
        selection.existingPolicyRequired && "Requires verified existing coverage",
        !riderDetails.some(rider => rider.standaloneApplicants.length) && "No standalone rider option is currently offered",
      ]) : "";
    return {
      id: product.id,
      name: product.name,
      categoryKey,
      category,
      subtype,
      brochureUrl: product.brochureUrl,
      situs: product.groupPolicySitus ?? "",
      notes: formatCoverageDetails([
        product.definition ?? "", product.description ?? "", product.descriptionNotice ?? "", product.coverageNote ?? "",
        ...Object.entries(product.applicantNotes ?? {}).map(([applicant, note]) => applicantDetail(applicant, note)),
        product.productWarning?.title ?? "", product.productWarning?.message ?? "",
        ...Object.entries(journey?.associationDisplayNames ?? {}).map(([key, name]) =>
          `${journey?.associationChoices.find(choice => choice.key === key)?.label ?? key} · ${name}`),
        ...(product.productContent ?? []).flatMap(block => block.type === "list" ? block.items
          : block.type === "section" ? [block.heading, ...block.body] : [block.text]),
      ]),
      applicants: product.applicants.map(applicantLabel),
      eligibility: site && effective && projected ? productEligibility(site, projected, effective, journey, productName, key => categoryNames.get(key) ?? key) : distinctLines(product.applicants.map(applicantLabel)),
      gNumbers: identifiers("gNumber"),
      planCodes: identifiers("planCode"),
      amounts: projected?.benefitAmountElection === false ? "Package benefits" :
        formatCoverageDetails([...selectableSchedules(product), ...amountPolicyDetails(product), ...(benefit?.amountDetails ?? [])]) || (site ? "Unassigned" : "Set by Site"),
      associationAmounts,
      verifiedMinimums,
      riderOnlyPolicy,
      requiresAssociationForAmounts: !!effective?.associationAmounts.length,
      periods: benefit?.periods ?? "",
      underwriting: benefit?.underwriting ?? "",
      residency: projected && effective ? productResidency(projected, effective, journey) : "",
      ...productPayment(journey, fieldSurfaces),
      rateDetails,
      amountControl: projected?.benefitAmountElection === false ? "Select package" : amountControl,
      aggregateDetails: distinctLines(aggregateDetails),
      riders: product.riders ?? [],
      riderDetails,
    };
  });
}

export function coverageRiderRows(data: EffectiveSiteData, coverages: ReturnType<typeof coverageProductRows>, siteKey: string) {
  type ProductReference = { id: string; name: string };
  type RiderAssignment = ReturnType<typeof productRiders>[number] & { product: ProductReference };
  const assignments = new Map<string, RiderAssignment[]>();
  for (const { id, name, riderDetails } of coverages) for (const rider of riderDetails) {
    const placement = { ...rider, product: { id, name } };
    const group = assignments.get(rider.key);
    if (group) group.push(placement);
    else assignments.set(rider.key, [placement]);
  }
  const definitions = new Map(data.riders.map(row => [row.key, row.definition]));
  const products = new Map(coverages.map(({ id, name }) => [id, { id, name }]));
  const row = (id: string, published: RiderAssignment[], references: ProductReference[]) => {
    const definition = definitions.get(id);
    const names = new Set(published.map(item => item.name));
    const descriptions = new Set(published.map(item => item.description));
    return {
      id,
      name: names.size === 1 ? published[0].name : definition?.name ?? id,
      description: descriptions.size === 1 ? published[0].description : definition?.description ?? "",
      applicants: (definition?.applicants ?? []).map(applicantLabel),
      amounts: formatCoverageDetails(coverageAmountDetails(definition?.coverageAmounts)),
      assignments: published,
      products: references,
    };
  };
  if (siteKey !== "all") return Array.from(assignments, ([key, published]) => row(key, published, published.map(item => item.product)));
  const references = new Map<string, Map<string, ProductReference>>();
  for (const { riderKey, productKey } of data.productRiders) {
    const product = products.get(productKey);
    if (!product) continue;
    const group = references.get(riderKey) ?? new Map();
    group.set(productKey, product);
    references.set(riderKey, group);
  }
  return Array.from(definitions.keys(), key => row(key, [], [...(references.get(key)?.values() ?? [])]));
}
