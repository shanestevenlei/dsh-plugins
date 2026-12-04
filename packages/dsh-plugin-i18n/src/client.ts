import type { DefinedLocales, Translate } from './types.ts'

export interface LocaleContext {
  readonly locale: {
    register(namespace: string, dictionaries: Record<string, Readonly<Record<string, string>>>): () => void
    bind(namespace: string): Translate
    getSnapshot(): { readonly active: string; readonly revision: number }
    subscribe(listener: () => void): () => void
  }
  effect(install: () => () => void, label: string): unknown
}

/** Register through DSH and keep the dictionaries tied to the plugin's lifetime. */
export function installLocales<Key extends string>(ctx: LocaleContext, locales: DefinedLocales<Key>) {
  const { namespace, dictionaries } = locales
  ctx.effect(() => ctx.locale.register(namespace, dictionaries), `${namespace}: translations`)

  const t: Translate<Key> = ctx.locale.bind(namespace)
  return {
    t,
    getSnapshot: () => ctx.locale.getSnapshot().revision,
    subscribe: (listener: () => void) => ctx.locale.subscribe(listener),
  }
}
