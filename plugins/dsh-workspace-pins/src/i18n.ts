import de from '../locale/de.json'
import en from '../locale/en.json'
import es from '../locale/es.json'
import fr from '../locale/fr.json'
import ja from '../locale/ja.json'
import pt from '../locale/pt.json'
import ru from '../locale/ru.json'
import zh from '../locale/zh.json'
import { defineLocales } from 'dsh-plugin-i18n'
import { PIN_NAMESPACE } from './prefs.ts'

export const PIN_LOCALES = defineLocales(PIN_NAMESPACE, en, { de, es, fr, ja, pt, ru, zh })
