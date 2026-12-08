import { requirementText } from "../../domain/requirementContent";
import { combineRateDisplays, type RateDisplayState } from '../../domain/rateDisplay';
import EstimatedRate from "./EstimatedRate";
import { useMemo, useState } from "react";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import EditRoundedIcon from "@mui/icons-material/EditRounded";
import ShoppingCartRoundedIcon from "@mui/icons-material/ShoppingCartRounded";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import InfoRoundedIcon from "@mui/icons-material/InfoRounded";
import {
  Box,
  IconButton,
  Stack,
  Typography,
} from "@mui/material";
import ConfirmationDialog from "../layout/ConfirmationDialog";
import { coverageCategories, getCoverageCategories } from "../../config/coverageCategories";
import { getResolvedApplicantLabels } from "../../config/formSectionTitle";
import type {
  CoverageApplicantId,
  CoverageDefinition,
} from "../../config/coverages/types";
import type { EstimatedRateFrequency } from "../../config/clients/types";
import ProductCard from "../layout/ProductCard";
import CoverageRiderChips from "./CoverageRiderChips";
import RateFrequencyControl from "./RateFrequencyControl";
import TotalCostSummary, {
  type TotalCostSummaryItem,
} from "./TotalCostSummary";
import EmptyState from "../feedback/EmptyState";
import { formatUSD } from "../../utils/formatUSD";
import { getDisplayedPremium } from "../../utils/coverageDisplay";

// ─── Types ──────────────────────────────────────────────────────────────────

export type ApplicantSummary = {
  applicantId: CoverageApplicantId;
  amount: number | undefined;
  riders: { name: string; amount?: number; applicant?: CoverageApplicantId }[];
  monthlyEstimate: number | undefined;
  display: RateDisplayState;
  quickDecision?: boolean;
  riderOnly?: { name: string };
};

export type CoverageSummaryEntry = {
  coverage: CoverageDefinition;
  applicants: ApplicantSummary[];
};

/**
 * "drawer" — used inside AppDrawer (AppHeader cart icon, Coverage page summary).
 *   Shows header with close button, empty state, product cards, and total.
 *
 * "inline" — used inline on the Coverage page below ProductCatalog.
 *   Shows cart panel directly, no close button. Supports rate frequency toggle,
 *   edit/delete actions.
 */
export type CoverageCartVariant = "drawer" | "inline";

type DrawerProps = {
  variant: "drawer";
  entries: CoverageSummaryEntry[];
  totalMonthly: number;
  applicantLabels?: Record<CoverageApplicantId, string>;
  onRemoveCoverage: (coverageId: string) => void;
  ratesSuppressed?: boolean;
  /** "cart-icon" = opened from AppHeader; "coverage-page" = opened from Coverage page */
  source?: "cart-icon" | "coverage-page";
  onClose: () => void;
  // inline-only props not applicable
  rateFrequency?: never;
  showRateFrequencyToggle?: never;
  grandTotal?: never;
  categoryProducts?: never;
  selectedCoverageIds?: never;
  productApplicants?: never;
  calculatingRateKeys?: never;
  frequencyCalculating?: never;
  selectionCalculating?: never;
  onFrequencyToggle?: never;
  calcCoveragePremium?: never;
  isCoverageCalculating?: never;
  onEditCoverage?: never;
  onDeleteCoverage?: never;
};

type InlineProps = {
  frequencyField?: import("../../domain/fields").FieldDefinition;
  variant: "inline";
  rateFrequency: EstimatedRateFrequency;
  showRateFrequencyToggle: boolean;
  grandTotal: number;
  categoryProducts: Array<{ id: string; name: string }>;
  selectedCoverageIds: string[];
  productApplicants: Record<string, CoverageApplicantId[]>;
  calculatingRateKeys: Set<string>;
  frequencyCalculating: boolean;
  selectionCalculating: boolean;
  onFrequencyToggle: (freq: EstimatedRateFrequency) => void;
  calcCoveragePremium: (coverageId: string) => number;
  getCoverageRateDisplay?: (coverageId: string) => RateDisplayState;
  isCoverageCalculating: (coverageId: string) => boolean;
  onEditCoverage?: () => void;
  onDeleteCoverage?: (coverageId: string) => void;
  // drawer-only props not applicable
  source?: never;
  onClose?: never;
};

export type CoverageCartProps = DrawerProps | InlineProps;

function RemoveCoverageButton({ name, onClick }: { name: string; onClick: () => void }) {
  return (
    <IconButton
      size="small"
      aria-label={requirementText("list.remove-label", { label: name })}
      onClick={onClick}
      sx={{ color: "text.secondary", "&:hover": { color: "error.main" } }}
    >
      <DeleteOutlineRoundedIcon sx={{ fontSize: "1.1rem" }} />
    </IconButton>
  );
}

