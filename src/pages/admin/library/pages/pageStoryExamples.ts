import type { FormTemplate } from '../../../../config/template/resolveTemplate';
import type { ComponentRow } from '../../../../persistence/types/library';
import { collectionStoryExamples } from '../shared/CollectionStoryExamples';
import { isCollectionPage } from '../shared/collectionRequirements';
import type { StoryExampleLink } from '../shared/StoryExampleLinks';
import { startApplicationExamples } from '../shared/workflowStoryExamples';

/** Existing samples for layouts that use different page compositions. */
export function pageLayoutStories(page: string, template?: FormTemplate): readonly StoryExampleLink[] | undefined {
  if (page === 'home' && template === 'single') return startApplicationExamples['home-single-page-entry'];
  if (template !== 'express') return;
  if (isCollectionPage(page)) return collectionStoryExamples[page].approval;
  if (page === 'receipt') return [['pages-receipt-whole-page--express-next-steps', 'Express after submission']];
}

export function wholePageStory(page: string, components: readonly ComponentRow[]): StoryExampleLink | undefined {
  for (const component of components) {
    const example = component.definition.examples?.find(example => example.pageKey === page && example.section.endsWith('/ Whole page'));
    if (example) return [example.storyId, example.label];
  }
}
