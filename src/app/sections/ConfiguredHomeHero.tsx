import { useState, type ComponentProps } from 'react';
import HomeHero from '../../components/home/HomeHero';
import { getPrototypeLibrary, type PrototypeLibrary } from '../../domain/prototypeLibrary';
import QuoteCalculator, { type QuoteCalculatorInitialValues } from '../workflows/QuoteCalculator';
import { quoteEligibilityPresentation } from '../workflows/quoteEligibilityPresentation';

type Props = Omit<ComponentProps<typeof HomeHero>, 'eligibilityPresentation' | 'onOpenQuote'> & { previewLibrary?: PrototypeLibrary };

export default function ConfiguredHomeHero({ previewLibrary, ...hero }: Props) {
  const [quoteOpen, setQuoteOpen] = useState(false);
  const [eligibility, setEligibility] = useState<QuoteCalculatorInitialValues>();
  return <>
    <HomeHero {...hero} eligibilityPresentation={quoteEligibilityPresentation(previewLibrary ?? getPrototypeLibrary())} onOpenQuote={answers => {
      setEligibility(answers);
      setQuoteOpen(true);
    }} />
    {(quoteOpen || !previewLibrary) && <QuoteCalculator open={quoteOpen} previewLibrary={previewLibrary}
      onClose={() => setQuoteOpen(false)} collectEligibility={false} initialEligibility={eligibility} />}
  </>;
}
