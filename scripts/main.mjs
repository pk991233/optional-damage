import {resourcePlan, resourceDescription, resourceItems} from "./resources.mjs";
import {quickAdd} from "./wizard.mjs";
import {presetId, settingsData, splitLegacy, combinedEntries, auditCustom, dedupeAvailable, markExistingDamage} from "./settings.mjs";
import {ID, DEFAULTS, PRESETS, parseOptions, replaceExtras, availableOptions, migrateOptions, migrateAncestryAliases, inheritedType, presetLabel, entryLabel} from "./options.mjs";
import {damageTypeLabel, loadCatalogs, registerTranslations, t, translationCredit, translationInfo} from "./i18n.mjs";

import {consumptionWrapper} from "./consumption.mjs";
import {slotDamageFormula, slotHasUses} from "./smite.mjs";
import {entriesConflict} from "./rules.mjs";
import {canSelectEntry, configureSavageDamage, finalizeCriticalExtras} from "./critical.mjs";
const states = new WeakMap();
Hooks.once("i18nInit", () => {
  const i18n = {t, registerTranslations, translationInfo, translationCredit};
  const module = game.modules.get(ID);
  module.api = {...module.api, i18n};
  Handlebars.registerHelper("optionalDamageT", key => t(key));
  loadCatalogs().catch(error => console.warn(ID, error));
  Hooks.callAll(ID + ".translationsReady", i18n);
});
Hooks.on("dnd5e.postDamageRollConfiguration", finalizeCriticalExtras);
Hooks.once("ready", () => {
  const cls = CONFIG.Dice.DamageRoll;
  cls.buildEvaluate = consumptionWrapper(cls.buildEvaluate, error => ui.notifications.error(error.message));
});

function entries() {
  const world=settingsData(game.settings.get(ID, "separatedEntries"), game.settings.get(ID, "entries"));
  const personal=game.user?.getFlag?.(ID,"customEntries")??"";
  return combinedEntries({...world,custom:[world.custom,personal].filter(Boolean).join("\n")}, CONFIG.DND5E.damageTypes, formula => Roll.validate(formula));
}

Hooks.once("init", () => {
  game.settings.register(ID, "schemaVersion", {scope: "world", config: false, type: Number, default: 0});
  game.settings.register(ID, "entries", {
    scope: "world", config: false, type: String, default: DEFAULTS
  });
  game.settings.register(ID, "separatedEntries", {scope:"world", config:false, type:Object, default:{version:0,disabled:[],custom:""}});
  class DamageOptionsSettings extends FormApplication {
    static get defaultOptions() {
      return foundry.utils.mergeObject(super.defaultOptions, {
        id: "optional-damage-settings", title: t("menu.worldTitle"), width: 760,
        height: 720, closeOnSubmit: false,
        template: `modules/${ID}/templates/settings.hbs`
      });
    }
    get personal() { return false; }
    getData() {
      const saved=settingsData(game.settings.get(ID,"separatedEntries"),game.settings.get(ID,"entries"));
      const custom = this.personal ? (game.user.getFlag(ID, "customEntries") ?? "") : saved.custom;
      return {
        personal:this.personal,
        translationCredit:translationCredit(),
        presets:PRESETS.map(p=>({id:presetId(p),label:presetLabel(p),formula:p[1],type:p[2],enabled:!saved.disabled.includes(presetId(p))})),
        custom,
        warnings:auditCustom(custom, CONFIG.DND5E.damageTypes, formula => Roll.validate(formula)),
        types: Object.entries(CONFIG.DND5E.damageTypes).map(([code, config]) => ({
          code, label: damageTypeLabel(code, config)
        }))
      };
    }
    activateListeners(html) {
      super.activateListeners(html);
      const root=html[0]??html;
      root.querySelector('[data-action="quick-add"]')?.addEventListener("click",async event=>{
        event.preventDefault();
        const button=event.currentTarget;
        button.disabled=true;
        try {
          const row=await quickAdd(CONFIG.DND5E.damageTypes);
          if(row) {
            const area=root.querySelector('textarea[name="custom"]');
            area.value=[area.value.trimEnd(),row].filter(Boolean).join("\n");
            ui.notifications.info(t("menu.added"));
          }
        } catch(error){ui.notifications.error(error.message);}
        finally{button.disabled=false;}
      });
    }
    async _updateObject(event, formData) {
      if (!this.personal && !game.user.isGM) return;
      try {
        const custom=String(formData.custom??"");
        parseOptions(custom, CONFIG.DND5E.damageTypes, formula => Roll.validate(formula));
        if(this.personal) {
          await game.user.setFlag(ID,"customEntries",custom);
          ui.notifications.info(t("menu.personalSaved"));
          await this.close();
          return;
        }
        const checked=id=>[true,"true","on",1].includes(formData["enabled."+id]??formData.enabled?.[id]);
        const saved={version:1,custom,disabled:PRESETS.map(presetId).filter(id=>!checked(id))};
        combinedEntries(saved,CONFIG.DND5E.damageTypes,formula=>Roll.validate(formula));
        await game.settings.set(ID,"separatedEntries",saved);
        ui.notifications.info(t("menu.worldSaved"));
        await this.close();
      } catch (error) {
        ui.notifications.error(error.message);
      }
    }
  }
  class PersonalDamageSettings extends DamageOptionsSettings {
    get personal() { return true; }
    static get defaultOptions() {
      return foundry.utils.mergeObject(super.defaultOptions,{id:"optional-damage-personal",title:t("menu.personalTitle")});
    }
  }
  game.settings.registerMenu(ID,"personalConfigure",{
    get name() { return t("menu.personalTitle"); },
    get label() { return t("menu.personalButton"); }, icon:"fas fa-user-plus",
    get hint() { return t("menu.personalHint"); },
    type:PersonalDamageSettings,restricted:false
  });
  game.settings.registerMenu(ID, "configure", {
    get name() { return t("menu.worldTitle"); },
    get label() { return t("menu.worldButton"); }, icon: "fas fa-dice",
    get hint() { return t("menu.worldHint"); },
    type: DamageOptionsSettings, restricted: true
  });
});

