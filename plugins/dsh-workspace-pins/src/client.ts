import { installLocales, type LocaleContext } from 'dsh-plugin-i18n/client'
import { openPrefs, type PrefsContext } from 'dsh-plugin-prefs/client'
import { PIN_LOCALES } from './i18n.ts'
import { PIN_FIELDS, PIN_NAMESPACE } from './prefs.ts'

const legacyKey = 'dsh-workspace-pins.ids.v1'

interface WorkspaceMenuContext {
  workspaceId: string
  displayTitle: string
}

interface WorkspaceMenuServices {
  effect(install: () => () => void, label: string): void
  contextMenus: {
    register(menu: {
      id: string
      target: 'workspace'
      order: number
      resolve(target: WorkspaceMenuContext): readonly PinAction[]
    }): () => void
  }
}

interface PinAction {
  id: string
  label: string
  failureLabel: string
  run(): Promise<void>
}

interface WorkspacePinContext extends LocaleContext, PrefsContext {
  inject(services: ['contextMenus'], apply: (ctx: WorkspaceMenuServices) => void): void
  workspaces: {
    list: {
      getSnapshot(): { items: readonly { workspaceId: string; title?: string; path: string }[] }
      subscribe(listener: () => void): () => void
    }
    insertBefore(workspaceId: string, beforeWorkspaceId?: string): Promise<unknown>
  }
}

