import { getActiveClientCoverages } from '../config/client/getActiveClientCoverages';
import { getPrototypeLibrary } from '../domain/prototypeLibrary';
import { applicationPaymentAnswers } from '../domain/paymentAnswers';
import type { ApplicationFormValues } from '../app/ApplicationFormContext';
import { buildDocumentSections } from '../components/content/applicationDocumentSections';
import { getActiveClient } from '../config/client/getActiveClient';
import { fieldCatalog } from '../config/fields';
import { quickDecisionName } from '../content/interactionLabels';

import { createDocumentPdf, type DocumentPdfLine } from './documentPdf';

export { jpegPagesToPdf } from './documentPdf';
export function applicationPdfLines(values: ApplicationFormValues, paymentOnly = false): DocumentPdfLine[] {
  const lines: DocumentPdfLine[] = [{ text: getActiveClient().branding.name, heading: true }, { text: paymentOnly ? 'Payment information' : 'Insurance Application Review Copy', heading: true }];
  for (const section of paymentOnly ? [] : buildDocumentSections(values)) {
    lines.push({ text: section.title, heading: true });
    for (const group of section.groups) {
      if (group.title) lines.push({ text: group.title, heading: true });
      for (const entry of group.entries) lines.push({ text: `${entry.label}: ${entry.value}` });
    }
  }
  const library = getPrototypeLibrary();
  const payments = library ? applicationPaymentAnswers(library, values, getActiveClientCoverages()) : {};
  // Include collected health/billing rows that the existing Review preview omits.
  for (const [key, value] of Object.entries(values)) {
    if (!/^(health-(li|si|di|cir)-|payment-|billing-|bill-|ach-|bank-)/.test(key)) continue;
    if (paymentOnly && key.startsWith('health-')) continue;
    if (/^(payment-|bank-|billing-|bill-|ach-)/.test(key) && !Object.hasOwn(payments, key)) continue;
    const label = fieldCatalog[key as keyof typeof fieldCatalog]?.label ?? key.replaceAll('-', ' ');
    if (Array.isArray(value)) {
      lines.push({ text: label, heading: true });
      for (const [index, row] of value.entries()) {
        lines.push({ text: `Details ${index + 1}`, heading: true });
        if (row && typeof row === 'object') for (const [name, detail] of Object.entries(row)) lines.push({ text: `${name.replace(/([a-z])([A-Z])/g, '$1 $2')}: ${String(detail)}` });
      }
    } else lines.push({ text: `${label}: ${String(value)}` });
  }
  if (!paymentOnly) lines.push({ text: `${quickDecisionName} health history: `, heading: true });
  return lines;
}

export function createApplicationPdf(values: ApplicationFormValues, paymentOnly = false): Blob {
  return createDocumentPdf(applicationPdfLines(values, paymentOnly));
}

export function downloadApplicationPdf(values: ApplicationFormValues, paymentOnly = false) {
  const url = URL.createObjectURL(createApplicationPdf(values, paymentOnly));
  const link = document.createElement('a'); link.href = url; link.download = paymentOnly ? 'payment-information.pdf' : 'application-data.pdf'; link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
