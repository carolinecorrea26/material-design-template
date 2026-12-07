# Health Storybook pages

Updated December 5, 2026 in audit stage 36. Exactly five whole-page families live under **Components → Pages → Health → Whole page**. See the [final Health model](health-component-review.md).

| Page | Route | Examples |
| --- | --- | --- |
| SI | `/health-si` | Member only; member and spouse |
| TELE | `/health-tele` | Member only; member and spouse; configured questionnaire; restored details; CI variant; California CI wording |
| QD | `/health-qd` | External questionnaire image handoff |
| DI SUPP | `/health-di-supp` | Member only; member and spouse; configured supplemental questionnaire |
| CIR | `/health-cir` | Member only; member and spouse |

Self and spouse share each page and corresponding question headings, with independent answer controls and detail records. Active elections select participating adults; a spouse-only questionnaire has no member controls. TELE can resolve LI, DI, CI and combined questionnaires per adult; CI is a product variant, not a page family. The four internal page compositions use real fresh-start fields, shared components and source-compiled synthetic assignments. Fictional selections stay local; no additional real Site is enabled. QD uses ASCE’s effective two-image sequence and the shared final-click save/transition contract.

The whole-page stories and shared question stories are the examples for answering, editing detail records, and validating questionnaires. The Library documents the finalized global and effective-Site questionnaire requirements.

## Supplied form pages

**Reference → Health source forms** contains one read-only story for each of the 18 supplied sections. Each story shows the workbook rows in order, with their source IDs, question wording, instructions and notes. The separately captured form text is available in an expandable section with its source citation.

The reference stories reuse the shared page and paper layout. All 41 previous story URLs open their corresponding source reference. The 23 former applicant, jurisdiction, pathway and restoration variants are hidden from the sidebar. The original captures preserve instructions for GPA, PRS and TELE wording, Maryland family history, California CI, Indiana EZ-4, WAEPAWL Simplified Issue and GPA tobacco. Current application examples demonstrate behavior from the compiled questionnaire assignments.

PRS1's reference to an attached Standard AIDS question and the amended GMA-EZ1 instruction to insert a QD tobacco question remain visible in the captured wording. Placement and variant instructions are preserved as source evidence.

| Source section | Storybook page |
| --- | --- |
| 1 | GPA-DI-EZ-1 |
| 2 | GPA-DI-EZ-3 |
| 3 | EZ-1 |
| 4 | EZ-2 |
| 5 | EZ-3 |
| 6 | EZ-4 |
| 7 | PR1 |
| 8 | PRS1 |
| 9 | CI-2014 |
| 10 | CHR |
| 11 | GPA-DI EZ-3 as amended by GMA-EZ-4 |
| 12 | GMA-EZ1 as amended by GPA-DI-EZ-3 |
| 13 | GMA-L/H-TELE-SUPP |
| 14 | Supp DI |
| 15 | GPA-DI-EZ-3 variants |
| 16 | WAEPAWL |
| 17 | EZ-4 for AKC |
| 18 | CI-2014 - CI only applications |

`src/dev/storybook/sourceHealthForms.test.tsx` verifies the workbook digest, all 214 rows, original wording and notes, and the read-only render. `src/dev/storybook/healthStories.test.tsx` covers active questionnaire stories, independent adult answers, restored details and the QD image handoff beyond the old loader timeout.

CHG-067 removed Health-specific contextual help chips and their standalone examples. QD retains its configured external image handoff.
