import {
  TransformControls,
  type TransformControlsMode,
} from "three/addons/controls/TransformControls.js";
import { selectionPreview, groundPoint } from "./furnitureDrag";
import { materialHit } from "./materialHit";
import {
  AmbientLight,
  Box3,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  PCFShadowMap,
  ACESFilmicToneMapping,
  Group,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Quaternion,
  Vector2,
  Scene,
  type Texture,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { terrainMesh, worldHeightField } from "../../core/map3d/terrain";
import { cameraFitDistance } from "../../core/map3d/camera";
import type { MapDocument } from "../../core/map/vector";
import type { FurnitureType } from "../../core/map/interior";
import { furnitureGhost, loadInteriorModels } from "./interiorModels";
import { buildInterior } from "./interiorMeshes";
import { createSceneRenderer } from "./sceneRenderer";

const UP = new Vector3(0, 1, 0);
let interiorModels: ReturnType<typeof loadInteriorModels> | undefined;

function disposeGroup(group: Group) {
  group.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    if (object instanceof InstancedMesh) object.dispose();
    object.geometry.dispose();
    if (!object.material.map?.userData.shared) object.material.map?.dispose();
    object.material.dispose();
  });
}

export function createScene3d(canvas: HTMLCanvasElement, context: WebGL2RenderingContext) {
  const renderer = new WebGLRenderer({ canvas, context });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  const camera = new PerspectiveCamera(38, 1, 0.1, 1000);
  camera.position.set(0, 1, 1);
  const controls = new OrbitControls(camera, canvas);
  controls.maxPolarAngle = Math.PI / 2;
  const scene = new Scene();
  scene.background = new Color("#253342");
  scene.add(new AmbientLight("#ffffff", 1.65));
  const sunlight = new DirectionalLight("#ffffff", 2);
  sunlight.position.set(-1, 2, -1.5);
  sunlight.castShadow = true;
  sunlight.shadow.mapSize.set(1024, 1024);
  scene.add(sunlight);

  let group = new Group();
  scene.add(group);
  let frame = 0;
  let disposed = false;
  let framed = false;
  let mode: "world" | "interior" | undefined;
  let updateTexture: (() => void) | undefined;
  let drape:
    | { source: HTMLCanvasElement; ctx: CanvasRenderingContext2D; texture: CanvasTexture }
    | undefined;
  const floorTextures = new Map<string, Texture>();

  function drapeSurface() {
    if (drape) return drape;
    const source = document.createElement("canvas");
    source.width = source.height = Math.min(4096, renderer.capabilities.maxTextureSize);
    const ctx = source.getContext("2d");
    if (!ctx) throw new Error("Could not draw the map texture.");
    const texture = new CanvasTexture(source);
    texture.colorSpace = SRGBColorSpace;
    texture.flipY = false;
    texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    texture.userData.shared = true;
    return (drape = { source, ctx, texture });
  }

  function redraw() {
    if (disposed || frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (ghost && ghostPointer) {
        camera.updateMatrixWorld();
        const point = groundPoint(camera, ghostPointer);
        ghost.visible = !!point;
        if (point) ghost.position.set(point.x, 0, point.y);
        ghost.quaternion.setFromAxisAngle(UP, -ghostAngle).multiply(ghostBase);
      }
      renderer.render(scene, camera);
    });
  }

  controls.addEventListener("change", redraw);
  const drapeRenderer = createSceneRenderer(() => updateTexture?.(), { showAllKinds: true });

  function fit() {
    const bounds = new Box3().setFromObject(group);
    if (bounds.isEmpty()) return;
    const center = bounds.getCenter(new Vector3());
    const radius = Math.max(bounds.getSize(new Vector3()).length() / 2, 1);
    const distance = cameraFitDistance(radius, camera.fov, camera.aspect);
    controls.target.copy(center);
    camera.position
      .copy(center)
      .addScaledVector(new Vector3(mode === "interior" ? 0.62 : 0, 1, 0.85).normalize(), distance);
    camera.near = radius / 2000;
    camera.far = radius * 200;
    controls.minDistance = radius / 150;
    controls.maxDistance = Math.max(distance * 2, radius * 12);
    camera.updateProjectionMatrix();
    controls.update();
    framed = true;
  }

  const gizmo = new TransformControls(camera);
  gizmo.setSize(0.85);
  gizmo.showXYZE = false;
  gizmo.showE = false;
  gizmo.addEventListener("change", redraw);
  gizmo.addEventListener("objectChange", () => preview?.update());
  scene.add(gizmo.getHelper());

  const gizmoStart = new Vector2();
  let models: Awaited<ReturnType<typeof loadInteriorModels>> | undefined;
  let ghostPointer: Vector2 | undefined;
  let ghost: ReturnType<typeof furnitureGhost>;
  const ghostBase = new Quaternion();
  let ghostAngle = 0;
  let placing: FurnitureType | null = null;
  function setPlacement(type: FurnitureType | null) {
    placing = type;
    if (!type) ghostPointer = undefined;
    if (ghost) {
      scene.remove(ghost);
      ghost.material.dispose();
    }
    ghost = type && models ? furnitureGhost(models, type) : undefined;
    if (ghost) {
      ghost.visible = false;
      ghostBase.copy(ghost.quaternion);
      scene.add(ghost);
    }
    redraw();
  }
  let selected: string[] = [];
  let preview: ReturnType<typeof selectionPreview>;

  function clearPreview() {
    gizmo.pointerUp(null);
    gizmo.detach();
    preview?.dispose();
    preview = undefined;
  }

  function selectFurniture(ids: string[]) {
    clearPreview();
    selected = ids;
    preview = selectionPreview(group, ids);
    if (preview) gizmo.attach(preview.target);
    redraw();
  }

  function pointerAt(clientX: number, clientY: number) {
    const rect = canvas.getBoundingClientRect();
    return new Vector2(
      (2 * (clientX - rect.left)) / rect.width - 1,
      1 - (2 * (clientY - rect.top)) / rect.height,
    );
  }

  function replace(next: Group, refit: boolean) {
    next.traverse((object) => {
      if (object instanceof Mesh) {
        object.castShadow = true;
        object.receiveShadow = true;
      }
    });
    clearPreview();
    scene.remove(group);
    disposeGroup(group);
    scene.add(next);
    group = next;
    if (refit || !framed) fit();
    if (selected.length) selectFurniture(selected);
    redraw();
  }

  return {
    selectFurniture,
    setPlacement,
    turnGhost(angle: number) {
      ghostAngle = angle;
      redraw();
    },
    positionGhost(x?: number, y?: number) {
      if (!placing) return;
      ghostPointer = x !== undefined && y !== undefined ? pointerAt(x, y) : undefined;
      if (ghost && !ghostPointer) ghost.visible = false;
      redraw();
    },
    setGizmoMode(mode: TransformControlsMode) {
      gizmo.setMode(mode);
    },
    hoverGizmo(x: number, y: number) {
      if (!preview) return;
      gizmo.getRaycaster().setFromCamera(pointerAt(x, y), camera);
      if (gizmo.dragging && gizmo.mode === "scale" && gizmo.axis === "XYZ") {
        preview.scaleUniform(x - gizmoStart.x + gizmoStart.y - y);
        redraw();
      } else if (gizmo.dragging) gizmo.pointerMove(null);
      else gizmo.pointerHover(null);
    },
    startGizmo(x: number, y: number) {
      if (!preview) return false;
      gizmo.getRaycaster().setFromCamera(pointerAt(x, y), camera);
      gizmo.pointerHover(null);
      if (!gizmo.axis) return false;
      gizmo.getHelper().updateMatrixWorld(true);
      gizmoStart.set(x, y);
      gizmo.pointerDown(null);
      return gizmo.dragging;
    },
    finishGizmo(doc: MapDocument) {
      if (!gizmo.dragging || !preview) return doc;
      gizmo.pointerUp(null);
      return preview.commit(doc);
    },
    cancelGizmo() {
      gizmo.reset();
      gizmo.pointerUp(null);
    },
    previewMove(dx: number, dy: number) {
      preview?.move(dx, dy);
      redraw();
    },
    ground(clientX: number, clientY: number) {
      return groundPoint(camera, pointerAt(clientX, clientY));
    },
    pick(clientX: number, clientY: number, world?: (x: number, y: number) => string | null) {
      return materialHit(
        group,
        camera,
        pointerAt(clientX, clientY),
        mode === "world" ? world : undefined,
      );
    },
    move(forward: number, right: number, elapsedSeconds: number) {
      const direction = new Vector3();
      camera.getWorldDirection(direction);
      direction.y = 0;
      direction.normalize();
      const lateral = new Vector3().crossVectors(direction, new Vector3(0, 1, 0)).normalize();
      const step =
        Math.max(camera.position.distanceTo(controls.target) * 0.24, 0.35) * elapsedSeconds;
      const offset = direction
        .multiplyScalar(forward * step)
        .addScaledVector(lateral, right * step);
      camera.position.add(offset);
      controls.target.add(offset);
      redraw();
    },
    showWorld(doc: MapDocument) {
      const refit = mode !== "world";
      mode = "world";
      const field = worldHeightField(doc);
      if (!field) {
        updateTexture = undefined;
        replace(new Group(), refit);
        return;
      }
      const { positions, uvs, indices } = terrainMesh(field);
      const { source, ctx, texture } = drapeSurface();
      const extent = field.cell * (field.size - 1);
      drapeRenderer.setDocument(doc);
      updateTexture = () => {
        drapeRenderer.draw(
          ctx,
          { x: field.originX, y: field.originY, zoom: source.width / extent },
          { width: source.width, height: source.height },
          1,
          getComputedStyle(canvas).getPropertyValue("--color-paper-2").trim() || "#262c34",
        );
        texture.needsUpdate = true;
        redraw();
      };
      updateTexture();

      const geometry = new BufferGeometry();
      geometry.setAttribute("position", new BufferAttribute(positions, 3));
      geometry.setAttribute("uv", new BufferAttribute(uvs, 2));
      geometry.setIndex(new BufferAttribute(indices, 1));
      geometry.computeVertexNormals();
      const mesh = new Mesh(geometry, new MeshStandardMaterial({ map: texture }));
      const next = new Group();
      next.add(mesh);
      replace(next, refit);
    },

    async showInterior(doc: MapDocument, signal: AbortSignal) {
      const loaded = await (interiorModels ??= loadInteriorModels());
      if (disposed || signal.aborted) return;
      models = loaded;
      if (placing && !ghost) setPlacement(placing);
      const refit = mode !== "interior";
      mode = "interior";
      updateTexture = undefined;
      replace(buildInterior(doc, redraw, floorTextures, models), refit);
    },

    resize(width: number, height: number) {
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      redraw();
    },

    dispose() {
      disposed = true;
      setPlacement(null);
      updateTexture = undefined;
      drapeRenderer.dispose();
      cancelAnimationFrame(frame);
      controls.removeEventListener("change", redraw);
      controls.dispose();
      clearPreview();
      gizmo.getHelper().dispose();
      disposeGroup(group);
      drape?.texture.dispose();
      for (const texture of floorTextures.values()) texture.dispose();
      floorTextures.clear();
      renderer.dispose();
      if (!context.isContextLost()) renderer.forceContextLoss();
    },
  };
}
