import { withFreshStartCatalog } from "../domain/freshStartCatalog";
import { hasLibraryDraftSnapshot } from "../domain/libraryDraft";
import { readSharedCatalog } from "../persistence/sharedCatalog";
import { browserSiteDrafts } from "./browserSiteDrafts";
import { siteBuilderService } from "./siteBuilderService";
import { prototypeDraftSiteScope } from "../domain/prototypeLibrary";

export async function readSiteBuilderPreview(id: string, storage: "browser" | "local", ownerId?: string) {
  const row = await (storage === "browser" ? browserSiteDrafts.get(id) : siteBuilderService.getDraft(id));
  if (!row || row.deletedAt || ownerId && row.ownerId !== ownerId || !hasLibraryDraftSnapshot(row.draftDataJson)) {
    throw new Error("The saved Site draft is unavailable.");
  }
  const draft = row.draftDataJson;
  const catalog = storage === "browser" ? await readSharedCatalog() : undefined;
  if (catalog && draft.baseRevision !== catalog.revision) {
    throw new Error("This draft was created from an earlier Library revision.");
  }
  return { row, draft, data: withFreshStartCatalog(draft.data, draft.siteKey, prototypeDraftSiteScope(draft.data, draft.siteKey, catalog?.siteScope)) };
}
