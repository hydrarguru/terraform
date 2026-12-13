const THUMBNAIL_SIZE = 8;

type Rgb = [number, number, number];

const WATER_BANDS: { upTo: number; color: Rgb }[] = [
  { upTo: 0.5, color: [18, 48, 102] },
  { upTo: 1, color: [44, 98, 168] },
];

const LAND_BANDS: { upTo: number; color: Rgb }[] = [
  { upTo: 0.06, color: [226, 214, 160] },
  { upTo: 0.4, color: [92, 150, 78] },
  { upTo: 0.75, color: [124, 118, 84] },
  { upTo: 1, color: [244, 244, 240] },
];

export function heightColor(height: number, seaLevel: number): Rgb {
  const isWater = height < seaLevel;
  const position = isWater ? height / seaLevel : (height - seaLevel) / Math.max(1, 255 - seaLevel);
  const bands = isWater ? WATER_BANDS : LAND_BANDS;
  return (bands.find((band) => position <= band.upTo) ?? bands[bands.length - 1]!).color;
}

function toRgba(heights: ArrayLike<number>, seaLevel: number): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(heights.length * 4);
  for (let i = 0; i < heights.length; i++) {
    const [r, g, b] = heightColor(heights[i]!, seaLevel);
    rgba.set([r, g, b, 255], i * 4);
  }
  return rgba;
}

export const heightsToRgba = (heights: Uint8Array, seaLevel: number) => toRgba(heights, seaLevel);

export function thumbnailRgba(
  heights: Uint8Array,
  chunkSize: number,
  seaLevel: number,
): Uint8ClampedArray {
  const block = chunkSize / THUMBNAIL_SIZE;
  const means = Array.from({ length: THUMBNAIL_SIZE * THUMBNAIL_SIZE }, () => 0);
  for (let y = 0; y < chunkSize; y++) {
    for (let x = 0; x < chunkSize; x++) {
      const target = Math.floor(y / block) * THUMBNAIL_SIZE + Math.floor(x / block);
      means[target]! += heights[y * chunkSize + x]! / (block * block);
    }
  }
  return toRgba(means, seaLevel);
}
