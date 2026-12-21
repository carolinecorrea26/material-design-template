import { readFile } from 'node:fs/promises';
import { createServer } from 'vite';

const server = await createServer({
  configFile: false,
  appType: 'custom',
  logLevel: 'error',
  server: { middlewareMode: true, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
});

try {
  const [
    { tutorials, tutorialSectionSteps, tutorialApplicationAccess, tutorialSiteDetails },
    { tutorialNotifications },
    { default: troubleshooting },
    { resolvePrototypeLibrary },
    { compileSharedCatalog },
    catalogText,
  ] = await Promise.all([
    server.ssrLoadModule('/src/domain/tutorials.ts'),
    server.ssrLoadModule('/src/domain/tutorialNotifications.ts'),
    server.ssrLoadModule('/requirements/global/tutorials/troubleshooting.json'),
    server.ssrLoadModule('/src/domain/prototypeLibrary.ts'),
    server.ssrLoadModule('/src/persistence/sharedCatalog.ts'),
    readFile(new URL('../public/catalog/portal.json', import.meta.url), 'utf8'),
  ]);
  const catalog = compileSharedCatalog(JSON.parse(catalogText));
  const sites = catalog.data.sites.filter(site => site.status === 'active' && !site.deletedAt
    && (!catalog.siteScope || catalog.siteScope.includes(site.key)));
  function exportTutorial(tutorial, site, library) {
    const sections = tutorial.sections.map(section => ({
      ...section,
      steps: tutorialSectionSteps(tutorial, section, library).map(step => {
        const actor = step.actor === 'Current person' ? section.actor : step.actor;
        return { ...step, actor, access: tutorialApplicationAccess(step, actor) };
      }),
    }));
    return {
      id: tutorial.id,
      variant: tutorial.variant,
      title: tutorial.title,
      summary: tutorial.summary,
      referenceNote: tutorial.referenceNote,
      referenceScreens: tutorial.referenceScreens,
      exampleParticipants: tutorial.exampleParticipants,
      notificationReferences: tutorial.notificationReferences,
      site: site && tutorialSiteDetails(site, library),
      sections,
      notifications: tutorialNotifications.types,
      questions: troubleshooting.questions,
    };
  }
  const siteTutorials = sites.flatMap(site => {
    const library = resolvePrototypeLibrary(catalog.data, site.key, 'tutorial-pdf');
    return tutorials.map(tutorial => exportTutorial(tutorial, site, library));
  });
  process.stdout.write(JSON.stringify([
    exportTutorial(tutorials.find(tutorial => tutorial.id === 'advisor')),
    ...siteTutorials,
  ]));
} finally {
  await server.close();
}