function RemoveCoverageDialog({ open, name, variant, onClose, onConfirm }: {
  open: boolean;
  name?: string | null;
  variant: CoverageCartVariant;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <ConfirmationDialog
      open={open}
      onClose={onClose}
      title={requirementText("coverage.coverage-cart.remove-coverage")}
      message={(
        <>
          {requirementText("coverage.coverage-cart.are-you-sure-you-want-to-remove")}{" "}
          <strong>{name}</strong>{" "}
          {requirementText("coverage.coverage-cart.from-your-selections")}
        </>
      )}
      confirmLabel={requirementText("coverage.coverage-cart.remove")}
      cancelLabel={requirementText("coverage.dialog.dependent.cancel")}
      confirmColor="error"
      onConfirm={onConfirm}
      {...(variant === "drawer" ? { maxWidth: 400, minHeight: "50vh" } : {})}
    />
  );
}

// ─── Drawer variant ──────────────────────────────────────────────────────────

function CoverageCartDrawer({
  source = "cart-icon", onClose, entries, totalMonthly,
  applicantLabels = getResolvedApplicantLabels(), onRemoveCoverage, ratesSuppressed = false,
}: Omit<DrawerProps, "variant">) {
  const isEmpty = entries.length === 0;
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const groupedByCategory = useMemo(() => {
    const groups: {
      category: (typeof coverageCategories)[number];
      items: CoverageSummaryEntry[];
    }[] = [];
    for (const cat of getCoverageCategories()) {
      const items = entries.filter((e) => e.coverage.categoryId === cat.id);
      if (items.length > 0) groups.push({ category: cat, items });
    }
    return groups;
  }, [entries]);

  const confirmCoverageName =
    confirmRemoveId != null
      ? entries.find((e) => e.coverage.id === confirmRemoveId)?.coverage.name
      : null;

  return (
    <>
      <Stack spacing={1.5} sx={{ height: "100%" }}>
        <Box
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 1,
          }}
        >
          <Stack direction="row" spacing={1} alignItems="center">
            {source === "coverage-page" ? (
              <>
                {isEmpty ? (
                  <ShoppingCartRoundedIcon sx={{ color: "primary.main" }} />
                ) : (
                  <CheckCircleRoundedIcon sx={{ color: "success.main" }} />
                )}
                <Typography
                  variant="h6"
                  sx={{ color: isEmpty ? "text.primary" : "success.main" }}
                >{requirementText("coverage.coverage-cart.coverage-added")}</Typography>
              </>
            ) : (
              <>
                <ShoppingCartRoundedIcon sx={{ color: "primary.main" }} />
                <Typography variant="h6" color="text.primary">{requirementText("coverage.coverage-cart.your-requested-coverage")}</Typography>
              </>
            )}
          </Stack>
          <IconButton aria-label={requirementText("coverage.coverage-cart.close-coverage-requested")} onClick={onClose}>
            <CloseRoundedIcon />
          </IconButton>
        </Box>

        {isEmpty ? (
          <Box
            sx={{
              flex: 1,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <EmptyState
              title={requirementText("coverage.coverage-cart.no-coverage-selected-yet")}
              body={requirementText("coverage.coverage-cart.your-application-summary-will-appear-here-once-you")}
            />
          </Box>
        ) : (
          <Box sx={{ flex: 1, overflowY: "auto" }}>
            <Stack spacing={1}>
              {groupedByCategory.map(({ items }) =>
                items.map(({ coverage, applicants }) => {
                  return (
                    <ProductCard
                      key={coverage.id}
                      productName={coverage.name}
                      quickDecision={applicants.length > 0 && applicants.every(applicant => applicant.quickDecision)}
                      sx={{ p: 1.5, gap: 1 }}
                      headerAction={
                        <RemoveCoverageButton name={coverage.name} onClick={() => setConfirmRemoveId(coverage.id)} />
                      }
                    >
                      <Stack spacing={1}>
                        {applicants.map(
                          ({ applicantId, amount, riders: selectedRiders, monthlyEstimate, display, riderOnly: standalone }) => {
                            const hasSelectedAmount = amount != null && (amount > 0 || !!standalone);
                            return (
                              <Box key={applicantId}>
                                <Stack spacing={0.5}>
                                  {entries.some(entry => entry.applicants.some(applicant => applicant.applicantId !== 'member' || applicant.riders.some(rider => rider.applicant && rider.applicant !== 'member'))) && (
                                    <Typography variant="caption" fontWeight={700}>
                                      {applicantLabels[applicantId]}
                                    </Typography>
                                  )}
                                  {hasSelectedAmount ? (
                                    <>
                                      <Stack direction="row" justifyContent="space-between" alignItems="baseline" spacing={1} useFlexGap flexWrap="wrap">
                                        <Typography variant="caption" color="text.secondary">{requirementText("coverage.coverage-cart.requested-coverage")}</Typography>
                                        <Typography variant="body2" color="primary" fontWeight={700} sx={{ fontVariantNumeric: 'tabular-nums' }}>{formatUSD(amount, 0)}</Typography>
                                      </Stack>
                                      {standalone && <Typography variant="caption" color="text.secondary">{requirementText("coverage.coverage-cart.applying-for")}{standalone.name}{requirementText("coverage.coverage-cart.only")}</Typography>}
                                      <CoverageRiderChips riders={selectedRiders} />
                                      {!ratesSuppressed && display.status !== 'hidden' && (display.status === 'reference-table'
                                        ? <EstimatedRate display={display} />
                                        : <Stack direction="row" justifyContent="space-between" alignItems="baseline" spacing={1} useFlexGap flexWrap="wrap">
                                            <Typography variant="caption" color="text.secondary">{requirementText("coverage.estimated-cost")}<sup>1</sup></Typography>
                                            <EstimatedRate appearance="summary" display={display} amount={monthlyEstimate} suffix="/mo" />
                                          </Stack>)}
                                    </>
                                  ) : (
                                    <Box
                                      sx={{
                                        display: "flex",
                                        alignItems: "center",
                                        gap: 0.75,
                                        mt: 0.5,
                                        px: 1.25,
                                        py: 1,
                                        borderRadius: 2,
                                        bgcolor: "background.default",
                                        border: "1px dashed",
                                        borderColor: "divider",
                                        color: "text.secondary",
                                      }}
                                    >
                                      <InfoRoundedIcon
                                        sx={{ fontSize: 17, color: "text.disabled" }}
                                      />
                                      <Typography variant="caption" fontWeight={700}>{requirementText("coverage.coverage-cart.cost-calculated-after-amount-selection")}</Typography>
                                    </Box>
                                  )}
                                </Stack>
                              </Box>
                            );
                          },
                        )}
                      </Stack>
                    </ProductCard>
                  );
                }),
              )}

              {entries.length > 0 && (
                <TotalCostSummary display={ratesSuppressed ? { status: "hidden" } : undefined} rateAppearance="summary"
                  items={groupedByCategory.flatMap(({ items }) =>
                    items
                      .map(({ coverage, applicants }) => ({
                        id: coverage.id,
                        name: coverage.name,
                        display: combineRateDisplays(applicants.map(applicant => applicant.display)),
                        amount: applicants.reduce(
                          (s, a) => s + (a.monthlyEstimate ?? 0),
                          0,
                        ),
                      })),
                  )}
                  total={totalMonthly}
                  totalSuffix="/mo"
                  disclaimer={
                    <>
                      <sup>1</sup>{requirementText("coverage.coverage-cart.quoted-cost-is-the-best-rate-available-final")}</>
                  }
                />
              )}
            </Stack>
          </Box>
        )}
      </Stack>

      <RemoveCoverageDialog
        open={confirmRemoveId != null}
        name={confirmCoverageName}
        variant="drawer"
        onClose={() => setConfirmRemoveId(null)}
        onConfirm={() => {
          if (confirmRemoveId != null) onRemoveCoverage(confirmRemoveId);
          setConfirmRemoveId(null);
        }}
      />
    </>
  );
}

