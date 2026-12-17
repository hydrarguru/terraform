import sand from "../assets/materials/aerial_sand.jpg?inline";
import brick from "../assets/materials/brick_villa_floor.jpg?inline";
import grass from "../assets/materials/grass_ground.jpg?inline";
import wood from "../assets/materials/wooden_floor_02.jpg?inline";
import type { Material } from "../../core/map/vector";

export type MaterialChoice = { value: string; label: string; material?: Material };
export const SOLID_MATERIAL = "solid";
const solid = { value: SOLID_MATERIAL, label: "Solid color" };

export const terrainMaterials: MaterialChoice[] = [
  solid,
  { value: "grass", label: "Grass", material: { tile: grass, size: 96 } },
  { value: "sand", label: "Sand", material: { tile: sand, size: 96 } },
];

export const floorMaterials: MaterialChoice[] = [
  solid,
  { value: "wood", label: "Wood planks", material: { tile: wood, size: 32 } },
  { value: "brick", label: "Brick", material: { tile: brick, size: 32 } },
];
