import {t} from "./i18n.mjs";
import {normalizedAbilityName, abilityMatches, entriesConflict} from "./rules.mjs";
import {canSelectEntry} from "./critical.mjs";
import {resourceItems, resourceActivities, resourceMatches} from "./resources.mjs";
import {EXTRA_PRESETS, EXTRA_KEYS, classLevel, resolveExtra} from "./presets.mjs";
import {spellSlots, slotDamageFormula} from "./smite.mjs";
export const ID = "optional-damage";
export const PRESETS = [
  ["獵人印記", "1d6", "force", "獵人印記;猎人印记;Hunter's Mark;hunters-mark"],
  ["偷襲", "sneak", "inherit", "偷襲;偷襲骰;偷袭;Sneak Attack;sneak-attack"],
  ["脆弱詛咒", "1d6", "necrotic", "脆弱詛咒;脆弱诅咒;Hex"],
  ["火之燃燒", "1d10", "fire", "火之燃燒;火之燃烧;Fire's Burn;fires-burn;Giant Ancestry (Fire)"],
  ["霜之寒冷", "1d6", "cold", "霜之刺骨;霜之寒冷;霜之寒凍;霜之寒冻;Frost's Chill;frosts-chill;Giant Ancestry (Frost)"]
  , ["至聖斬", "divine", "radiant", "至聖斬;至圣斩;Divine Smite;divine-smite"]
  , ["魔能重斬", "eldritch", "force", "魔能重斬;魔能重斩;Eldritch Smite;eldritch-smite;Eldritch Invocations: Eldritch Smite"]
  , ["恐懼打擊（妖精漫遊者）", "fey", "psychic", "恐懼打擊;恐惧打击;Dreadful Strikes;dreadful-strikes"]
  , ["恐懼打擊（幽域追獵者）", "gloom", "psychic", "恐懼打擊;恐惧打击;Dreadful Strike;dreadful-strike"]
  , ["巨像屠夫", "colossus", "inherit", "巨像屠夫;Colossus Slayer;colossus-slayer"]
  , ["極地打擊", "polar", "cold", "極地打擊;极地打击;Polar Strikes;polar-strikes"]
  , ["祕法槍械", "firearm", "inherit", "祕法槍械;秘法槍械;奥术火器;奧術火器;Arcane Firearm;arcane-firearm"]
  , ...EXTRA_PRESETS
  , ["閃耀斬", "shining", "radiant", "閃耀斬;闪耀斩;光輝之擊;光辉之击;Shining Smite;shining-smite;閃耀斬 Shining Smite;闪耀斩 Shining Smite;光輝之擊 Shining Smite;光辉之击 Shining Smite"]
];
export const DEFAULTS = PRESETS.map(p => p.join(" | ")).join("\n");
// Store and migrate the original factory rows verbatim. Resolve names only for display.
const fixedFormulaNames = {
  "獵人印記": "huntersMark", "脆弱詛咒": "hex", "火之燃燒": "firesBurn", "霜之寒冷": "frostsChill"
};
const nameKeys = new Map(PRESETS.map(([name, formula]) => [name, fixedFormulaNames[name] ?? formula.replace(/^preset:/, "")]));

export function presetLabel(preset) {
  return t(`preset.name.${nameKeys.get(preset[0])}`);
}

export function entryLabel(entry) {
  const key = entry.origin === "preset" && nameKeys.get(entry.label);
  const name = key ? t(`preset.name.${key}`) : entry.label;
  return entry.labelFormat ? t(entry.labelFormat, {name}) : name;
}

// These aliases apply in every UI language and are never written into the GM's settings.
const simplifiedAliases = {
  sneak: ["偷袭骰"],
  firearm: ["秘法枪械"],
  thug: ["刺杀", "刺杀 Assassination"],
  assassinate: ["暗杀"],
  brutal: ["凶蛮打击"],
  frenzy: ["狂乱"],
  psionic: ["灵能打击"],
  harm: ["夺命之手"],
  divineStrike: ["神圣打击", "祝福打击"],
  clericPotent: ["强力施法", "祝福打击"],
  pull: ["死亡牵引", "生死轮回"],
  primal: ["原初打击"],
  druidPotent: ["强力施法"],
  lunar: ["月之形态"],
  jolt: ["奥法冲击"],
  launcher: ["闪电发射器"],
  savant: ["炼金学者"],
  chemical: ["化学精通"],
  guided: ["导引精准"],
  lifedrinker: ["吸命斩"],
  grave: ["墓穴之触"],
  affinity: ["元素亲和"],
  evocation: ["强效塑能"],
  celestial: ["天界显化"],
  savage: ["凶蛮攻击", "野蛮攻击"],
  charger: ["冲锋者"],
  gwm: ["巨武器大师"],
  spellfire: ["魔焰专家"],
  fueled: ["塑能学派专家"]
};
export function presetAliases(preset) {
  return [...preset[3].split(";"), ...(simplifiedAliases[nameKeys.get(preset[0])] ?? [])];
}

