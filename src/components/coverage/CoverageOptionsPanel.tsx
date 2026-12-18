import { getCoverageOfferingRanges, orderCoveragePresentation } from "../../domain/coveragePresentation";
import { requirementText } from "../../domain/requirementContent";
import { formatCoverageRange } from '../../utils/formatCoverageRange';
import { useEffect, useId, useMemo, useState } from "react";
import {
  Alert,
  Box,
  Divider,
  Link,
  Stack,
  Tab,
  Tabs,
  Typography,
  useMediaQuery,
  useTheme,
} from "@mui/material";
import QuickDecisionIndicator from "./QuickDecisionIndicator";
import QuickDecisionInfoBox from "../content/QuickDecisionInfoBox";
import { getCoverageCategories } from "../../config/coverageCategories";
import type {
  CoverageCategoryId,
  CoverageDefinition,
} from "../../config/coverages/types";
import { SURFACE_SX } from "../../config/constants";


const PAGE_GRADIENT =
  "linear-gradient(135deg, #f4f8ff 0%, #ffffff 52%, #f7fbff 100%)";

function groupCoverageName(name: string): string {
  const baseName = name.replace(/(^|\s+)Group(?=\s|$)/gi, "").trim();
  return requirementText("coverage.category.section-title", { name: baseName }).trim();
}

export type CoverageOptionsPanelProps = {
  animateQuickDecision?: boolean;
  variant: "page" | "drawer";
  content: import("../../content/types").SiteContent;
  coverages: CoverageDefinition[];
  coverageConfig: import("../../config/clients/types").ClientCoverages;
  firstCategory?: string | null;
  featuredProduct?: string | null;
  initialCategory?: CoverageCategoryId;
};

