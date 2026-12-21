import { materialHit } from "./materialHit";
import {
  AmbientLight,
  Box3,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  PCFSoftShadowMap,
  ACESFilmicToneMapping,
  Group,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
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
import { buildInterior } from "./interiorMeshes";
import { createSceneRenderer } from "./sceneRenderer";

function disposeGroup(group: Group) {
  group.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    object.geometry.dispose();
    if (!object.material.map?.userData.shared) object.material.map?.dispose();
    object.material.dispose();
  });
}

export function createScene3d(canvas: HTMLCanvasElement, context: WebGL2RenderingContext) {
  const renderer = new WebGLRenderer({ canvas, context });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFSoftShadowMap;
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
      renderer.render(scene, camera);
    });
  }

  controls.addEventListener("change", redraw);
  const drapeRenderer = createSceneRenderer(() => updateTexture?.(), { showAllKinds: true });

  function closestObject() {
    let closest: { center: Vector3; radius: number } | undefined;
    let closestDistance = Infinity;
    group.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      const box = new Box3().setFromObject(object);
      if (box.isEmpty()) return;
      const center = box.getCenter(new Vector3());
      const distance = center.distanceTo(camera.position);
      if (distance >= closestDistance) return;
      closestDistance = distance;
      closest = {
        center,
        radius: Math.max(box.getSize(new Vector3()).length() / 2, 1),
      };
    });
    return closest;
  }

  function fit() {
    const object = closestObject();
    if (!object) return;
    const { center, radius } = object;
    const distance = cameraFitDistance(radius, camera.fov, camera.aspect);
    controls.target.copy(center);
    camera.position.copy(center).addScaledVector(new Vector3(0, 1, 0.85).normalize(), distance);
    camera.near = radius / 2000;
    camera.far = radius * 200;
    controls.minDistance = radius / 150;
    controls.maxDistance = Math.max(distance * 2, radius * 12);
    camera.updateProjectionMatrix();
    controls.update();
    framed = true;
  }

  function replace(next: Group, refit: boolean) {
    next.traverse((object) => {
      if (object instanceof Mesh) {
        object.castShadow = true;
        object.receiveShadow = true;
      }
    });
    scene.remove(group);
    disposeGroup(group);
    scene.add(next);
    group = next;
    if (refit || !framed) fit();
    redraw();
  }

  return {
    pick(clientX: number, clientY: number, world: (x: number, y: number) => string | null) {
      const rect = canvas.getBoundingClientRect();
      const pointer = new Vector2(
        (2 * (clientX - rect.left)) / rect.width - 1,
        1 - (2 * (clientY - rect.top)) / rect.height,
      );
      return materialHit(group, camera, pointer, mode === "world" ? world : undefined);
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

    showInterior(doc: MapDocument) {
      const refit = mode !== "interior";
      mode = "interior";
      updateTexture = undefined;
      replace(buildInterior(doc, redraw, floorTextures), refit);
    },

    resize(width: number, height: number) {
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      redraw();
    },

    dispose() {
      disposed = true;
      updateTexture = undefined;
      drapeRenderer.dispose();
      cancelAnimationFrame(frame);
      controls.removeEventListener("change", redraw);
      controls.dispose();
      disposeGroup(group);
      drape?.texture.dispose();
      for (const texture of floorTextures.values()) texture.dispose();
      floorTextures.clear();
      renderer.dispose();
      if (!context.isContextLost()) renderer.forceContextLoss();
    },
  };
}
