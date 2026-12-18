import type { PrototypeLibrary } from '../../domain/prototypeLibrary';
import { coverageNeedsYearFactors } from '../../domain/coverageNeeds';
import { getFieldSurface } from './storedSurfaces';

const tabs = [
  { id: 'life', labelKey: 'life-tab', sections: ['needsCalculator', 'needsCalculatorLifeExpenses', 'needsCalculatorLifeAssets'] },
  { id: 'disability', labelKey: 'disability-tab', sections: ['needsCalculatorDisabilityIncome', 'needsCalculatorDisabilityExpenses'] },
] as const;

export function getNeedsCalculatorTabs(library?: Pick<PrototypeLibrary, 'fieldSurfaces'> | null) {
  return tabs.map(tab => ({
    id: tab.id,
    labelKey: tab.labelKey,
    sections: tab.sections.map(id => {
      const surface = getFieldSurface(id, library);
      for (const field of surface.mapping.fields) {
        const factors = coverageNeedsYearFactors[field.id];
        if (factors && field.options?.some(option => !Object.hasOwn(factors, option.value))) {
          throw new Error(`Missing Needs Calculator factor for ${field.id}`);
        }
      }
      return { id, ...surface };
    }),
  }));
}

export type NeedsCalculatorTab = ReturnType<typeof getNeedsCalculatorTabs>[number];
