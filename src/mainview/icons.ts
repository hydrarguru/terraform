import { CalendarDays, Flag, Lightbulb, MapPin, User } from "@lucide/svelte";
import type { Component } from "svelte";
import type { EntryType } from "../core/entry";

export const TYPE_ICONS: Record<EntryType, Component> = {
  place: MapPin,
  character: User,
  faction: Flag,
  event: CalendarDays,
  idea: Lightbulb,
};
