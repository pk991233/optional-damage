import {readFile} from "node:fs/promises";
import {loadCatalogs} from "../scripts/i18n.mjs";

export async function readCatalog(language) {
  const file = new URL("../scripts/locales/" + language + ".json", import.meta.url);
  return JSON.parse(await readFile(file, "utf8")).OptionalDamageBase[language];
}

await loadCatalogs(async url => JSON.parse(await readFile(url, "utf8")));