// ─── Inline variant (replaces TotalCostCart) ─────────────────────────────────

function CoverageCartInline({
  frequencyField,
  categoryProducts,
  selectedCoverageIds,
  calculatingRateKeys,
  frequencyCalculating,
  selectionCalculating,
  rateFrequency,
  showRateFrequencyToggle,
  grandTotal,
  onFrequencyToggle,
  calcCoveragePremium,
  getCoverageRateDisplay,
  isCoverageCalculating,
  onEditCoverage,
  onDeleteCoverage,
}: Omit<InlineProps, "variant">) {
  const isAnyCalculating =
    calculatingRateKeys.size > 0 || frequencyCalculating || selectionCalculating;
  const displayedTotal = getDisplayedPremium(grandTotal, rateFrequency);
  const rateSuffix = rateFrequency === "annual" ? "/yr" : "/mo";
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState<string | null>(null);

  const deleteTargetName =
    deleteTargetId != null
      ? (categoryProducts.find((c) => c.id === deleteTargetId)?.name ?? "")
      : "";

  const items: TotalCostSummaryItem[] = categoryProducts
    .filter((c) => selectedCoverageIds.includes(c.id))
    .map((coverage) => {
      const coverageTotal = calcCoveragePremium(coverage.id);
      const isCalculating = isCoverageCalculating(coverage.id);
      if (coverageTotal < 0 && !isCalculating) return null;
      return {
        id: coverage.id,
        name: coverage.name,
        amount: getDisplayedPremium(coverageTotal, rateFrequency),
        display: getCoverageRateDisplay?.(coverage.id),
        isCalculating,
        suffix: rateSuffix,
      };
    })
    .filter(Boolean) as TotalCostSummaryItem[];

  return (
    <Stack spacing={1.5}>
      {selectedCoverageIds.length > 0 && (
        <>
          <Stack direction="row" spacing={1} alignItems="center">
            <ShoppingCartRoundedIcon sx={{ color: "primary.main" }} />
            <Typography variant="subtitle2">{requirementText("coverage.coverage-cart.your-requested-coverage")}</Typography>
          </Stack>

          {(onEditCoverage || onDeleteCoverage) && (
            <Stack spacing={0.5}>
              {items.map((item) => (
                <Stack
                  key={item.id}
                  direction="row"
                  alignItems="center"
                  justifyContent="space-between"
                >
                  <Typography variant="body2" color="text.secondary" sx={{ flex: 1 }}>
                    {item.name}
                  </Typography>
                  <Stack direction="row" spacing={0.25}>
                    {onEditCoverage && (
                      <IconButton
                        size="small"
                        aria-label={requirementText("list.edit", { label: item.name })}
                        onClick={() => setEditDialogOpen(true)}
                        sx={{ color: "primary.main" }}
                      >
                        <EditRoundedIcon sx={{ fontSize: "1.1rem" }} />
                      </IconButton>
                    )}
                    {onDeleteCoverage && (
                      <RemoveCoverageButton name={item.name} onClick={() => setDeleteTargetId(item.id)} />
                    )}
                  </Stack>
                </Stack>
              ))}
            </Stack>
          )}

          <TotalCostSummary
            items={items}
            total={displayedTotal}
            totalSuffix={rateSuffix}
            isCalculating={isAnyCalculating}
            disclaimer={
              <>
                <sup>1</sup>{requirementText("coverage.coverage-cart.quoted-cost-is-the-best-rate-available-final-2")}</>
            }
          />

          {showRateFrequencyToggle && (
            <RateFrequencyControl
              field={frequencyField}
              value={rateFrequency}
              onChange={onFrequencyToggle}
              justifyContent="end"
            />
          )}
        </>
      )}

      {onEditCoverage && (
        <ConfirmationDialog
          open={editDialogOpen}
          onClose={() => setEditDialogOpen(false)}
          title={requirementText("coverage.coverage-cart.edit-coverage")}
          message={requirementText("coverage.coverage-cart.to-edit-your-coverage-you-will-be-sent")}
          confirmLabel={requirementText("coverage.coverage-cart.yes")}
          cancelLabel={requirementText("coverage.dialog.dependent.cancel")}
          onConfirm={() => {
            setEditDialogOpen(false);
            onEditCoverage();
          }}
        />
      )}

      {onDeleteCoverage && (
        <RemoveCoverageDialog
          open={deleteTargetId !== null}
          name={deleteTargetName}
          variant="inline"
          onClose={() => setDeleteTargetId(null)}
          onConfirm={() => {
            if (deleteTargetId) onDeleteCoverage(deleteTargetId);
            setDeleteTargetId(null);
          }}
        />
      )}
    </Stack>
  );
}

