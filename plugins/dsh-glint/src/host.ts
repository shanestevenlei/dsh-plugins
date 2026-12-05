import React from 'react'
import type { AccountSnapshot } from './account.ts'
import type { Panel } from './content.tsx'
import type { Bounds } from './geometry.ts'
import type { PrefsContext } from 'dsh-plugin-prefs/client'
import type { LocaleContext } from 'dsh-plugin-i18n/client'
import type { SessionSnapshot, WorkspaceSnapshot } from './model.ts'

interface Observable<T> {
  getSnapshot(): T
  subscribe(listener: () => void): () => void
}

interface SlotOptions {
  name: string
  id?: string
  order?: number
  key?: string
  label?: string | (() => string)
}

export type ClientContext = PrefsContext & LocaleContext & {
  get?(key: 'accountUi'): { getSnapshot(): AccountSnapshot } | undefined
  get?(key: 'pluginNavigation'): { openList(): void } | undefined
  slots: {
    inject(name: string, install: () => () => void): void
    register(options: SlotOptions, component: unknown): () => void
    subscribe(name: string, sync: () => void): () => void
    entriesOfSlot(name: string): { options: SlotOptions }[]
  }
  effect(callback: () => () => void, label?: string): void
  workspaces: {
    list: Observable<WorkspaceSnapshot>
    create?(input: { path: string }): Promise<{ workspaceId: string }>
  }
  sessions: {
    list: Observable<SessionSnapshot>
    using?<T>(id: string, options: { source: string }, body: (reference: { binding: { session: { rename(title: string): Promise<{ ok: boolean, error?: { message: string } }> } } }) => T | Promise<T>): Promise<T>
  }
  layout: { selectPanel(id: string): void }
  uiWorkspace: {
    openWorkspace(id: string): Promise<unknown>
    openSession(id: string): unknown
    startSession(id?: string, options?: { agentPreset?: string, prompt?: string, whenDraftExists?: 'append' | 'replace' }): Promise<unknown>
    pickDirectory(): Promise<string | null>
    pinSession(id: string): Promise<unknown>
    unpinSession(id: string): Promise<unknown>
    archiveSession(id: string, options?: { stopActivity?: boolean }): Promise<unknown>
    unarchiveSession(id: string): Promise<unknown>
    forkSession?(id: string, onCreated?: (id: string) => void, options?: { allowMigration?: boolean }): Promise<string>
  }
}

export function useHostSnapshot<T>(store: Observable<T>): T {
  return React.useSyncExternalStore(
    React.useCallback(listener => store.subscribe(listener), [store]),
    React.useCallback(() => store.getSnapshot(), [store]),
  )
}

export function observeFrame(frame: HTMLElement, update: (bounds: Bounds | undefined) => void): () => void {
  const sync = () => {
    if (!frame.hasAttribute('data-sidebar-collapsed') || frame.hasAttribute('data-sidebar-drawer')) {
      update(undefined)
      return
    }
    const top = Number.parseFloat(getComputedStyle(frame).getPropertyValue('--dsh-frame-top-clearance')) || 0
    update({ width: frame.clientWidth, height: frame.clientHeight, top })
  }
  const mutation = new MutationObserver(sync)
  mutation.observe(frame, { attributes: true, attributeFilter: ['data-sidebar-collapsed', 'data-sidebar-drawer', 'style'] })
  const resize = new ResizeObserver(sync)
  resize.observe(frame)
  sync()
  return () => {
    mutation.disconnect()
    resize.disconnect()
  }
}

export function readPanels(ctx: ClientContext): Panel[] {
  const main = new Set(ctx.slots.entriesOfSlot('main').map(entry => entry.options.key))
  return ctx.slots.entriesOfSlot('sidebar.panellist')
    .map(entry => entry.options)
    .sort((first, second) => (first.order ?? 0) - (second.order ?? 0))
    .flatMap(({ id, label }) => {
      if (!id || !main.has(id)) return []
      return [{ id, label: (typeof label === 'function' ? label() : label) || id }]
    })
}
