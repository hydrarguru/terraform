export type Vec = { x: number; y: number; z: number };

const TILT = 0.4;
const COS_TILT = Math.cos(TILT);
const SIN_TILT = Math.sin(TILT);

export function toScreen({ x, y, z }: Vec, spin: number): Vec {
  const spunX = x * Math.cos(spin) + z * Math.sin(spin);
  const spunZ = z * Math.cos(spin) - x * Math.sin(spin);
  return {
    x: spunX,
    y: y * COS_TILT - spunZ * SIN_TILT,
    z: y * SIN_TILT + spunZ * COS_TILT,
  };
}

export function shade(hex: string, amount: number): string {
  const target = amount > 0 ? 255 : 0;
  const channels = [1, 3, 5].map((i) => {
    const value = parseInt(hex.slice(i, i + 2), 16);
    return Math.round(value + (target - value) * Math.abs(amount));
  });
  return `rgb(${channels.join(" ")})`;
}

// Sines over 3D coordinates so the continents wrap the sphere without a seam.
export const isLand = ({ x, y, z }: Vec) =>
  Math.sin(3.1 * x + 1.7) * Math.cos(2.3 * y + 0.5) +
    Math.sin(2.7 * z + 0.4) * Math.cos(3.7 * x - 1.1) +
    0.5 * Math.sin(5.3 * y + 4.1 * z) >
  0.35;
