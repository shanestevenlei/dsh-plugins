import React from 'react'
import * as primitives from '@deepseek-ai/dsh-client-ui-primitives'
import { openPrefs, type PrefsContext } from 'dsh-plugin-prefs/client'
import { createModel, type Model, type Panel } from './model.ts'
import { PANEL_PREFS } from './prefs.ts'
import { installSidebar, type SidebarContext } from './sidebar.ts'
import { createSettings, settingsCss, type RenderFactorySlot } from './settings.ts'
import { installLocales, type LocaleContext } from 'dsh-plugin-i18n/client'
import { PANEL_LOCALES, type Translate } from './i18n.ts'

const NAMESPACE = 'dsh-panel-grid'

type SlotsService = SidebarContext['slots'] & {
  inject(name: string, install: () => () => void): void
  register(options: { name: string; id?: string; order?: number; label?: () => string; key?: string }, component: unknown): () => void
}

type PluginsSubject =
  | { readonly kind: 'bundle'; readonly pkg: { readonly name: string } }
  | { readonly kind: 'row'; readonly pkg: { readonly name: string } }
  | { readonly kind: 'item'; readonly id: string }

type ClientContext = SidebarContext & PrefsContext & LocaleContext & {
  slots: SlotsService
}

type ClientHost = {
  React: typeof import('react')
  primitives: typeof import('@deepseek-ai/dsh-client-ui-primitives')
  useTranslate: () => Translate
  renderPanelIcon: (panel: Panel, renderFactorySlot?: RenderFactorySlot) => React.ReactNode
}

type SettingsComponent = (props: { renderFactorySlot?: RenderFactorySlot }) => React.ReactNode

/**
 * DSH browser plugin for the sidebar panel grid. The build wraps this module
 * in the loader call, so the export is the factory result itself.
 */
export default {
  name: NAMESPACE,
  inject: ['slots', 'locale', 'configForms'],
  apply(ctx: ClientContext) {
    const prefs = openPrefs(ctx, PANEL_PREFS)
    ctx.effect(() => () => prefs.dispose(), `${NAMESPACE}: preferences`)
    const model: Model = createModel({ prefs, useSyncExternalStore: React.useSyncExternalStore })

    const i18n = installLocales(ctx, PANEL_LOCALES)
    const { t } = i18n

    const host: ClientHost = {
      React,
      primitives,
      useTranslate: () => {
        React.useSyncExternalStore(i18n.subscribe, i18n.getSnapshot)
        return t
      },
      renderPanelIcon(panel, renderFactorySlot) {
        return renderFactorySlot?.('sidebar.panel.icon', { id: panel.id, size: 16, active: false }, {
          fallback: React.createElement('span', { 'aria-hidden': true }, panel.label.slice(0, 1)),
        })
      },
    }

    installSidebar(ctx, host, model)
    const Settings: SettingsComponent = createSettings(host, model)

    ctx.effect(() => {
      const style = document.createElement('style')
      style.dataset.dshPanelGrid = 'settings'
      style.textContent = settingsCss
      document.head.append(style)
      return () => style.remove()
    }, `${NAMESPACE}: settings styles`)

    ctx.slots.inject('settings.section', () => ctx.slots.register({
      name: 'settings.section',
      id: NAMESPACE,
      order: 70,
      label: () => t('title'),
    }, Settings))

    // The plugin's own page in the plugin manager shows the same controls, so
    // a person who opened the plugin never has to find the settings list.
    type DetailProps = { subject?: PluginsSubject }
    const DetailSettings = ({ subject, renderFactorySlot }: DetailProps & { renderFactorySlot?: RenderFactorySlot }) => {
      const translate = host.useTranslate()
      return subject?.kind === 'bundle' && subject.pkg.name === NAMESPACE
        ? React.createElement('section', { className: 'dpg-detail', 'data-dpg-detail': '', 'data-dpg': '' },
          React.createElement('h4', { className: 'dpg-detail-title' }, translate('title')),
          React.createElement(Settings, { renderFactorySlot }))
        : null
    }
    ctx.slots.inject('plugins.detail.section', () => ctx.slots.register({
      name: 'plugins.detail.section',
      id: NAMESPACE,
      order: 60,
      label: () => t('title'),
    }, DetailSettings))
  },
}