// ─── Public component ────────────────────────────────────────────────────────

/**
 * CoverageCart renders the user's selected coverage summary.
 *
 * variant="drawer"  — full drawer content with header and close button.
 *                     Reads coverage state from ApplicationFormContext directly.
 *                     Used inside AppDrawer in AppHeader and Coverage page.
 *
 * variant="inline"  — inline cost panel below ProductCatalog on Coverage page.
 *                     Receives computed state as props (from useCoverageState).
 *                     Replaces the former TotalCostCart.
 */
export default function CoverageCart(props: CoverageCartProps) {
  if (props.variant === "drawer") {
    return (
      <CoverageCartDrawer {...props} />
    );
  }

  return (
    <CoverageCartInline
      frequencyField={props.frequencyField}
      rateFrequency={props.rateFrequency}
      showRateFrequencyToggle={props.showRateFrequencyToggle}
      grandTotal={props.grandTotal}
      categoryProducts={props.categoryProducts}
      selectedCoverageIds={props.selectedCoverageIds}
      productApplicants={props.productApplicants}
      calculatingRateKeys={props.calculatingRateKeys}
      frequencyCalculating={props.frequencyCalculating}
      selectionCalculating={props.selectionCalculating}
      onFrequencyToggle={props.onFrequencyToggle}
      calcCoveragePremium={props.calcCoveragePremium}
      getCoverageRateDisplay={props.getCoverageRateDisplay}
      isCoverageCalculating={props.isCoverageCalculating}
      onEditCoverage={props.onEditCoverage}
      onDeleteCoverage={props.onDeleteCoverage}
    />
  );
}
