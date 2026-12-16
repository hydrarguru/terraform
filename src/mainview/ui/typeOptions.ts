import { ENTRY_TYPES, type EntryType } from "../../core/entries/entry";
import type { SelectOption } from "./Select.svelte";

export const typeOptions: SelectOption<EntryType>[] = ENTRY_TYPES.map((value) => ({
  value,
  label: value[0]!.toUpperCase() + value.slice(1),
}));

export const typeFilterOptions: SelectOption<EntryType | "">[] = [
  { value: "", label: "All types" },
  ...typeOptions,
];
