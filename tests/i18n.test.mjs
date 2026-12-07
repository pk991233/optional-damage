import {test} from "node:test";
import assert from "node:assert/strict";
import {readCatalog} from "./locale-fixture.mjs";
import {damageTypeLabel, registerTranslations, t, translationCredit, translationInfo} from "../scripts/i18n.mjs";
import {PRESETS, availableOptions, entryLabel, replaceExtras} from "../scripts/options.mjs";
import {combinedEntries, presetId, splitLegacy} from "../scripts/settings.mjs";

function client(context, lang, translations = {}) {
  const previous = globalThis.game;
  globalThis.game = {i18n: {lang, translations}};
  context.after(() => {
    if (previous === undefined) delete globalThis.game;
    else globalThis.game = previous;
  });
  return game.i18n;
}

function placeholders(dictionary, prefix = "", result = {}) {
  for (const [part, value] of Object.entries(dictionary)) {
    const key = prefix + part;
    if (typeof value === "string") {
      assert.ok(value.trim(), key);
      result[key] = [...value.matchAll(/\{(\w+)\}/g)].map(match => match[1]).sort();
    } else placeholders(value, key + ".", result);
  }
  return result;
}

test("Shining Smite, its slot option and its conflict warning render in all three client languages", context => {
  const active = client(context, "en");
  const preset = PRESETS.find(row => row[1] === "shining");
  const entry = {label:preset[0], origin:"preset"};
  for (const [lang, name, slot] of [
    ["zh-TW","閃耀斬","法術位"], ["cn","闪耀斩","法术位"], ["en","Shining Smite","spell slot"]
  ]) {
    active.lang = lang;
    assert.equal(entryLabel(entry),name);
    assert.ok(t("wizard.consumeSlot").includes(slot));
    assert.ok(t("ui.paladinSmiteConflict").includes(name));
    assert.ok(t("preset.note.shining").includes("2d6"));
  }
});

test("three shipping catalogs have identical keys and named placeholders", async () => {
  const [original, simplified, english] = await Promise.all(["zh-tw", "zh-cn", "en"].map(readCatalog));
  const expected = placeholders(original);
  assert.ok(Object.hasOwn(expected, "preset.name.huntersMark"));
  assert.deepEqual(placeholders(simplified), expected);
  assert.deepEqual(placeholders(english), expected);
});

test("current Foundry languages and regional aliases select the right text and credits", context => {
  const active = client(context);
  for (const [lang, save, source] of [
    [undefined, "儲存", "original"], ["zh-TW", "儲存", "original"], ["zh-Hant-HK", "儲存", "original"],
    ["cn", "保存", "ai"], ["zh_CN", "保存", "ai"], ["zh-Hans", "保存", "ai"],
    ["en", "Save", "ai"], ["en-GB", "Save", "ai"], ["de-DE", "Save", "ai"]
  ]) {
    active.lang = lang;
    assert.equal(t("ui.save"), save, lang);
    assert.equal(translationInfo("ui.save").source, source, lang);
    if (source === "ai") assert.match(translationCredit(), /AI/i);
  }
  assert.equal(t("wizard.title", {step:2, total:6}, "en"), "Add a damage option · 2/6");
  assert.equal(t("wizard.title", {step:2, total:6}, "zh-hans"), "快捷添加附伤 · 2/6");
});

test("partial human translations take priority per key, are credited and stay in their language", context => {
  const active = client(context, "en-GB");
  registerTranslations("en-GB", {ui:{save:"Keep these settings"}}, {author:"Alex"});
  registerTranslations("en-GB", {"wizard.title":"Step {step} of {total}"}, {author:"Alex"});
  assert.equal(t("ui.save"), "Keep these settings");
  assert.equal(translationInfo("ui.save").author, "Alex");
  assert.equal(translationInfo("ui.save").source, "community");
  assert.equal(t("wizard.title", {step:"$& {total}", total:6}), "Step $& {total} of 6");
  assert.equal(t("wizard.unnamed"), "Unnamed");
  assert.equal(translationInfo("wizard.unnamed").source, "ai");
  assert.match(translationCredit(), /Alex/);
  assert.match(translationCredit(), /AI/i);
  active.lang = "zh-TW";
  assert.equal(t("ui.save"), "儲存");
  assert.equal(translationInfo("ui.save").source, "original");
});

test("damage type labels respect the system language, custom names and community overrides while rolls use the type code", context => {
  const active = client(context, "en");
  const systemKey = "DND5E.DAMAGE.Type.Force";
  const system = new Map();
  active.localize = key => system.get(key) ?? (key === systemKey ? "Force" : key);
  active.has = key => system.has(key);
  assert.equal(damageTypeLabel("force", {label:systemKey}), "Force");
  active.lang = "cn";
  assert.equal(damageTypeLabel("force", {label:systemKey}), "力场");
  assert.equal(damageTypeLabel("force", {label:"Force"}), "力场");
  system.set(systemKey,"力能");
  assert.equal(damageTypeLabel("force", {label:systemKey}), "力能");
  assert.equal(damageTypeLabel("force", {label:"星界之力"}), "星界之力");
  assert.equal(damageTypeLabel("aether", {label:"以太"}), "以太");
  active.translations.OptionalDamageCommunity = {damageType:{force:"原力"}};
  assert.equal(damageTypeLabel("force", {label:systemKey}), "原力");
  const config = {rolls:[{parts:["1d8"],options:{type:"slashing"}}]};
  replaceExtras(config, [{label:"月芒",formula:"1d6",type:"force"}], new Set([0]));
  assert.equal(config.rolls[1].options.type, "force");
});

