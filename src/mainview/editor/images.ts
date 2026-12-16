import { isValidEntryName } from "../../core/entries/entry";

const IMAGES_PREFIX = "../images/";

export function insertImageMarkdown(body: string, caret: number, storedName: string, alt: string) {
  const reference = `![${alt}](${IMAGES_PREFIX}${encodeURIComponent(storedName)})`;
  return {
    body: body.slice(0, caret) + reference + body.slice(caret),
    caret: caret + reference.length,
  };
}

export function imageFileName(src: string): string | null {
  if (!src.startsWith(IMAGES_PREFIX)) return null;
  try {
    const name = decodeURIComponent(src.slice(IMAGES_PREFIX.length));
    return isValidEntryName(name) ? name : null;
  } catch {
    return null;
  }
}

export const isImageFile = (file: { type: string }): boolean => file.type.startsWith("image/");

export function safeImageName(name: string): string {
  const cleaned = name.replace(/[/\\:\p{Cc}]/gu, "-").replace(/^\.+/, "");
  return cleaned === "" ? "image.png" : cleaned;
}
