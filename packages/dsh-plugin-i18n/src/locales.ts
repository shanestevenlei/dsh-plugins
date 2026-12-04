import type { DefinedLocales, LocalePack } from './types.ts'

/** Use English as the source of message keys and validate every shipped pack. */
export function defineLocales<Key extends string>(
  namespace: string,
  english: LocalePack<Key>,
  translations: Record<string, LocalePack<NoInfer<Key>>>,
): DefinedLocales<Key> {
  const dictionaries: DefinedLocales<Key>['dictionaries'] = { en: english.messages }
  const expected = new Set(Object.keys(english.messages))

  for (const [locale, pack] of Object.entries(translations)) {
    if (locale === 'en') throw new Error(`${namespace}: English is already defined`)
    const actual = new Set(Object.keys(pack.messages))
    const missing = [...expected].filter(key => !actual.has(key))
    const extra = [...actual].filter(key => !expected.has(key))
    if (missing.length || extra.length) {
      throw new Error(`${namespace}/${locale}: missing keys [${missing.join(', ')}], extra keys [${extra.join(', ')}]`)
    }
    dictionaries[locale] = pack.messages
  }

  return { namespace, dictionaries }
}
