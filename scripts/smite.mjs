import {t} from "./i18n.mjs";
import {resourceItems} from "./resources.mjs";
export function slotHasUses(value, cost = 1) {
  return Number.isInteger(value) && value >= cost;
}
function minimumSlotLevel(kind, configured = 1) {
  if (!Number.isInteger(configured) || configured < 1 || configured > 9) throw new Error(t("resource.slotChanged"));
  return Math.max(configured, kind === "shining" ? 2 : 1);
}

export function spellSlots(actor, kind, slotMinLevel) {
  const spells = actor?.system?.spells ?? {};
  const minimum = minimumSlotLevel(kind, slotMinLevel);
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

export function slotDamageFormula(entry, criticalMultiplier = 2) {
  const base = entry.smite ? smiteFormula(entry) : entry.formula;
  const increase = entry.slotIncrease?.trim();
  if (!increase) return base;
  const slot = entry.slots?.find(s => s.key === entry.slotKey);
  if (!slot) return base;
  const levels = slot.level - minimumSlotLevel(entry.smite, entry.slotMinLevel);
  if (levels <= 0) return base;

  const plainDice = /^(\d*)d([1-9]\d*)$/i;
  const baseDice = base.match(plainDice), extraDice = increase.match(plainDice);
  if (baseDice && extraDice && baseDice[2] === extraDice[2]) {
    const count = Number(baseDice[1] || 1) + levels * Number(extraDice[1] || 1);
    // Foundry v13 caps each evaluated term at 999 results, including extra dice on a critical.
    if (Number.isSafeInteger(count) && count * Math.max(1, criticalMultiplier) <= 999) return `${count}d${baseDice[2]}`;
  }
  // DND5e applies criticals to top-level dice terms. Keep independent copies of the increment.
  const term = /^[+-]/.test(increase) ? ` ${increase}` : ` + ${increase}`;
  return base + term.repeat(levels);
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
    const slot = spellSlots(actor, resource.kind, resource.slotMinLevel).find(s => s.key === resource.key);
    if (!slot || slot.level !== resource.level) throw new Error(t("resource.slotChanged"));
    costs.set(slot.key, (costs.get(slot.key) ?? 0) + 1);
  }
  return Object.fromEntries([...costs].map(([key,cost]) => {
    const value = actor.system.spells[key].value;
    if (!slotHasUses(value, cost)) throw new Error(t("resource.insufficientSlots"));
    return [`system.spells.${key}.value`, value - cost];
  }));
}
