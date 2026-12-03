const locales = ["zh-tw", "zh-cn", "en"];
const builtins = new Map();
const contributed = new Map();

// Foundry loads the active language from the manifest. Cache the same files
// for regional aliases and explicit lookups in a language other than the UI.
export async function loadCatalogs(read = async url => {
  const result = await fetch(url);
  if (!result.ok) throw new Error(`HTTP ${result.status}: ${url.pathname}`);
  return result.json();
}) {
  await Promise.all(locales.map(async locale => {
    const url = new URL(`./locales/${locale}.json`, import.meta.url);
    const file = await read(url);
    builtins.set(locale, file.OptionalDamageBase[locale]);
  }));
}

function languageTag(language) {
  const tag = String(language || "zh-tw").trim().toLowerCase().replaceAll("_", "-");
  if (["cn", "zh", "zh-hans", "zh-hans-cn"].includes(tag)) return "zh-cn";
  if (["tw", "zh-hant", "zh-hant-tw"].includes(tag)) return "zh-tw";
  return tag;
}

function languageFamily(tag) {
  if (tag === "zh" || tag.startsWith("zh-")) {
    const parts = tag.split("-");
    if (parts.includes("hans")) return "zh-cn";
    if (parts.includes("hant") || parts.some(part => ["tw", "hk", "mo"].includes(part))) return "zh-tw";
    return "zh-cn";
  }
  return tag.split("-")[0];
}

function lookup(dictionary, key) {
  if (!dictionary) return;
  if (Object.hasOwn(dictionary, key)) return dictionary[key];
  let value = dictionary;
  for (const part of key.split(".")) {
    if (!value || typeof value !== "object" || !Object.hasOwn(value, part)) return;
    value = value[part];
  }
  return value;
}

// Re-registering a key changes that key only. Empty values keep the previous
// translation and allow partial language packs to coexist.
export function registerTranslations(language, messages, {author = ""} = {}) {
  if (!language || !messages || typeof messages !== "object") return;
  const tag = languageTag(language);
  const entries = contributed.get(tag) ?? new Map();
  function add(object, prefix) {
    for (const [key, value] of Object.entries(object)) {
      const path = prefix + key;
      if (typeof value === "string" && value.trim()) entries.set(path, {text: value, author});
      else if (value && typeof value === "object" && !Array.isArray(value)) add(value, path + ".");
    }
  }
  add(messages, "");
  contributed.set(tag, entries);
}

function catalog(locale) {
  return globalThis.game?.i18n?.translations?.OptionalDamageBase?.[locale] ?? builtins.get(locale);
}

function candidate(key, tag, family, activeTag) {
  // Never consult Foundry's English fallback for a community key. Doing so
  // would let an English pack replace a valid Chinese translation.
  const current = globalThis.game?.i18n?.translations;
  if (tag === activeTag) {
    const text = lookup(current?.OptionalDamageCommunity, key);
    if (typeof text === "string" && text.trim()) {
      const id = "OptionalDamageCommunity." + key;
      const i18n = globalThis.game.i18n;
      return {text: i18n.has?.(id, false) ? i18n.localize(id) : text, source: "community", language: tag, author: ""};
    }
  }
  for (const language of new Set([tag, family])) {
    const entry = contributed.get(language)?.get(key);
    if (entry) return {...entry, source: "community", language};
  }
  const text = lookup(catalog(family), key);
  if (typeof text === "string") return {text, source: family === "zh-tw" ? "original" : "ai", language: family, author: ""};
}

export function translationInfo(key, locale) {
  const active = languageTag(globalThis.game?.i18n?.lang);
  const tag = languageTag(locale ?? active);
  const family = languageFamily(tag);
  return candidate(key, tag, family, active)
    ?? (family !== "en" && candidate(key, "en", "en", active))
    ?? {text: key, source: "missing", language: tag, author: ""};
}

export function t(key, data = {}, locale) {
  return translationInfo(key, locale).text.replace(/\{(\w+)\}/g, (placeholder, name) =>
    Object.hasOwn(data, name) ? String(data[name]) : placeholder);
}

export function damageTypeLabel(type, config) {
  if (type === "inherit") return t("damage.inheritType");
  const entry = translationInfo("damageType." + type);
  if (entry.source === "community") return entry.text;
  const i18n = globalThis.game?.i18n;
  const label = config?.label ?? type;
  const native = i18n?.localize?.(label) ?? label;
  if (entry.source === "missing") return native;
  // dnd5e can pre-localize CONFIG labels. Keep renamed types and installed
  // system translations, and replace the default English label on other clients.
  const name = type[0].toUpperCase() + type.slice(1);
  const systemKey = "DND5E.DAMAGE.Type." + name;
  if (i18n?.has?.(systemKey, false) || ![name, type, systemKey].includes(native)) return native;
  return entry.text;
}

export function translationCredit(locale) {
  const family = languageFamily(languageTag(locale ?? globalThis.game?.i18n?.lang));
  const sources = new Set();
  const authors = new Set();
  function collect(dictionary, prefix = "") {
    for (const [part, value] of Object.entries(dictionary)) {
      if (!prefix && part === "Credit") continue;
      const key = prefix + part;
      if (typeof value === "object") collect(value, key + ".");
      else {
        const {source, author} = translationInfo(key, locale);
        sources.add(source);
        if (author) authors.add(author);
      }
    }
  }
  collect(catalog(locales.includes(family) ? family : "en") ?? {});
  const mixed = sources.has("community");
  const key = sources.has("ai") ? (mixed ? "Credit.Mixed" : "Credit.AI")
    : mixed ? (sources.has("original") ? "Credit.MixedOriginal" : "Credit.Community") : "Credit.Original";
  const label = t(key, {}, locale);
  return authors.size ? t("Credit.By", {label, authors: [...authors].join(", ")}, locale) : label;
}
