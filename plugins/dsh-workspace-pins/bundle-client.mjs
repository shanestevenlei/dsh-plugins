import { readdir, readFile, writeFile } from 'node:fs/promises'
import { minify } from 'terser'

const localeDir = new URL('./locale/', import.meta.url)
const locales = (await readdir(localeDir)).filter(file => file.endsWith('.json')).sort()
const dictionaries = Object.fromEntries(await Promise.all(locales.map(async file => {
  const { messages } = JSON.parse(await readFile(new URL(file, localeDir), 'utf8'))
  return [file.slice(0, -5), messages]
})))

const entry = new URL('./client.js', import.meta.url)
const source = await readFile(entry, 'utf8')
const { code } = await minify(`(() => { const dictionaries = ${JSON.stringify(dictionaries)};\n${source}\n})();`)
await writeFile(entry, `${code}\n`)