export default function CoverageOptionsPanel({
  animateQuickDecision = false,
  variant,
  initialCategory, content, coverages, coverageConfig, featuredProduct = null, firstCategory = null,
}: CoverageOptionsPanelProps) {
  const desktop = useMediaQuery(useTheme().breakpoints.up("md"));
  const sideTabs = variant === "page" && desktop;
  const panelId = useId();

  const coverageGroups = useMemo(
    () => {
      const ordered = orderCoveragePresentation(coverages, coverageConfig, featuredProduct, firstCategory);
      return ordered.categories
        .map(id => getCoverageCategories(coverageConfig.categoryNames).find(category => category.id === id)!)
        .map((category) => ({
          category,
          products: ordered.products
            .filter((coverage) => coverage.categoryId === category.id),
        }))
        .filter((group) => group.products.length > 0);
    },
    [coverages, coverageConfig, featuredProduct, firstCategory],
  );

  const [activeCategory, setActiveCategory] = useState<CoverageCategoryId>(
    initialCategory ?? coverageGroups[0]?.category.id ?? "LI",
  );

  useEffect(() => {
    if (initialCategory) {
      setActiveCategory(initialCategory);
    }
  }, [initialCategory]);

  useEffect(() => {
    if (coverageGroups.length === 0) return;

    const hasActive = coverageGroups.some(
      (group) => group.category.id === activeCategory,
    );
    if (hasActive) return;

    const fallback = coverageGroups[0].category.id;
    setActiveCategory(fallback);
  }, [activeCategory, coverageGroups]);

  if (coverageGroups.length === 0 && variant === "drawer") {
    return (
      <Typography variant="body2" color="text.secondary">
        {content.home.noCoverageCategoriesMessage}
      </Typography>
    );
  }

  const activeGroup =
    coverageGroups.find((group) => group.category.id === activeCategory) ??
    coverageGroups[0];

  const boxSx =
    variant === "page"
      ? { ...SURFACE_SX, overflow: "hidden", background: PAGE_GRADIENT }
      : {
          border: "1px solid",
          borderColor: "divider",
          borderRadius: 2,
          overflow: "hidden",
        };

  return (
    <Stack spacing={variant === "page" ? 2.5 : 0}>
      <Box sx={boxSx}>
        {coverageGroups.length === 0 ? (
          <Box sx={{ p: { xs: 2.5, md: 3 } }}>
            <Alert severity="info">
              {content.home.noCoverageCategoriesMessage}
            </Alert>
          </Box>
        ) : (
          <Stack direction={sideTabs ? "row" : "column"} divider={<Divider flexItem orientation={sideTabs ? "vertical" : "horizontal"} />}>
            <Box sx={{ flexShrink: 0, width: sideTabs ? 260 : "100%", bgcolor: "background.default" }}>
              <Tabs
                aria-label={content.home.coverageOptions.title}
                value={activeGroup?.category.id ?? false}
                onChange={(_, value: CoverageCategoryId) => setActiveCategory(value)}
                orientation={sideTabs ? "vertical" : "horizontal"}
                variant={sideTabs ? "standard" : "scrollable"}
                scrollButtons="auto"
                sx={{
                  py: sideTabs ? 2 : 0,
                  "& .MuiTab-root": {
                    minHeight: 52, minWidth: 56, maxWidth: sideTabs ? "100%" : "min(220px, 65vw)", px: sideTabs ? 2 : 1,
                    justifyContent: sideTabs ? "flex-start" : "center",
                    textAlign: "left", overflowWrap: "anywhere", gap: 1,
                    "& .MuiTab-icon": { margin: 0 },
                  },
                }}
              >
                {coverageGroups.map(({ category }) => {
                  const IconComponent = category.icon;
                  const categoryName = sideTabs ? category.label : category.shortLabel ?? category.label;
                  const label = groupCoverageName(categoryName);
                  const showLabel = sideTabs || category.id === activeGroup?.category.id;
                  return (
                    <Tab
                      key={category.id}
                      id={`${panelId}-${category.id}`}
                      aria-controls={panelId}
                      value={category.id}
                      icon={<IconComponent />}
                      iconPosition="start"
                      aria-label={categoryName === category.label ? label : `${label} (${category.label})`}
                      label={showLabel ? label : undefined}
                    />
                  );
                })}
              </Tabs>
            </Box>
            <Box
              id={panelId}
              role="tabpanel"
              aria-labelledby={activeGroup && `${panelId}-${activeGroup.category.id}`}
              tabIndex={0}
              sx={
                variant === "page"
                  ? { flex: 1, p: { xs: 2.5, md: 3 } }
                  : { flex: 1, p: 2, bgcolor: "background.paper" }
              }
            >
              {activeGroup ? (
                <Stack spacing={2}>
                  <Stack spacing={1.5}>
                    {activeGroup.products.map((product) => (
                      <Box key={product.id} data-coverage-summary={product.id}>
                        <Stack spacing={0.4}>
                          <Typography
                            component="h3"
                            variant="subtitle2"
                            sx={{
                              color: "primary.dark",
                              overflowWrap: "anywhere",
                              width: "fit-content",
                            }}
                          >
                            {product.brochureUrl ? (
                              <Link href={product.brochureUrl} target="_blank" rel="noopener noreferrer" color="primary" variant="inherit">
                                {groupCoverageName(product.name)}
                              </Link>
                            ) : groupCoverageName(product.name)}
                            {product.underwritingType === "QD" && (
                              <QuickDecisionIndicator />
                            )}
                          </Typography>
                          <Typography variant="body2" color="text.secondary">
                            {product.description ?? product.definition}
                          </Typography>
                          <Box sx={{ pt: 0.75 }}>
                            <Box component="dl" sx={{
                              m: 0, display: "flex", flexDirection: "column", gap: 1,
                            }}>
                              {getCoverageOfferingRanges(product).map(range => (
                                <Box key={range.applicant} data-coverage-applicant={range.applicant}
                                  sx={{ display: "flex", alignItems: "baseline", flexWrap: "wrap", columnGap: 0.5 }}>
                                  <Typography component="dt" variant="body2" color="text.secondary">
                                    {content.home.coverageOptions.applicantLabels[range.applicant]}:
                                  </Typography>
                                  {" "}
                                  <Typography component="dd" variant="body2" fontWeight={600} sx={{ m: 0 }}>
                                    {formatCoverageRange(range, { compact: true })}
                                  </Typography>
                                </Box>
                              ))}
                            </Box>
                          </Box>
                        </Stack>
                      </Box>
                    ))}
                  </Stack>
                  {activeGroup.products.some(product => product.underwritingType === "QD") && (
                    <QuickDecisionInfoBox animateOnReveal={animateQuickDecision} />
                  )}
                </Stack>
              ) : null}
            </Box>
          </Stack>
        )}
      </Box>
    </Stack>
  );
}
