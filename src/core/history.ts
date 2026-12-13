import type { MapDocument } from "./vector";

export function createHistory(initial: MapDocument, limit = 100) {
  let snapshots = [initial];
  let at = 0;

  return {
    get current() {
      return snapshots[at]!;
    },
    get canUndo() {
      return at > 0;
    },
    get canRedo() {
      return at < snapshots.length - 1;
    },
    commit(doc: MapDocument) {
      snapshots = [...snapshots.slice(0, at + 1), doc];
      if (snapshots.length > limit + 1) snapshots.shift();
      at = snapshots.length - 1;
    },
    undo(): MapDocument | null {
      if (at === 0) return null;
      return snapshots[--at]!;
    },
    redo(): MapDocument | null {
      if (at >= snapshots.length - 1) return null;
      return snapshots[++at]!;
    },
  };
}
