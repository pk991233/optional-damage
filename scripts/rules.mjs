// Shared identifiers and selection rules. Do not use broad substring matching.
export function normalizedAbilityName(value) {
 return String(value??"").normalize("NFKC").toLowerCase().replace(/[\s\p{P}\p{S}]/gu,"");
}
export function abilityMatches(value,aliases) {
 const text=String(value??"");
 const withoutPrefix=text.replace(/^\s*Eldritch Invocations\s*[:：]\s*/i,"");
 const parts=[text,withoutPrefix,...text.split(/[()（）\[\]【】/]/u)];
 return parts.some(part=>{
  const normalized=normalizedAbilityName(part);
  return normalized&&aliases.some(alias=>normalized===normalizedAbilityName(alias));
 });
}
export function objectMatchesAbility(object,aliases) {
 return [object?.name,object?.identifier,object?.system?.identifier].some(v=>abilityMatches(v,aliases));
}

// Fixed-formula custom overrides retain the factory preset ID after parsing.
export function paladinSmiteKind(entry) {
 const kind = entry.smite ?? entry.configuredFormula ?? entry.formula;
 if (kind === "divine" || kind === "shining") return kind;
 if (entry.presetId === "至聖斬") return "divine";
 if (entry.presetId === "閃耀斬") return "shining";
}

export function damageConflictGroup(entry) {
 if (paladinSmiteKind(entry)) return "paladin-smite";
 const key=entry.presetKey??entry.presetId??(entry.formula?.startsWith("preset:")?entry.formula.slice(7):"");
 if(["harm","harmFlurry"].includes(key))return "monk-harm";
 if(["divineStrike","clericPotent"].includes(key))return "cleric-blessed";
 if(["primal","druidPotent"].includes(key))return "druid-fury";
 return entry.presetId?"preset:"+entry.presetId:"";
}

export function entriesConflict(left, right) {
 const group = damageConflictGroup(left);
 if (group && group === damageConflictGroup(right)) return true;
 const leftKey = left.presetKey ?? left.presetId;
 const rightKey = right.presetKey ?? right.presetId;
 const sharedPotent = (leftKey === "clericPotent" && rightKey === "druidPotent") ||
   (leftKey === "druidPotent" && rightKey === "clericPotent");
 return Boolean(sharedPotent && left.sourceItemId && left.sourceItemId === right.sourceItemId);
}