Hooks.once("ready", async () => {
  if (!game.user.isGM || game.users.activeGM?.id !== game.user.id) return;
  const schema = game.settings.get(ID, "schemaVersion");
  if (schema >= 7) return;
  const old = game.settings.get(ID, "entries");
  const legacy = schema < 6 ? migrateOptions(migrateAncestryAliases(schema < 2 ? migrateOptions(old) : old), PRESETS.slice(schema < 4 ? 5 : schema < 5 ? 7 : 12)) : old;
  if (game.settings.get(ID,"separatedEntries")?.version !== 1)
    await game.settings.set(ID,"separatedEntries",splitLegacy(legacy));
  // Keep entries untouched as the pre-migration backup.
  await game.settings.set(ID, "schemaVersion", 7);
});

Hooks.on("dnd5e.postBuildDamageRollConfig", (process, config, index, {formData} = {}) => {
  if (!config.options?.optionalDamageInherit) return;
  const type = inheritedType(process, formData);
  config.options.type = type;
  config.options.types = type ? [type] : [];
});

function refreshEntries(state, config) {
  const subject = config.subject;
  const available = availableOptions(state.definitions, state.actor,
    subject?.item?.id ?? subject?.id, subject?.item ? subject : undefined, config.attackMode);
  const entries = markExistingDamage(dedupeAvailable(available), config, state.definitions)
    .map(entry => configureSavageDamage(entry, config));
  const key = e => JSON.stringify([e.dialogIndex, e.presetKey, e.sourceItemId, e.abilityId]);
  const previous = new Map(state.entries.map((e, i) => [key(e), {entry:e, selected:state.selected.has(i)}]));
  const selected = new Set();
  entries.forEach((entry, i) => {
    const prior = previous.get(key(entry));
    if (!prior) return;
    const old = prior.entry;
    if (entry.choices && old.choices) {
      const choice = !old.choicePending && entry.choices.find(c => c.formula === old.formula && c.type === old.type);
      entry.choicePending = !choice;
      if (choice) Object.assign(entry, choice);
    }
    if (entry.slots) {
      const oldSlot = old.slots.find(s => s.key === old.slotKey);
      const slot = entry.slots.find(s => s.key === old.slotKey);
      if (slot) entry.slotKey = slot.key;
      if (!slot || slot.level !== oldSlot?.level) return;
      entry.specialTarget = old.specialTarget;
    }
    // A replaced resource must be confirmed even when its feature still has the same name.
    if (prior.selected && JSON.stringify(old.resourceRequests) === JSON.stringify(entry.resourceRequests)) selected.add(i);
  });
  Object.assign(state, {entries, selected});
}

