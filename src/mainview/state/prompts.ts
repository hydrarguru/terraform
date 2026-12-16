import type { EntryType } from "../../core/entries/entry";

const PROMPTS = {
  place: [
    "Who lives here?",
    "What is its history?",
    "What does it smell like?",
    "What do people there fear or want?",
  ],
  character: [
    "What do they want, and what stands in the way?",
    "What do they hide?",
    "Who do they trust, and who trusts them?",
    "What would they never do?",
  ],
  faction: [
    "What do they want?",
    "Who leads them, and how did they get there?",
    "Who are their enemies and allies?",
    "What do they believe that others don't?",
  ],
  event: [
    "What happened, and when?",
    "What caused it?",
    "Who was affected, and how?",
    "What do people remember differently?",
  ],
  idea: [
    "What is the core of this idea?",
    "Where might it show up in the story?",
    "What would it change if it were true?",
  ],
};

type KeyValueStorage = Pick<Storage, "getItem" | "setItem">;

const hiddenKey = (type: EntryType) => `terra.prompts.hidden.${type}`;

const PROMPT_FALLBACK = { battle: "event" } as const;

export const promptsFor = (type: EntryType): string[] =>
  PROMPTS[type as keyof typeof PROMPTS] ??
  PROMPTS[PROMPT_FALLBACK[type as keyof typeof PROMPT_FALLBACK] ?? "place"];

export const arePromptsHidden = (storage: KeyValueStorage, type: EntryType): boolean =>
  storage.getItem(hiddenKey(type)) === "true";

export const setPromptsHidden = (
  storage: KeyValueStorage,
  type: EntryType,
  hidden: boolean,
): void => storage.setItem(hiddenKey(type), String(hidden));