test("a partial Foundry language pack fills only the native keys it provides", async context => {
  const simplified = await readCatalog("zh-cn");
  const active = client(context, "cn", {
    OptionalDamageBase: {"zh-cn":simplified},
    OptionalDamageCommunity: {ui:{save:"保存设置"}, wizard:{unnamed:"  "}}
  });
  active._fallback = {OptionalDamageCommunity:{wizard:{unnamed:"Name missing"}}};
  assert.equal(t("ui.save"), "保存设置");
  assert.equal(translationInfo("ui.save").source, "community");
  assert.equal(t("wizard.unnamed"), "未命名");
  assert.equal(translationInfo("wizard.unnamed").source, "ai");
  assert.equal(t("ui.save", {}, "en"), "Save");
});

test("the public translationsReady hook registers a partial pack used by the Handlebars helper", async context => {
  const english = await readCatalog("en");
  client(context, "en-NZ", {OptionalDamageBase:{en:english}});
  const once = new Map(), helpers = new Map(), module = {api:{otherFeature:true}};
  const calls = [], loads = [];
  game.modules = new Map([["optional-damage",module]]);
  const globals = {
    Hooks:{
      once:(key,fn) => once.set(key,fn), on(){},
      callAll(key, api) {
        calls.push(key);
        assert.equal(api,module.api.i18n);
        api.registerTranslations("en-NZ", {ui:{save:"Keep my choices"}}, {author:"River"});
      }
    },
    Handlebars:{registerHelper:(key,fn) => helpers.set(key,fn)},
    fetch(url) {
      const language = url.pathname.split("/").at(-1).replace(".json","");
      const response = readCatalog(language).then(messages => ({
        ok:true, json:async () => ({OptionalDamageBase:{[language]:messages}})
      }));
      loads.push(response);
      return response;
    }
  };
  for (const [name, value] of Object.entries(globals)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis,name);
    globalThis[name] = value;
    context.after(() => previous ? Object.defineProperty(globalThis,name,previous) : delete globalThis[name]);
  }
  await import("../scripts/main.mjs?public-translation-hook");
  once.get("i18nInit")();
  assert.deepEqual(calls,["optional-damage.translationsReady"]);
  assert.equal(module.api.otherFeature,true);
  assert.equal(module.api.i18n.translationInfo("ui.save").source,"community");
  assert.equal(helpers.get("optionalDamageT")("ui.save"),"Keep my choices");
  assert.equal(helpers.get("optionalDamageT")("wizard.unnamed"),"Unnamed");
  await Promise.all(loads);
});

test("a fully translated contributor catalog is credited without the AI label", async context => {
  client(context, "en-AU");
  const {Credit, ...messages} = await readCatalog("en");
  registerTranslations("en-AU", messages, {author:"Wren"});
  assert.equal(translationInfo("ui.save").source, "community");
  assert.match(translationCredit(), /Wren/);
  assert.doesNotMatch(translationCredit(), /\bAI\b/i);
});

test("localizing builtin damage preserves stored preset identity, source binding and custom labels", context => {
  const active = client(context, "zh-TW");
  const mark = PRESETS[0], fire = PRESETS[3];
  const custom = "月芒 | 2d6 | force | 阿雪";
  const legacy = [mark.join(" | "), fire.join(" | "), custom].join("\n");
  const saved = splitLegacy(legacy), original = structuredClone(saved);
  const actor = {items:[
    {id:"mark", type:"spell", name:"Hunter's Mark"},
    {id:"fire", type:"feat", name:"Giant Ancestry (Fire)", isOwner:true, system:{uses:{max:2, spent:1}}},
    {id:"custom", type:"feat", name:"阿雪"}
  ]};
  const types = {fire:{}, force:{}};
  const key = "preset.name.huntersMark";
  registerTranslations("en-US", {[key]:"Quarry's Mark"}, {author:"Table"});
  for (const lang of ["zh-TW", "en-US", "zh-CN"]) {
    active.lang = lang;
    const entries = availableOptions(combinedEntries(saved, types, () => true), actor);
    assert.equal(entries.length, 3);
    assert.deepEqual(entries.map(entry => entry.presetId), [presetId(mark), presetId(fire), undefined]);
    assert.equal(entryLabel(entries[0]), lang === "en-US" ? "Quarry's Mark" : t(key));
    assert.equal(entryLabel(entries[2]), "月芒");
    assert.equal(entries[1].remaining, 1);
    const config = {rolls:[{parts:["1d8"],options:{type:"slashing"}}]};
    replaceExtras(config, entries, new Set([0, 1, 2]));
    const extras = config.rolls.slice(1);
    assert.deepEqual(extras.map(roll => roll.parts), [["1d6"], ["1d10"], ["2d6"]]);
    assert.equal(extras[1].options.optionalDamageSource, "fire");
    assert.equal(extras[0].options.flavor, entryLabel(entries[0]));
    assert.equal(extras[2].options.flavor, "月芒");
    assert.deepEqual(saved, original);
    assert.equal(saved.custom, custom);
    assert.deepEqual(splitLegacy(legacy), original);
  }
});