const PARENT_ALIASES = {
  gloom: ["Dread Ambusher", "dread-ambusher", "恐懼伏擊", "恐惧伏击"],
  polar: ["Frigid Explorer", "frigid-explorer", "極寒探索者", "极寒探索者", "寒境探索者"],
  colossus: ["Hunter's Prey", "hunters-prey", "獵殺技藝", "猎杀技艺"]
};
export function useStatus(item) {
  const maximum = item?.system?.uses?.max;
  const spent = item?.system?.uses?.spent;
  const remaining = Math.max(0, maximum - spent);
  let reason = "";
  if (!item) reason = t("options.missingFeature");
  else if (!item.isOwner) reason = t("options.cannotEditFeature");
  else if (!Number.isFinite(maximum) || maximum <= 0 || !Number.isInteger(spent) || spent < 0) reason = t("options.configureUses");
  else if (remaining < 1) reason = t("options.noUses");
  return {remaining, maximum, reason};
}
export const normalizeName = normalizedAbilityName;
const matches = abilityMatches;
const smiteKinds = new Set(["divine", "eldritch", "shining"]);
const specialFormulas = new Set(["sneak", ...smiteKinds, "fey", "gloom", "colossus", "polar", "firearm"]);
export const isSpecialFormula = formula => specialFormulas.has(formula) || EXTRA_KEYS.has(formula);

export function parseAbilityAliases(raw) {
  const aliases = raw.split(/[;；]/).map(name => name.trim()).filter(Boolean);
  if (!aliases.length || aliases.some(alias => !normalizeName(alias))) {
    throw new Error(t("options.invalidAliases"));
  }
  return aliases;
}

export function parseSlotScaling(level = 1, increase = "", validate) {
  if (!/^[1-9]$/.test(String(level))) throw new Error(t("options.invalidSlotLevel"));
  const formula = String(increase).trim();
  if (formula && (/[|\r\n]/.test(formula) || !validate(formula))) throw new Error(t("options.invalidUpcastFormula"));
  return {slotMinLevel:Number(level), slotIncrease:formula};
}

function parseOptionLine(line, types, validate) {
  const fields = line.split("|").map(s => s.trim());
  const [label, formula, type, names, cost, level, increase] = fields;
  if (fields.length < 3 || fields.length > 7 || (cost && cost !== "slot") || (fields.length > 5 && cost !== "slot") ||
      !label || !formula || (type !== "inherit" && !Object.hasOwn(types, type))) {
    throw new Error(t("options.invalidFormat"));
  }
  if (!isSpecialFormula(formula) && !validate(formula)) throw new Error(t("options.invalidFormula",{formula}));
  const preset = PRESETS.find(p => normalizeName(label) === normalizeName(p[0])) ?? PRESETS.find(p => matches(label, presetAliases(p)));
  const aliases = preset && (!names || names === preset[3]) ? presetAliases(preset) : parseAbilityAliases(names || label);
  const consumes = PRESETS.slice(3,5).some(p => p === preset || aliases.some(a => matches(a, p[3].split(";"))));
  const smite = smiteKinds.has(formula) ? formula : undefined;
  const consumeSlot = cost === "slot";
  return {label, formula, type, aliases, consumes, smite, consumeSlot,
    ...(consumeSlot ? parseSlotScaling(level, increase, validate) : {})};
}

