import { createHighlighterCore } from "shiki/core";
import { createJavaScriptRegexEngine } from "shiki/engine/javascript";
import { bundledLanguages } from "shiki/langs";
import { loadTheme } from "./renderThemes";
const highlighter = createHighlighterCore({
  engine: createJavaScriptRegexEngine({ forgiving: true }),
  themes: [],
  langs: [],
});
const jobs = new Map<string, Promise<unknown>>();
async function ensure(key: string, load: () => Promise<unknown>) {
  if (!jobs.has(key))
    jobs.set(
      key,
      load().catch((e) => {
        jobs.delete(key);
        throw e;
      }),
    );
  return jobs.get(key);
}
export async function tokenize(text: string, language: string, id: string) {
  const h = await highlighter;
  const name = language.toLowerCase();
  const lang = Object.hasOwn(bundledLanguages, name)
    ? (name as keyof typeof bundledLanguages)
    : "text";
  await Promise.all([
    ensure("theme/" + id, async () => h.loadTheme(await loadTheme(id))),
    lang !== "text" && ensure("lang/" + lang, () => h.loadLanguage(bundledLanguages[lang])),
  ]);
  return h.codeToTokens(text, { lang, theme: id });
}
