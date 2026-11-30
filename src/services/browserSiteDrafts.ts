import { isLibraryDraft } from "../domain/libraryDraft";
import { normalizeSiteReferences } from "../domain/siteIdentity.mjs";
import { newId, now } from "../persistence/ids";
import type { SiteBuilderDraft } from "../persistence/types";
import type { CreateDraftInput } from "./siteBuilderService";

const storeName = "drafts";

async function withStore<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore, complete: (value: T) => void) => void): Promise<T> {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open("portal-site-builder", 1);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName, { keyPath: "id" });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("Close other Site Builder tabs and retry."));
  });
  try {
    return await new Promise<T>((resolve, reject) => {
      const transaction = db.transaction(storeName, mode);
      let result: T;
      transaction.oncomplete = () => resolve(result);
      transaction.onabort = () => reject(transaction.error ?? new Error("Could not save the browser draft."));
      work(transaction.objectStore(storeName), value => { result = value; });
    });
  } finally {
    db.close();
  }
}

export const browserSiteDrafts = {
  list: (ownerId: string) => withStore<SiteBuilderDraft[]>("readonly", (store, complete) => {
    const request = store.getAll();
    request.onsuccess = () => complete(normalizeSiteReferences(request.result.filter((draft: SiteBuilderDraft) => draft.ownerId === ownerId)));
  }),
  get: (id: string) => withStore<SiteBuilderDraft | null>("readonly", (store, complete) => {
    const request = store.get(id);
    request.onsuccess = () => complete(normalizeSiteReferences(request.result ?? null));
  }),
  create(input: CreateDraftInput, ownerId: string) {
    if (!isLibraryDraft(input.draftDataJson) || input.siteKey !== input.draftDataJson.siteKey) throw new Error("Invalid Site draft.");
    const timestamp = now();
    const draft: SiteBuilderDraft = { ...input, id: newId(), ownerId, createdAt: timestamp, updatedAt: timestamp, deletedAt: null, draftDataJson: input.draftDataJson };
    return withStore<SiteBuilderDraft>("readwrite", (store, complete) => {
      store.add(draft);
      complete(draft);
    });
  },
  update(id: string, ownerId: string, patch: Partial<Pick<SiteBuilderDraft, "draftDataJson" | "currentStep" | "status" | "deletedAt">>, expectedEditVersion?: number) {
    const payload = patch.draftDataJson;
    if (payload !== undefined && !isLibraryDraft(payload)) throw new Error("Invalid Site draft.");
    const incoming = payload === undefined ? null : payload;
    return withStore<SiteBuilderDraft | null>("readwrite", (store, complete) => {
      const request = store.get(id);
      request.onsuccess = () => {
        const draft: SiteBuilderDraft | undefined = normalizeSiteReferences(request.result);
        if (!draft || draft.ownerId !== ownerId || incoming && (
          draft.deletedAt || !isLibraryDraft(draft.draftDataJson)
          || draft.draftDataJson.editVersion !== expectedEditVersion || incoming.editVersion <= draft.draftDataJson.editVersion || draft.siteKey !== incoming.siteKey
          || draft.draftDataJson.baseRevision !== incoming.baseRevision
        )) {
          complete(null);
          return;
        }
        const saved = { ...draft, ...patch, updatedAt: now() };
        store.put(saved);
        complete(saved);
      };
    }).then(saved => {
      if (!saved) throw new Error("This draft has changed. Reopen it before saving.");
      return saved;
    });
  },
};
