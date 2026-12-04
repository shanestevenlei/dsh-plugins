import de from '../locale/de.json'
import en from '../locale/en.json'
import es from '../locale/es.json'
import fr from '../locale/fr.json'
import ja from '../locale/ja.json'
import pt from '../locale/pt.json'
import ru from '../locale/ru.json'
import zh from '../locale/zh.json'
import { defineLocales, type Translate as BoundTranslate } from 'dsh-plugin-i18n'

export const PANEL_LOCALES = defineLocales('dsh-panel-grid', en, { de, es, fr, ja, pt, ru, zh })
export type Translate = BoundTranslate<keyof typeof en.messages>