function resourceRequestsFor(entry, actor) {
  if (!entry.consumes) return entry.resourceRequests ?? [];
  const source = resourceItems(actor).find(item => item.id === entry.sourceItemId);
  return [{itemId:entry.sourceItemId, path:"system.uses.spent", cost:1, label:source?.name ?? t("damage.sourceFeature")}];
}

function resourceProblem(actor, requests) {
  try { resourcePlan(actor, requests); return ""; }
  catch (error) { return error.message; }
}

Hooks.on("renderDamageRollConfigurationDialog", (app, html) => {
  const root = html instanceof HTMLElement ? html : html?.[0];
  if (!root || !app.config?.rolls?.length) return;
  const oldPanel = root.querySelector(".optional-damage-panel");
  const base = app.config.rolls.filter(r => !r.options?.[ID]);
  if (base.every(r => {
    const types = Array.from(r.options?.types ?? [r.options?.type]);
    return types.length && types.every(t => Object.hasOwn(CONFIG.DND5E.healingTypes, t));
  })) {
    oldPanel?.remove();
    if (base.length !== app.config.rolls.length) { app.config.rolls = base; app.rebuild(); }
    states.delete(app);
    return;
  }
  let state = states.get(app);
  try {
    if (!state) {
      const subject = app.config.subject;
      state = {actor:subject?.actor ?? subject?.item?.actor, entries:[], selected:new Set(),
        definitions:entries().map((entry, dialogIndex) => ({...entry, dialogIndex}))};
      states.set(app, state);
    }
    refreshEntries(state, app.config);
  } catch (error) { ui.notifications.error(error.message); return; }

  const panel = document.createElement("fieldset");
  panel.className = "optional-damage-panel";
  const legend = document.createElement("legend");
  legend.textContent = t("damage.title");
  panel.append(legend);
  const refreshers = [];
  function sync() {
    // Validate selected rows first so a resource spent elsewhere cannot block an unrelated option.
    const accepted = [];
    for (const i of state.selected) {
      const entry = state.entries[i];
      if (!refreshers[i](accepted)) state.selected.delete(i);
      else accepted.push(entry);
    }
    state.entries.forEach((entry, i) => {
      const others = accepted.filter(other => other !== entry && !entriesConflict(entry, other));
      refreshers[i](others);
    });
    replaceExtras(app.config, state.entries, state.selected);
    // Only our derived fields determine whether a partial native render needs another formulas rebuild.
    const extras = app.config.rolls.filter(r => r.options?.[ID]).map(r => [r.parts, r.options]);
    const signature = JSON.stringify(extras);
    const changed = state.signature !== undefined && state.signature !== signature;
    state.signature = signature;
    return changed;
  }
  function update() { sync(); app.rebuild(); }

  state.entries.forEach((entry, i) => {
    const row = document.createElement("label");
    const input = document.createElement("input");
    input.type = "checkbox";
    const label = document.createElement("span");
    input.addEventListener("change", event => {
      event.stopPropagation();
      if (input.checked && !input.disabled) {
        state.entries.forEach((other, j) => {
          if (i !== j && entriesConflict(entry, other)) state.selected.delete(j);
        });
        state.selected.add(i);
      } else state.selected.delete(i);
      update();
    });
    row.append(input, label);
    panel.append(row);
    if (entry.note || entry.disabledReason) {
      const note = document.createElement("small");
      note.textContent = entry.disabledReason || [entry.requiresCritical ? t("damage.criticalOnly") : "", entry.note].filter(Boolean).join(" ");
      panel.append(note);
    }
    let choices, slots, target;
    if (entry.choices) {
      choices = document.createElement("select");
      choices.setAttribute("aria-label", t("damage.choicesFor", {name:entryLabel(entry)}));
      const placeholder = document.createElement("option");
      placeholder.value = ""; placeholder.textContent = t("damage.chooseTypeOrDie");
      placeholder.selected = entry.choicePending;
      choices.append(placeholder);
      entry.choices.forEach((choice, index) => {
        const option = document.createElement("option");
        option.value = String(index);
        option.textContent = choice.formula + " " + damageTypeLabel(choice.type, CONFIG.DND5E.damageTypes[choice.type]);
        option.selected = !entry.choicePending && choice.formula === entry.formula && choice.type === entry.type;
        choices.append(option);
      });
      choices.disabled = Boolean(entry.disabledReason);
      choices.addEventListener("change", event => {
        event.stopPropagation();
        const choice = choices.value === "" ? undefined : entry.choices[Number(choices.value)];
        entry.choicePending = !choice;
        if (choice) Object.assign(entry, choice);
        else if (entry.choices.some(c => c.resourceRequests)) entry.resourceRequests = [];
        update();
      });
      panel.append(choices);
    }
    if (entry.slots) {
      const controls = document.createElement("div");
      slots = document.createElement("select");
      slots.setAttribute("aria-label", t("damage.slotFor", {name:entryLabel(entry)}));
      for (const slot of entry.slots) {
        const option = document.createElement("option");
        option.value = slot.key; option.selected = slot.key === entry.slotKey;
        slots.append(option);
      }
      slots.addEventListener("change", event => {
        event.stopPropagation();
        entry.slotKey = slots.value;
        update();
      });
      controls.append(slots);
      if (entry.smite === "divine") {
        const targetLabel = document.createElement("label");
        target = document.createElement("input");
        target.type = "checkbox";
        target.addEventListener("change", event => {
          event.stopPropagation();
          entry.specialTarget = !target.disabled && target.checked;
          update();
        });
        targetLabel.append(target, document.createTextNode(t("damage.fiendUndead")));
        controls.append(targetLabel);
      }
      panel.append(controls);
    }
    const bindingError = !entry.resourceRequests?.length && !entry.choices?.some(c => c.resourceRequests) ? entry.resourceError : "";
    const showCost = entry.consumes || entry.resourceText || entry.slots;
    const hint = showCost ? document.createElement("small") : undefined;
    if (hint) panel.append(hint);
    refreshers.push(others => {
      let error = bindingError || "";
      const requests = resourceRequestsFor(entry, state.actor);
      const reserved = others.flatMap(other => resourceRequestsFor(other, state.actor));
      entry.choices?.forEach((choice, index) => {
        if (!choice.resourceRequests) return;
        const option = choices.children[index + 1];
        const reason = resourceProblem(state.actor, [...reserved, ...choice.resourceRequests]);
        option.disabled = Boolean(reason);
        const description = choice.formula + " · " + resourceDescription(state.actor, choice.resourceRequests);
        option.textContent = reason ? t("damage.unavailable", {description}) : description;
      });
      if (requests.length) error = resourceProblem(state.actor, [...reserved, ...requests]);
      const cost = requests.length ? resourceDescription(state.actor, requests) : entry.resourceText;
      if (slots) {
        const reservedSlots = others.filter(other => other.slots);
        for (const [index, slot] of entry.slots.entries()) {
          const count = reservedSlots.filter(other => other.slotKey === slot.key).length;
          const option = slots.children[index];
          option.disabled = !slotHasUses(slot.value, count + 1);
          option.textContent = count ? t("damage.reservedSlots", {slot:slot.label, count}) : slot.label;
          if (slot.key === entry.slotKey && option.disabled) error = t("damage.insufficientSlots");
        }
        if (!entry.slotKey) error = t("damage.noSlots");
        slots.disabled = Boolean(entry.disabledReason) || !entry.slots.some((_, j) => !slots.children[j].disabled);
      }
      entry.resourceError = error;
      input.disabled = !canSelectEntry(entry, app.config);
      input.checked = !input.disabled && state.selected.has(i);
      if (target) {
        target.disabled = !input.checked;
        if (target.disabled) entry.specialTarget = false;
        target.checked = entry.specialTarget;
      }
      const formula = entry.smite && !entry.slotKey ? "—" : slotDamageFormula(entry, app.config.critical?.multiplier);
      label.textContent = t("damage.row", {name:entryLabel(entry), formula, type:damageTypeLabel(entry.type, CONFIG.DND5E.damageTypes[entry.type])});
      if (hint) hint.textContent = cost && error && error !== cost ? t("damage.costError", {cost, error}) : cost || error || "";
      return !input.disabled;
    });
  });
  const changed = sync();
  if (state.entries.length) {
    const hint = document.createElement("small");
    hint.textContent = t("damage.reminder");
    panel.append(hint);
    const credit = document.createElement("small");
    credit.textContent = translationCredit();
    panel.append(credit);
    if (oldPanel) oldPanel.replaceWith(panel);
    else {
      const anchor = root.querySelector('[data-application-part="configuration"]') ?? app.form ?? root.querySelector("form");
      if (!anchor) return;
      anchor.append(panel);
    }
    app.setPosition({height:"auto"});
  } else oldPanel?.remove();
  if (changed) app.rebuild();
});
