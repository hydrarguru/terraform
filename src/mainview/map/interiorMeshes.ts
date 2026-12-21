import {
  type BufferGeometry,
  Color,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial,
  Path,
  RepeatWrapping,
  Shape,
  ShapeGeometry,
  SRGBColorSpace,
  type Texture,
  TextureLoader,
  Vector2,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { contourShapes } from "../../core/geometry/bezier";
import type { Point } from "../../core/geometry/trace";
import { interiorParts } from "../../core/map3d/interior";
import { outlinePoints, type WallPiece } from "../../core/map3d/walls";
import type { MapDocument, Shape as MapShape } from "../../core/map/vector";

const points2d = (points: Point[]) => points.map(({ x, y }) => new Vector2(x, -y));

function polygon(shape: MapShape) {
  const [outside, ...holes] = contourShapes(shape);
  const result = new Shape(points2d(outlinePoints(outside!)));
  result.holes = holes.map((hole) => new Path(points2d(outlinePoints(hole))));
  return result;
}

function extrude(shape: Shape, base: number, top: number) {
  return new ExtrudeGeometry(shape, { depth: top - base, bevelEnabled: false })
    .rotateX(-Math.PI / 2)
    .translate(0, base, 0);
}

const prism = (piece: WallPiece) =>
  extrude(new Shape(points2d(piece.footprint)), piece.base, piece.top);

function setVertexColor(geometry: BufferGeometry, color: string) {
  const { r, g, b } = new Color(color);
  const count = geometry.getAttribute("position").count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) colors.set([r, g, b], i * 3);
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  return geometry;
}

type Batch = { geometries: BufferGeometry[]; material: MeshStandardMaterial };

function addBatch(group: Group, { geometries, material }: Batch) {
  if (!geometries.length) {
    material.dispose();
    return;
  }
  const geometry = mergeGeometries(geometries, true);
  for (const item of geometries) item.dispose();
  const mesh = new Mesh(geometry, material);
  mesh.userData.shapeIds = geometries.map((item) => item.userData.shapeId);
  group.add(mesh);
}

export function buildInterior(
  doc: MapDocument,
  redraw: () => void,
  textures: Map<string, Texture>,
) {
  const parts = interiorParts(doc);
  const group = new Group();
  const solids: BufferGeometry[] = [];
  const tiled = new Map<string, BufferGeometry[]>();
  function addSurface(shape: MapShape, geometry: BufferGeometry, color = shape.fill!) {
    geometry.userData.shapeId = shape.id;
    const tile = shape.material;
    if (!tile || tile.size <= 0) {
      solids.push(setVertexColor(geometry, color));
      return;
    }
    const position = geometry.getAttribute("position");
    const uv = geometry.getAttribute("uv");
    for (let i = 0; i < position.count; i++) {
      uv.setXY(i, uv.getX(i) / tile.size, -uv.getY(i) / tile.size);
    }
    const batch = tiled.get(tile.tile);
    if (batch) batch.push(geometry);
    else tiled.set(tile.tile, [geometry]);
  }

  for (const wall of parts.walls) addSurface(wall.shape, prism(wall), wall.shape.stroke!);
  for (const { shape, height } of parts.props)
    addSurface(shape, extrude(polygon(shape), 0, height));
  for (const floor of parts.floors) {
    const indexed = new ShapeGeometry(polygon(floor)).rotateX(-Math.PI / 2);
    addSurface(floor, indexed.toNonIndexed());
    indexed.dispose();
  }
  addBatch(group, {
    geometries: solids,
    material: new MeshStandardMaterial({ vertexColors: true }),
  });
  const loader = new TextureLoader();
  for (const [tile, geometries] of tiled) {
    let texture = textures.get(tile);
    if (!texture) {
      texture = loader.load(tile, redraw);
      texture.colorSpace = SRGBColorSpace;
      texture.wrapS = texture.wrapT = RepeatWrapping;
      texture.flipY = false;
      texture.userData.shared = true;
      textures.set(tile, texture);
    }
    addBatch(group, { geometries, material: new MeshStandardMaterial({ map: texture }) });
  }

  addBatch(group, {
    geometries: parts.panes.map(prism),
    material: new MeshStandardMaterial({
      color: "#a9c7d8",
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    }),
  });
  return group;
}