function apply(ctx: WorkspacePinContext) {
  const form = ctx.configForms?.get(PIN_NAMESPACE)
  const prefs = openPrefs(ctx, {
    namespace: PIN_NAMESPACE,
    fields: PIN_FIELDS,
    adopt() {
      const user = form?.getSnapshot().user
      // A profile that has saved pins (including an empty list) owns the order.
      if (user && typeof user === 'object' && ('schemaVersion' in user || 'pinnedIds' in user)) return
      const raw = globalThis.localStorage.getItem(legacyKey)
      if (raw === null) return
      const pinnedIds: unknown = JSON.parse(raw)
      if (Array.isArray(pinnedIds)) return { pinnedIds }
    },
    adoptCleanup: () => globalThis.localStorage.removeItem(legacyKey),
  }, { cache: false, debounceMs: 0 })
  const { t, subscribe: subscribeLocale } = installLocales(ctx, PIN_LOCALES)
  let disposed = false
  let pending = false
  let reconciliation: Promise<void> | undefined
  const pinStyles = document.createElement('style')

  function updateMarkers() {
    // The built-in directory row has no slot for a status indicator.
    const selectors = prefs.read().pinnedIds.map(id => `[role="treeitem"][data-row-key="workspace:${CSS.escape(id)}"]::after`)
    pinStyles.textContent = selectors.length === 0 ? '' : `${selectors.join(',\n')} {
      content: "📌" / "${t('pinned')}";
      flex: none;
      font-size: 12px;
      line-height: 1;
      pointer-events: none;
    }`
  }

  ctx.effect(() => {
    updateMarkers()
    document.head.append(pinStyles)
    const stop = subscribeLocale(updateMarkers)
    return () => {
      stop()
      pinStyles.remove()
    }
  }, 'dsh-workspace-pins: directory markers')

  async function restoreOrder() {
    const order = ctx.workspaces.list.getSnapshot().items.map(item => item.workspaceId)
    const pinned = prefs.read().pinnedIds.filter(id => order.includes(id))
    if (pinned.every((id, index) => order[index] === id)) return

    let anchor = order.find(id => !pinned.includes(id))
    for (let index = pinned.length - 1; index >= 0 && !disposed; index--) {
      const id = pinned[index]
      await ctx.workspaces.insertBefore(id, anchor)
      anchor = id
    }
  }

  function enqueue() {
    if (disposed) return
    pending = true
    reconciliation ??= Promise.resolve().then(async () => {
      while (pending && !disposed) {
        pending = false
        await restoreOrder()
      }
    }).finally(() => {
      reconciliation = undefined
      if (pending && !disposed) backgroundReconcile()
    })
    return reconciliation
  }

  function backgroundReconcile() {
    if (disposed || reconciliation) {
      pending = !disposed
      return
    }
    void enqueue()?.catch(error => console.warn('[dsh-workspace-pins] restoring directory order failed', error))
  }

  function pinAction({ workspaceId, displayTitle }: WorkspaceMenuContext): PinAction {
    return {
      id: 'toggle-pin',
      label: t(prefs.read().pinnedIds.includes(workspaceId) ? 'unpin' : 'pin', { name: displayTitle }),
      failureLabel: t('failure'),
      run: async () => {
        const pins = prefs.read().pinnedIds
        const pinnedIds = pins.includes(workspaceId) ? pins.filter(id => id !== workspaceId) : [workspaceId, ...pins]
        const write = prefs.update({ pinnedIds })
        await Promise.all([write, enqueue()])
      },
    }
  }

  let nativeMenu = false
  let legacyButton: HTMLButtonElement | undefined
  function closeLegacyMenu() {
    legacyButton?.remove()
    legacyButton = undefined
  }

  function openLegacyMenu(event: MouseEvent) {
    closeLegacyMenu()
    if (nativeMenu || event.defaultPrevented || form?.getSnapshot().status === 'loading') return
    const prefix = 'workspace:'
    const row = (event.target as Element | null)?.closest?.('[role="treeitem"][data-row-key^="workspace:"]')
    const id = row?.getAttribute('data-row-key')?.slice(prefix.length)
    const workspace = ctx.workspaces.list.getSnapshot().items.find(item => item.workspaceId === id)
    if (!workspace) return

    event.preventDefault()
    const action = pinAction({
      workspaceId: workspace.workspaceId,
      displayTitle: workspace.title || workspace.path,
    })
    const button = document.createElement('button')
    button.type = 'button'
    button.textContent = action.label
    button.style.cssText = `position:fixed;z-index:2147483647;max-width:calc(100vw - 8px);
      padding:6px 10px;border:1px solid ButtonBorder;border-radius:6px;
      background:ButtonFace;color:ButtonText;font:inherit;text-align:start;cursor:pointer;`
    button.addEventListener('click', () => {
      closeLegacyMenu()
      void action.run().catch(error => console.warn(`[dsh-workspace-pins] ${action.failureLabel}`, error))
    })
    legacyButton = button
    document.body.append(button)
    const { width, height } = button.getBoundingClientRect()
    button.style.left = `${Math.max(0, Math.min(event.clientX, document.documentElement.clientWidth - width))}px`
    button.style.top = `${Math.max(0, Math.min(event.clientY, document.documentElement.clientHeight - height))}px`
    button.focus({ preventScroll: true })
  }

  ctx.effect(() => {
    function closeOutside(event: PointerEvent) {
      if (event.target !== legacyButton) closeLegacyMenu()
    }
    function closeOnKey(event: KeyboardEvent) {
      if (event.key === 'Escape' || event.key === 'Tab') closeLegacyMenu()
    }
    document.addEventListener('contextmenu', openLegacyMenu)
    document.addEventListener('pointerdown', closeOutside, true)
    document.addEventListener('keydown', closeOnKey)
    return () => {
      document.removeEventListener('contextmenu', openLegacyMenu)
      document.removeEventListener('pointerdown', closeOutside, true)
      document.removeEventListener('keydown', closeOnKey)
      closeLegacyMenu()
    }
  }, 'dsh-workspace-pins: legacy workspace context menu')

  ctx.inject(['contextMenus'], menuCtx => {
    menuCtx.effect(() => {
      const unregister = menuCtx.contextMenus.register({
        id: 'dsh-workspace-pins.workspace',
        target: 'workspace',
        order: 900,
        resolve: target => form?.getSnapshot().status === 'loading' ? [] : [pinAction(target)],
      })
      nativeMenu = true
      closeLegacyMenu()
      return () => {
        nativeMenu = false
        unregister()
      }
    }, 'dsh-workspace-pins: workspace context menu')
  })

  ctx.effect(() => {
    const stop = ctx.workspaces.list.subscribe(backgroundReconcile)
    const stopPrefs = prefs.subscribe(() => {
      updateMarkers()
      backgroundReconcile()
    })
    backgroundReconcile()
    return () => {
      disposed = true
      stopPrefs()
      stop()
      prefs.dispose()
    }
  }, 'dsh-workspace-pins: pin order enforcement')
}

export const name = PIN_NAMESPACE
export const inject = ['workspaces', 'locale', 'configForms']
export { apply }