// New submissions must validate in full. Existing settings may contain legacy or invalid rows.
export function parseOptions(text, types, validate, onInvalid) {
  const options = [];
  for (const [index, line] of String(text ?? "").split(/\r?\n/).entries()) {
    if (!line.trim()) continue;
    try {
      options.push(parseOptionLine(line, types, validate));
    } catch (cause) {
      const error = new Error(t("options.invalidRow",{line:index+1,error:cause.message}));
      if (!onInvalid) throw error;
      onInvalid(error);
    }
  }
  return options;
}
const CLASS_CHOICES = {
  cleric: {
    classNames: ["Cleric", "牧師", "牧师"], parent: ["Blessed Strikes", "祝福打擊", "祝福打击"],
    strike: ["Divine Strike", "神聖打擊", "神圣打击"], potent: ["Potent Spellcasting", "強力施法", "强力施法", "強力施法（牧師）", "强力施法（牧师）"]
  },
  druid: {
    classNames: ["Druid", "德魯伊", "德鲁伊"], parent: ["Elemental Fury", "元素狂怒"],
    strike: ["Primal Strike", "原初打擊", "原初打击"], potent: ["Potent Spellcasting", "強力施法", "强力施法", "強力施法（德魯伊）", "强力施法（德鲁伊）"]
  }
};
const CHOICE_PRESETS = {
  "preset:divineStrike": ["cleric", "strike"], "preset:clericPotent": ["cleric", "potent"],
  "preset:primal": ["druid", "strike"], "preset:druidPotent": ["druid", "potent"]
};

function choiceClass(item, items) {
  const flags = item.flags?.dnd5e;
  const links = [flags?.advancementOrigin, flags?.advancementRoot].filter(Boolean);
  const parents = links.map(link => {
    const id = typeof link === "string" ? link.split(".")[0] : link.itemId ?? link.id;
    return items.find(parent => id && parent.id === id);
  }).filter(Boolean);
  if (links.every(link => typeof link === "string")) {
    const root = item.system?.advancementRootItem ?? item.advancementRootItem;
    if (root) parents.push(root);
  }
  for (const [key, rule] of Object.entries(CLASS_CHOICES)) {
    if (matches(item.system?.classIdentifier, rule.classNames) || parents.some(parent =>
      (parent.type === "class" && resourceMatches(parent, rule.classNames)) ||
      (parent.type === "subclass" && (matches(parent.system?.classIdentifier, rule.classNames) || resourceMatches(parent.class, rule.classNames))) ||
      resourceMatches(parent, rule.parent))) return key;
  }
  const requirements = String(item.system?.requirements ?? "");
  const cleric = /\bcleric\b|牧[師师]/i.test(requirements) || matches(item.name, CLASS_CHOICES.cleric.classNames);
  const druid = /\bdruid\b|德[魯鲁]伊/i.test(requirements) || matches(item.name, CLASS_CHOICES.druid.classNames);
  if (cleric !== druid) return cleric ? "cleric" : "druid";
}

// A parent lists the available choices. Only a granted child or a single matching
// activity on that parent identifies a choice.
function classChoiceItems(entry, items, source, owned) {
  const [classKey, choice] = CHOICE_PRESETS[entry.formula];
  const rule = CLASS_CHOICES[classKey], other = choice === "potent" ? "strike" : "potent";
  const feats = items.filter(item => item.type === "feat");
  const parents = feats.filter(item => resourceMatches(item, rule.parent));
  if (source && parents.includes(source)) return [];
  const belongs = item => {
    const owner = choiceClass(item, items);
    return !owner || owner === classKey;
  };
  const explicit = kind => feats.filter(item => resourceMatches(item, rule[kind]) && belongs(item));
  const chosen = explicit(choice);
  const spellClass = source?.type === "spell" && source.system?.classIdentifier;
  if (choice === "potent" && spellClass) {
    const otherClass = classKey === "cleric" ? "druid" : "cleric";
    if (matches(spellClass, CLASS_CHOICES[otherClass].classNames) &&
      items.some(item => item.type === "class" && resourceMatches(item, CLASS_CHOICES[otherClass].classNames))) return [];
  }
  if (chosen.length) return chosen;
  if (explicit(other).length) return [];

  const parentWithChoice = kind => parents.filter(item => resourceActivities(item).some(a => resourceMatches(a, rule[kind])));
  const named = parentWithChoice(choice);
  if (named.length) return named;
  if (parentWithChoice(other).length) return [];
  const sameClass = owned.filter(belongs);
  if (sameClass.length || classKey !== "cleric") return sameClass;
  if (choice === "potent" && feats.some(item => resourceMatches(item, rule.potent) && !belongs(item))) return [];
  return items.filter(item => item.type === "class" && resourceMatches(item, rule.classNames));
}

