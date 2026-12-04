export interface LocalePack<Key extends string = string> {
  readonly messages: Readonly<Record<Key, string>>
}

export type Translate<Key extends string = string> = (
  key: Key,
  params?: Record<string, string | number>,
) => string

export interface DefinedLocales<Key extends string = string> {
  readonly namespace: string
  readonly dictionaries: Record<string, Readonly<Record<Key, string>>>
}
