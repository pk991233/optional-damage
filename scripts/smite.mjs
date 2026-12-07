import {t} from "./i18n.mjs";
import {resourceItems} from "./resources.mjs";
export function slotHasUses(value, cost = 1) {
  return Number.isInteger(value) && value >= cost;
}
export function spellSlots(actor, kind) {
  const spells = actor?.system?.spells ?? {};
  const minimum = kind === "shining" ? 2 : 1;
  const keys = kind === "eldritch" ? ["pact"] : [...Array.from({length:9}, (_,i)=>`spell${i+1}`), "pact"];
  return keys.flatMap(key => {
    const data = spells[key];
    const level = key === "pact" ? data?.level : Number(key.slice(5));
    if (!(data?.max > 0) || !Number.isInteger(level) || level < minimum || level > 9) return [];
    return [{key, level, value:data.value, label:t(key==="pact"?"resource.pactSlot":"resource.spellSlot",{
      level,remaining:data.value,maximum:data.max})}];
  });
}
export function smiteFormula(entry) {
  const slot = entry.slots.find(s => s.key === entry.slotKey);
  if (!slot) throw new Error(t("resource.selectSlot"));
  if (entry.smite === "shining") return `${slot.level}d6`;
  return `${slot.level + 1 + (entry.smite === "divine" && entry.specialTarget ? 1 : 0)}d8`;
}
export function slotUpdates(actor, rolls, allRolls = rolls) {
  // A previously paid roll still belongs to this hit when the batch is evaluated again.
  const kinds = new Set(allRolls.map(roll => roll.options?.optionalDamageSlot?.kind));
  if (kinds.has("divine") && kinds.has("shining")) throw new Error(t("ui.paladinSmiteConflict"));
  const costs = new Map();
  for (const roll of rolls) {
    const resource = roll.options.optionalDamageSlot;
    if (!resource) continue;
    if (!actor?.isOwner) throw new Error(t("resource.slotPermission"));
    if (!["divine","eldritch","shining","custom"].includes(resource.kind)) throw new Error(t("resource.invalidSmite"));
    const ability = actor.items?.get?.(resource.abilityId) ?? resourceItems(actor).find(item => item.id === resource.abilityId);
    if (!resource.abilityId || !ability) throw new Error(t("resource.missingSmite"));
    const slot = spellSlots(actor, resource.kind).find(s => s.key === resource.key);
    if (!slot || slot.level !== resource.level) throw new Error(t("resource.slotChanged"));
    costs.set(slot.key, (costs.get(slot.key) ?? 0) + 1);
  }
  return Object.fromEntries([...costs].map(([key,cost]) => {
    const value = actor.system.spells[key].value;
    if (!slotHasUses(value, cost)) throw new Error(t("resource.insufficientSlots"));
    return [`system.spells.${key}.value`, value - cost];
  }));
}