const LAUNCHER_ACTIVITY = ["Lightning Launcher", "閃電發射器", "闪电发射器", "Infiltrator", "滲透者", "渗透者", "潛入者", "潜入者"];
function launcherSource(item, activity, aliases) {
  if (!item) return [];
  if (activity && resourceMatches(activity, ["Guardian", "守護者", "守护者", "Thunder Gauntlets", "雷鳴護手", "雷鸣护手"])) return [];
  if (resourceMatches(item, aliases) || (activity && resourceMatches(activity, LAUNCHER_ACTIVITY))) return [item];
  // Some callers send only the source item. Keep the manual choice on its own armor.
  return !activity && resourceActivities(item).some(a => resourceMatches(a, LAUNCHER_ACTIVITY)) ? [item] : [];
}

const unarmedNames = ["Unarmed Strike", "unarmed-strike", "徒手打擊", "徒手打击", "徒手攻擊", "徒手攻击"];

function shiningStrike(item, activity, attackMode) {
  if (!item || item.type === "spell" || (activity && activity.type !== "attack")) return false;
  const attack = activity?.attack?.type;
  if (attack?.classification === "unarmed") return true;
  const actionType = activity?.getActionType?.(attackMode) ?? activity?.actionType ?? item.system?.actionType;
  if (attack?.classification === "spell" || actionType === "msak" || actionType === "rsak") return false;
  if (["feat", "weapon"].includes(item.type) && resourceMatches(item, unarmedNames)) return true;
  if (item.type !== "weapon") return false;
  // The spell requires a melee *weapon*. A thrown dagger still qualifies; a dart does not.
  const category = item.system?.type?.value;
  if (["simpleM", "martialM"].includes(category)) return true;
  if (["simpleR", "martialR", "siege"].includes(category)) return false;
  return actionType === "mwak" || (!actionType && attack?.value === "melee");
}

