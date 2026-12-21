import { destinations, findShape, toggleInteriorLink } from "../../core/map/ops";
import { layerColor, type MapDocument } from "../../core/map/vector";

export function connectionAction(
  doc: MapDocument,
  source: string | null,
  id: string,
  setSource: (id: string | null) => void,
  commit: (doc: MapDocument) => void,
) {
  if (!source || !findShape(doc, source))
    return { label: "Start connection", disabled: false, run: () => setSource(id) };
  const disabled = source === id || destinations(doc, source).includes(id);
  return {
    label: "Connect",
    disabled,
    run: () => {
      if (disabled) return;
      commit(toggleInteriorLink(doc, source, id));
      setSource(null);
    },
  };
}

export function describe(doc: MapDocument, id: string) {
  const { shape, layer } = findShape(doc, id)!;
  const position = doc.layers.indexOf(layer) + 1;
  return {
    color: layerColor(layer, position - 1),
    name: shape.name || layer.name,
    preview: `${shape.name || layer.name} · Layer ${position}`,
    detail: [shape.name && layer.name, `Layer ${position}`, !layer.visible && "Hidden"]
      .filter(Boolean)
      .join(" · "),
    visible: layer.visible,
  };
}

export function disconnectAction(doc: MapDocument, id: string, commit: (doc: MapDocument) => void) {
  const targets = destinations(doc, id);
  if (!targets.length) return null;
  const label = "Disconnect";
  const disconnect = (target: string) => commit(toggleInteriorLink(doc, id, target));
  if (targets.length === 1) return { label, run: () => disconnect(targets[0]!) };
  return {
    label,
    children: targets.map((target) => {
      const { preview, color } = describe(doc, target);
      return { label: preview, color, run: () => disconnect(target) };
    }),
  };
}
