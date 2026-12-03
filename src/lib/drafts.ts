import type { Snippet } from "./snippet";

/**
 * Keeping a composition between visits, and writing one to a file.
 *
 * Both exist for the same reason: a composition holding a screenshot cannot be
 * put in a link. The whole picture would have to fit in the URL, and it does
 * not — so the draft that used to survive a reload stopped surviving one the
 * moment somebody pasted an image, and the only copy of their work was the tab
 * it was in.
 *
 * Nothing here leaves the machine. The draft is in the browser's own database
 * and the file is written by the browser's own download, which is the same
 * promise the rest of the product makes about pasted code.
 *
 * IndexedDB rather than localStorage, and the reason is size: a screenshot is
 * a data URL of a few megabytes, localStorage is about five across the whole
 * origin, and writing to it is synchronous — so the failure mode was a quota
 * exception on the main thread in the middle of typing. IndexedDB has no such
 * ceiling in practice and never blocks.
 */

const DB = "codeshots";
const STORE = "drafts";
const KEY = "current";

/** The file format's own version, so an old file can be refused clearly. */
const FILE_VERSION = 1;
export const PROJECT_EXTENSION = ".codeshot";

function open(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    let request: IDBOpenDBRequest;
    try {
      request = indexedDB.open(DB, 1);
    } catch {
      // Private mode in some browsers refuses to open a database at all.
      resolve(null);
      return;
    }
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(STORE)) request.result.createObjectStore(STORE);
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => resolve(null);
    request.onblocked = () => resolve(null);
  });
}

function withStore<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  return open().then(
    (db) =>
      new Promise<T | null>((resolve) => {
        if (!db) return resolve(null);
        let request: IDBRequest<T>;
        try {
          request = run(db.transaction(STORE, mode).objectStore(STORE));
        } catch {
          db.close();
          return resolve(null);
        }
        request.onsuccess = () => {
          resolve(request.result);
          db.close();
        };
        request.onerror = () => {
          resolve(null);
          db.close();
        };
      }),
  );
}

/**
 * Keep this composition as the draft.
 *
 * Stored as the object itself rather than as the URL encoding the draft used
 * to use, because that encoding exists to fit in a URL and therefore throws
 * the images away — which is exactly the thing this is here to stop happening.
 */
export function saveDraft(snippet: Snippet): Promise<unknown> {
  return withStore("readwrite", (store) => store.put(snippet, KEY));
}

/** The composition left here last time, if there is one. */
export async function loadDraft(): Promise<Snippet | null> {
  const found = await withStore<Snippet>("readonly", (store) => store.get(KEY));
  // Shape-checked, loosely. A draft written by an older version is still
  // somebody's work, and the defaults fill in whatever it predates.
  if (!found || !Array.isArray(found.panes) || found.panes.length === 0) return null;
  return found;
}

export function clearDraft(): Promise<unknown> {
  return withStore("readwrite", (store) => store.delete(KEY));
}

/**
 * The composition as a file, for keeping or sending.
 *
 * JSON, not the URL encoding, for the same reason as the draft: it has to hold
 * the pictures. It is deliberately readable — somebody who opens one in an
 * editor should be able to see that it is their own code and their own image
 * and nothing else.
 */
export function projectBlob(snippet: Snippet): Blob {
  return new Blob([JSON.stringify({ format: "codeshots", version: FILE_VERSION, snippet }, null, 2)], {
    type: "application/json",
  });
}

/**
 * A composition read back from a file.
 *
 * Returns a reason rather than throwing, because every one of these cases is
 * somebody picking the wrong file, which is not exceptional and deserves a
 * sentence rather than a stack trace.
 */
export async function readProject(file: File): Promise<Snippet | string> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(await file.text());
  } catch {
    return "That file is not a Codeshots project: it is not even JSON.";
  }

  const holder = parsed as { format?: string; version?: number; snippet?: Snippet };
  if (holder?.format !== "codeshots" || !holder.snippet) {
    return "That file is not a Codeshots project.";
  }
  if (typeof holder.version !== "number" || holder.version > FILE_VERSION) {
    return "That project was saved by a newer version of Codeshots.";
  }
  if (!Array.isArray(holder.snippet.panes) || holder.snippet.panes.length === 0) {
    return "That project file has nothing in it.";
  }
  return holder.snippet;
}