export function availableOptions(entries, actor, sourceItemId, sourceActivity, attackMode) {
  if (!actor) return [];
  const items = resourceItems(actor);
  const source = sourceItemId ? items.find(item => item.id === sourceItemId) : undefined;
  return entries.flatMap(entry => {
    if (entry.smite === "shining" && !shiningStrike(sourceActivity?.item ?? source, sourceActivity, attackMode)) return [];
    let owned = items.filter(item => (["spell", "feat"].includes(item.type) || (entry.formula === "preset:launcher" && item.type === "weapon"))
      && (matches(item.name, entry.aliases) || matches(item.system?.identifier, entry.aliases)));
    if(["preset:thug","preset:psionic","preset:harm"].includes(entry.formula)&&!owned.length) {
      owned=items.filter(item=>item.type==="feat"&&resourceActivities(item).some(a=>resourceMatches(a,entry.aliases)));
    }
    if (Object.hasOwn(CHOICE_PRESETS, entry.formula)) owned = classChoiceItems(entry, items, source, owned);
    if (entry.formula === "preset:launcher") owned = launcherSource(source, sourceActivity, entry.aliases);
    if (PARENT_ALIASES[entry.formula] && sourceItemId && owned.some(item=>item.id===sourceItemId)) return [];
    const parents = PARENT_ALIASES[entry.formula] ? items.filter(item => item.type === "feat"
      && (matches(item.name, PARENT_ALIASES[entry.formula]) || matches(item.system?.identifier, PARENT_ALIASES[entry.formula]))) : [];
    // Dread Ambusher owns the charges even when a separate child feature also exists.
    // Hunter's Prey is only a fallback; its description lists both selectable options.
    const fromParent = parents.length > 0 && (entry.formula === "gloom" || !owned.length);
    if (source && parents.includes(source)) return [];
    if (fromParent) owned = parents;
    if (!owned.length) return [];
    if (entry.formula !== "preset:launcher" && sourceItemId && owned.some(item=>item.id===sourceItemId)) return [];
    if (entry.smite || entry.consumeSlot) entry = {...entry, abilityId:owned[0].id};
    if (EXTRA_KEYS.has(entry.formula)) return resolveExtra(entry, actor, owned, sourceItemId, useStatus);
    if (["fey","gloom","polar","colossus","firearm"].includes(entry.formula)) {
      const kind = entry.formula;
      let ambiguity = false;
      if (["fey","gloom"].includes(kind)) {
        const hasSubclass = aliases => items.some(item => item.type === "subclass"
          && (matches(item.name, aliases) || matches(item.system?.identifier, aliases)));
        const fey = hasSubclass(["Fey Wanderer","妖精漫遊者","妖精漫游者"]);
        const gloom = hasSubclass(["Gloom Stalker","幽域追獵者","幽域追猎者"]);
        const explicitKind = item => {
          const names = [item.name, item.system?.identifier];
          if (names.some(n=>matches(n,PARENT_ALIASES.gloom))) return "gloom";
          if (names.some(n=>matches(n,["Dreadful Strikes"]))) return "fey";
          if (names.some(n=>matches(n,["Dreadful Strike"]))) return "gloom";
          return undefined;
        };
        owned = owned.filter(item => {
          const explicit = explicitKind(item);
          if (explicit) return explicit === kind;
          if (fey === gloom) { ambiguity = true; return true; }
          return kind === "fey" ? fey : gloom;
        });
        if (!owned.length) return [];
      }
      const rangerLevel = classLevel(actor, "ranger");
      let formula = kind === "gloom" ? (rangerLevel >= 11 ? "2d8" : "2d6") : "1d8";
      if (["fey","polar"].includes(kind)) {
        if (!rangerLevel) return [];
        formula = rangerLevel >= 11 ? "1d6" : "1d4";
      }
      if (kind === "firearm" && source?.type !== "spell") return [];
      const notes = {
        fey:t("options.targetOnce"), gloom:t("options.gloomHit"),
        polar:t("options.targetOnce"), colossus:fromParent
          ? t("options.colossusParent")
          : t("options.colossusHit"),
        firearm:t("options.firearmHit")
      };
      const status = kind === "gloom" ? useStatus(owned[0]) : {};
      if (kind === "gloom" && fromParent) notes.gloom = t("options.gloomParent",{name:owned[0].name});
      return [{...entry, formula, note:notes[kind], consumes:kind === "gloom", sourceItemId:owned[0].id,
        remaining:status.remaining, maximum:status.maximum,
        disabledReason: ambiguity ? t("options.ambiguousSubclass") :
          owned.length > 1 ? t("options.multipleMatches") : status.reason}];
    }
    if (entry.consumes) {
      const item = owned[0];
      const status = useStatus(item);
      return [{...entry, sourceItemId: item.id, remaining: status.remaining, maximum: status.maximum,
        disabledReason: owned.length > 1 ? t("options.multipleNamedFeatures") : status.reason}];
    }
    if (entry.origin === "preset" && entry.presetId === normalizeName("獵人印記") && classLevel(actor, "ranger") === 20 &&
      items.some(item => item.type === "feat" && resourceMatches(item, ["Foe Slayer", "屠滅眾敵", "屠灭众敌", "屠滅眾敵 Foe Slayer", "屠灭众敌 Foe Slayer"]) &&
        !/2014|legacy/i.test(String(item.system?.source?.rules || item.system?.source?.book || "")))) {
      return [{...entry, formula: "1d10"}];
    }
    if (entry.formula !== "sneak") return [entry];
    const rogue = items.find(item => item.type === "class"
      && (matches(item.system?.identifier, ["rogue"]) || matches(item.name, ["rogue", "遊蕩者", "游荡者", "盜賊", "盗贼"])));
    const level = Number(rogue?.system?.levels);
    if (!Number.isInteger(level) || level < 1 || level > 20) return [];
    return [{...entry, formula: `${Math.ceil(level / 2)}d6`}];
  }).map(entry => {
    if (!entry.smite && !entry.consumeSlot) return entry;
    const slots = spellSlots(actor, entry.smite ?? "custom", entry.slotMinLevel);
    const slotKey = slots.find(slot => slot.value > 0)?.key;
    const slotError = !actor.isOwner ? t("options.cannotEditActor") : !slotKey ? t("options.noSlots") : "";
    const result = {...entry, slots, slotKey, disabledReason:entry.disabledReason || slotError};
    if (entry.smite) {
      result.specialTarget = false;
      result.formula = slotKey ? slotDamageFormula(result) : "—";
      if (entry.smite === "shining") result.note = t("preset.note.shining");
    }
    return result;
  });
}
export function migrateOptions(text, presets = PRESETS) {
  const lines = text.split(/\r?\n/).filter(s => s.trim());
  if (!lines.length) return text;
  for (const preset of presets) {
    if (!lines.some(line => {
      const fields = line.split("|").map(s=>s.trim());
      return normalizeName(fields[0]) === normalizeName(preset[0]) ||
        (PRESETS.indexOf(preset) < 7 && matches(fields[0], preset[3].split(";"))) ||
        (EXTRA_KEYS.has(preset[1]) && (fields[1] === preset[1] ||
          (!["preset:clericPotent","preset:druidPotent"].includes(preset[1]) && matches(fields[0], preset[3].split(";")))));
    })) lines.push(preset.join(" | "));
  }
  return lines.join("\n");
}
export function inheritedType(config, formData) {
  return formData?.get("roll.0.damageType") || config.rolls[0]?.options?.type || config.rolls[0]?.options?.types?.[0];
}
export function migrateAncestryAliases(text) {
  return text.split(/\r?\n/).map(line => {
    const fields = line.split("|").map(s => s.trim());
    if (fields.length < 3 || fields.length > 4) return line;
    const preset = PRESETS.slice(3,5).find(p => normalizeName(p[0]) === normalizeName(fields[0]));
    if (!preset) return line;
    const aliases = fields[3] ? fields[3].split(/[;；]/).map(s => s.trim()).filter(Boolean) : preset[3].split(";");
    const additions = [preset[3].split(";").at(-1), ...(preset === PRESETS[4] ? ["霜之刺骨"] : [])];
    const missing = additions.filter(addition => !aliases.some(a => normalizeName(a) === normalizeName(addition)));
    if (!missing.length) return line;
    aliases.push(...missing);
    return [...fields.slice(0, 3), aliases.join(";")].join(" | ");
  }).join("\n");
}
export function replaceExtras(config, entries, selected) {
  const base = config.rolls.filter(r => !r.options?.[ID]);
  const properties = base[0]?.options?.properties;
  const selectedKeys = new Set();
  const chosen = [];
  for (const [i, entry] of entries.entries()) {
    if (!selected.has(i) || !canSelectEntry(entry, config)) continue;
    const key = entry.presetId || JSON.stringify([
      entry.aliases?.map(normalizeName).sort(), entry.formula.replace(/\s/g, ""), entry.type
    ]);
    if (selectedKeys.has(key) || chosen.some(other => entriesConflict(entry, other))) continue;
    selectedKeys.add(key);
    chosen.push(entry);
  }
  const extras = chosen.map(entry => {
    const type = entry.type === "inherit" ? inheritedType(config) : entry.type;
    return {
      parts: [slotDamageFormula(entry)], data: base[0]?.data ?? {}, situational: false,
      options: {
        [ID]: true, optionalDamageInherit: entry.type === "inherit",
        ...(entry.savageSource ? {optionalDamageSavage: entry.savageSource} : {}),
        ...(entry.resourceRequests?.length ? {optionalDamageResources:entry.resourceRequests.map(r=>({...r}))} : {}),
        ...(entry.consumes ? {optionalDamageSource: entry.sourceItemId} : {}),
        ...(entry.smite || entry.consumeSlot ? {optionalDamageSlot:{kind:entry.smite ?? "custom", key:entry.slotKey,
          level:entry.slots.find(s=>s.key===entry.slotKey).level, abilityId:entry.abilityId,
          ...(entry.slotMinLevel > 1 ? {slotMinLevel:entry.slotMinLevel} : {})}} : {}),
        type, types: type ? [type] : [], flavor: entryLabel(entry),
        isCritical: config.isCritical === true,
        ...(entry.requiresCritical ? {optionalDamageCriticalOnly: true} : {}),
        ...(properties ? {properties} : {}),
        critical: {
          bonusDice: 0, bonusDamage: "",
          ...(entry.noCritical ? {multiplier: 1, powerfulCritical: false, multiplyNumeric: false} : {})
        }
      }
    };
  });
  config.rolls = [...base, ...extras];
}
