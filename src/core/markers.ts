import type { MarkerType } from "./markerTypes";
import { type Layer, type MapDocument, type Marker, newId } from "./vector";

type MarkerPatch = Partial<Pick<Marker, "entry" | "label" | "type">>;

const markersOf = (layer: Layer): Marker[] => layer.markers ?? [];

function mapLayers(doc: MapDocument, change: (layer: Layer) => Layer): MapDocument {
  return { ...doc, layers: doc.layers.map(change) };
}

function mapMarkers(doc: MapDocument, change: (marker: Marker) => Marker | null): MapDocument {
  return mapLayers(doc, (layer) => ({
    ...layer,
    markers: markersOf(layer).flatMap((marker) => change(marker) ?? []),
  }));
}

const applyPatch = (marker: Marker, patch: MarkerPatch): Marker => {
  const { entry, label, ...rest } = { ...marker, ...patch };
  return { ...rest, ...(entry && { entry }), ...(label && { label }) };
};

export function addMarker(
  doc: MapDocument,
  layerId: string,
  x: number,
  y: number,
  type?: MarkerType,
): { doc: MapDocument; id: string } {
  const id = newId();
  const next = mapLayers(doc, (layer) =>
    layer.id === layerId
      ? { ...layer, markers: [...markersOf(layer), { id, x, y, ...(type && { type }) }] }
      : layer,
  );
  return { doc: next, id };
}

export const moveMarker = (doc: MapDocument, id: string, x: number, y: number): MapDocument =>
  mapMarkers(doc, (marker) => (marker.id === id ? { ...marker, x, y } : marker));

export const updateMarker = (doc: MapDocument, id: string, patch: MarkerPatch): MapDocument =>
  mapMarkers(doc, (marker) => (marker.id === id ? applyPatch(marker, patch) : marker));

export const removeMarker = (doc: MapDocument, id: string): MapDocument =>
  mapMarkers(doc, (marker) => (marker.id === id ? null : marker));

export function findMarker(doc: MapDocument, id: string): { marker: Marker; layer: Layer } | null {
  for (const layer of doc.layers) {
    const marker = markersOf(layer).find((candidate) => candidate.id === id);
    if (marker) return { marker, layer };
  }
  return null;
}

export function pickMarker(doc: MapDocument, x: number, y: number, radius: number): string | null {
  for (let l = doc.layers.length - 1; l >= 0; l--) {
    const layer = doc.layers[l]!;
    if (!layer.visible || layer.locked) continue;
    const markers = markersOf(layer);
    for (let m = markers.length - 1; m >= 0; m--) {
      const marker = markers[m]!;
      if (Math.hypot(marker.x - x, marker.y - y) <= radius) return marker.id;
    }
  }
  return null;
}
