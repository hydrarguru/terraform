export const countText = (text: string) => ({
  words: text.split(/\s+/).filter(Boolean).length,
  characters: text.length,
});
