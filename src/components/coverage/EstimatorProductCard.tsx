import type { RateDisplayState } from '../../domain/rateDisplay';
import type { ReactNode } from "react";
import type { FieldDefinition } from "../../config/fields/types";
import { residencyExclusionDiagnostic } from "../../domain/residencyPolicy";
import EstimatedRate from "./EstimatedRate";
import {
  Alert,
  Box,
  Stack,
  Typography,
} from "@mui/material";
import ProductCardSurface from "../layout/ProductCard";
import FeaturedBadge from "./FeaturedBadge";
import ControlledFieldRenderer from "../forms/ControlledFieldRenderer";
import FieldGrid from '../layout/FieldGrid';
import type { CoverageCategoryId } from "../../config/coverages/types";
import { formatUSD } from "../../utils/formatUSD";
import { singleCoverageAmount } from "../../domain/coveragePresentation";
import CoverageAmountField from "./CoverageAmountField";

type EstimatorProductCardProps = {
  amountField?: FieldDefinition | null;
  selectionField?: FieldDefinition | null;
  unavailableReason?: string;
  rateDisplay?: RateDisplayState;
  product: {
    id: string;
    name: string;
    description?: string;
    definition?: string;
    categoryId: CoverageCategoryId;
    underwritingType?: string;
    featured?: boolean;
  };
  /** Currently selected amount for member applicant. */
  currentAmount: number;
  /** Available amount choices for the dropdown. */
  amountChoices: number[];
  /** Whether a "member" applicant is selected. */
  selected: boolean;
  /** Whether the rate is currently recalculating. */
  isCalculating: boolean;
  /** Displayed premium (already adjusted for rate frequency). */
  displayedPremium: number;
  /** Rate suffix, e.g. "/mo" or "/yr". */
  rateSuffix: string;
  onToggleSelected: () => void;
  onAmountChange: (amount: number) => void;
  rateQuestions?: ReactNode;
  /** Member riders offered with this product, using the Coverage page's rider policy. */
  riders?: EstimatorRider[];
  onRiderToggle?: (riderId: string) => void;
  onRiderAmountChange?: (riderId: string, amount: number) => void;
};

export type EstimatorRider = {
  id: string;
  name: string;
  description?: string;
  checked: boolean;
  disabled?: boolean;
  amount?: { label: string; value: number; choices: number[] };
};

/**
 * Product card used inside the quote estimator (QuoteCalculator).
 * Member-only version of the full ProductCard in ProductCatalog.
 */
export default function EstimatorProductCard({
  amountField: suppliedAmountField,
  selectionField = { id: "quote-selection", label: "Select for myself", inputType: "checkbox" },
  unavailableReason,
  rateDisplay,
  product,
  currentAmount,
  amountChoices,
  selected,
  isCalculating,
  displayedPremium,
  rateSuffix,
  onToggleSelected,
  onAmountChange,
  rateQuestions,
  riders = [],
  onRiderToggle,
  onRiderAmountChange,
}: EstimatorProductCardProps) {
  const amountField: FieldDefinition | null = suppliedAmountField === undefined ? { id: "quote-amount", label: product.categoryId === "DI" || product.categoryId === "OO" ? "Monthly benefit amount" : "Benefit amount", inputType: "dropdown" } : suppliedAmountField;

  return (
    <ProductCardSurface
      selected={selected}
      productName={product.name}
      description={product.description ?? product.definition}
      quickDecision={product.underwritingType === "QD"}
      headerAction={product.featured && <FeaturedBadge />}
    >
      <FieldGrid>
      {/* Select for myself row */}
      {unavailableReason && unavailableReason !== residencyExclusionDiagnostic && <Alert severity="info">{unavailableReason}</Alert>}
      {selectionField && <ControlledFieldRenderer
        field={{ ...selectionField, id: `${product.id}-selection`, disabled: selectionField.disabled || !selected && !!unavailableReason }}
        value={selected}
        onChange={onToggleSelected}
      />}

      {rateQuestions}
      {/* Benefit amount + estimated cost */}
      {amountField && <Box>
        <CoverageAmountField
          displayAmount={singleCoverageAmount(amountChoices)}
          field={{ ...amountField, id: `${product.id}-member-amount`, options: amountChoices.map(amount => ({ value: String(amount), label: formatUSD(amount, 0) })) }}
          value={amountChoices.includes(currentAmount) ? String(currentAmount) : ""}
          onChange={value => onAmountChange(Number(value))}
        />

        {currentAmount > 0 && (
          <Stack
            direction="row"
            justifyContent="flex-end"
            alignItems="center"
            sx={{ mt: 0.5, minHeight: 20 }}
          >
              <EstimatedRate display={rateDisplay} amount={displayedPremium} suffix={rateSuffix} isCalculating={isCalculating} label="Est. cost:" appearance="product" />
          </Stack>
        )}
      </Box>}

      {selected && currentAmount > 0 && riders.length > 0 && (
        <Box>
          <Typography variant="body2" sx={{ fontWeight: 700, mb: 1 }}>
            Optional Benefit(s)
          </Typography>
          <FieldGrid>
            {riders.map(rider => (
              <FieldGrid key={rider.id}>
                <ControlledFieldRenderer
                  field={{ id: `${product.id}-${rider.id}-member-selected`, label: rider.name, inputType: "checkbox", helperText: rider.description, disabled: rider.disabled }}
                  value={rider.checked}
                  onChange={() => onRiderToggle?.(rider.id)}
                />
                {rider.checked && rider.amount && (
                  <ControlledFieldRenderer
                    field={{ id: `${product.id}-${rider.id}-member-amount`, label: rider.amount.label, inputType: "dropdown", options: rider.amount.choices.map(amount => ({ value: String(amount), label: formatUSD(amount, 0) })) }}
                    value={String(rider.amount.value)}
                    onChange={value => onRiderAmountChange?.(rider.id, Number(value))}
                  />
                )}
              </FieldGrid>
            ))}
          </FieldGrid>
        </Box>
      )}
      </FieldGrid>
    </ProductCardSurface>
  );
}
