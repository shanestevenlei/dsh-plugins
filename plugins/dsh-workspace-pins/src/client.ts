interface WorkspaceMenuContext {
  workspaceId: string
  displayTitle: string
}

type MessageKey = 'pin' | 'unpin' | 'pinned' | 'failure'

// The build embeds the locale JSON messages in the browser script.
declare const dictionaries: Record<string, Record<MessageKey, string>>

interface WorkspacePinContext {
  locale: {
    register(namespace: string, dictionary: Record<string, Record<MessageKey, string>>): () => void
    bind(namespace: string): (key: MessageKey, params?: { name: string }) => string
    subscribe(listener: () => void): () => void
  }
  effect(install: () => () => void, label: string): void
  workspaces: {
    list: {
      getSnapshot(): { items: readonly { workspaceId: string }[] }
      subscribe(listener: () => void): () => void
    }
    insertBefore(workspaceId: string, beforeWorkspaceId?: string): Promise<unknown>
  }
  contextMenus: {
    register(menu: {
      id: string
      target: 'workspace'
      order: number
      resolve(target: WorkspaceMenuContext): readonly {
        id: string
        label: string
        failureLabel: string
        run(): Promise<void>
      }[]
    }): () => void
  }
}

interface Window {
  __ModuleLoader__: {
    load(entry: {
      id: string
      factory(): {
        name: string
        inject: readonly string[]
        apply(ctx: WorkspacePinContext): void
      }
    }): void
  }
}

/** DSH browser factory for the workspace directory context-menu contribution. */
window.__ModuleLoader__.load({
  id: 'dsh-workspace-pins',
  factory() {
    const storageKey = 'dsh-workspace-pins.ids.v1'

    function readPins(): string[] {
      try {
        const stored = globalThis.localStorage.getItem(storageKey)
        if (stored === null) return []
        const parsed: unknown = JSON.parse(stored)
        return Array.isArray(parsed) ? [...new Set(parsed.filter(id => typeof id === 'string'))] : []
      } catch (_error) {
        // The browser can deny access to storage, or the saved value can be malformed.
        return []
      }
    }

    function apply(ctx: WorkspacePinContext) {
      let pins = readPins()
      let disposed = false
      let pending = false
      let reconciliation: Promise<void> | undefined
      const pinStyles = document.createElement('style')
      ctx.effect(() => ctx.locale.register('dsh-workspace-pins', dictionaries), 'dsh-workspace-pins: translations')
      const t = ctx.locale.bind('dsh-workspace-pins')

      function updateMarkers() {
        // The built-in directory row has no slot for a status indicator.
        const selectors = pins.map(id => `[role="treeitem"][data-row-key="workspace:${CSS.escape(id)}"]::after`)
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
        const stop = ctx.locale.subscribe(updateMarkers)
        return () => {
          stop()
          pinStyles.remove()
        }
      }, 'dsh-workspace-pins: directory markers')

      async function restoreOrder() {
        const order = ctx.workspaces.list.getSnapshot().items.map(item => item.workspaceId)
        const pinned = pins.filter(id => order.includes(id))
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

      ctx.effect(() => ctx.contextMenus.register({
        id: 'dsh-workspace-pins.workspace',
        target: 'workspace',
        order: 900,
        resolve: ({ workspaceId, displayTitle }) => [{
          id: 'toggle-pin',
          label: t(pins.includes(workspaceId) ? 'unpin' : 'pin', { name: displayTitle }),
          failureLabel: t('failure'),
          run: async () => {
            pins = pins.includes(workspaceId) ? pins.filter(id => id !== workspaceId) : [workspaceId, ...pins]
            try {
              globalThis.localStorage.setItem(storageKey, JSON.stringify(pins))
            } catch (_error) {
              // Keep the pin selection in memory for this plugin instance.
            }
            updateMarkers()
            await enqueue()
          },
        }],
      }), 'dsh-workspace-pins: Workspace context menu')

      ctx.effect(() => {
        const stop = ctx.workspaces.list.subscribe(backgroundReconcile)
        backgroundReconcile()
        return () => {
          disposed = true
          stop()
        }
      }, 'dsh-workspace-pins: pin order enforcement')
    }

    return { name: 'dsh-workspace-pins', inject: ['contextMenus', 'workspaces', 'locale'], apply }
  },
})
