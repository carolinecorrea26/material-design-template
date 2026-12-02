import type { RequirementCatalogSource } from './requirementCatalog.mjs';
import type { PageId } from '../types';
import type { DatabaseSchema } from '../persistence/types';

export type TemplatePropertyId = 'continue' | 'contact-title' | 'beneficiary-dialog' | 'term-life-adult-maximum';
export type TemplateEdit = { property: TemplatePropertyId; site: string | null; value: string | null };
export type TemplateProperty = { id: TemplatePropertyId; label: string; source: string; siteOverride: boolean; sitePage?: PageId; pages: PageId[]; usage: string }
  & ({ key: string; projection: string; productAmount?: never } | { productAmount: { product: string; group: string }; projection?: never });
export type TemplateImpact = { property: TemplatePropertyId; site: string; before: string; after: string; inherited: boolean };
export type TemplateValue = { assigned: string | null; effective: string };
export const templateProperties: TemplateProperty[];
export function templateProperty(id: string): TemplateProperty | undefined;
export function templateAssignmentPath(site: string, property: TemplateProperty): string;
export function templateTarget(edit: Pick<TemplateEdit, 'property' | 'site'>): string;
export function validateTemplateChanges(input: unknown, sites: string[]): TemplateEdit[];
type EditorRecords = Pick<DatabaseSchema, 'contentValues'> & Partial<Pick<DatabaseSchema, 'coverageAmountPatterns'>>;
export function templateValue(data: EditorRecords, edit: Pick<TemplateEdit, 'property' | 'site'>): TemplateValue | null;
export function templateImpact(data: EditorRecords, changes: TemplateEdit[], sites: string[]): TemplateImpact[];
export function globalTemplateAmountTarget(key: string): { site: string; product: string; group: string } | null;
export function usesTemplateAmount(pattern: Pick<DatabaseSchema['coverageAmountPatterns'][number], 'key'>, property: TemplateProperty): boolean;
export function applyTemplateEdits(source: RequirementCatalogSource, changes: TemplateEdit[]): RequirementCatalogSource;
