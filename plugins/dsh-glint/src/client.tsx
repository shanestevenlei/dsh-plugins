import React from 'react'
import { Button, Modal } from '@deepseek-ai/dsh-client-ui-primitives'
import { installLocales } from 'dsh-plugin-i18n/client'
import { openPrefs } from 'dsh-plugin-prefs/client'
import { GLINT_LOCALES, type Translate } from './i18n.ts'
import { NAMESPACE, SPEC, positionPatch, toConfig, type GlintPrefs } from './prefs.ts'
import { Detail, Preferences } from './content.tsx'
import { detailPlacement, fanLayout, magnet, menuPlacement, placeLauncher, type Bounds, type Position, type Size } from './geometry.ts'
import { Icon } from './icons.tsx'
import { currentWorkspaceId, panelEntryLabel, visibleEntries, type DockConfig, type EntryId, type SessionItem } from './model.ts'
import { observeFrame, readPanels, useHostSnapshot, type ClientContext } from './host.ts'
import { styles } from './styles.ts'

const HANDLE_SIZE = { width: 48, height: 48 }
const MARGIN = 12
const IDLE_DELAY = 3200
const CLOSE_DELAY = 190
const OFFSETS = new Map([['ArrowLeft', [-16, 0]], ['ArrowRight', [16, 0]], ['ArrowUp', [0, -16]], ['ArrowDown', [0, 16]]])

interface Drag {
  pointer: number
  startX: number
  startY: number
  offsetX: number
  offsetY: number
  moved: boolean
}

function useSize(ref: React.RefObject<HTMLElement | null>): Size {
  const [size, setSize] = React.useState({ width: 0, height: 0 })
  React.useLayoutEffect(() => {
    const element = ref.current
    if (!element) return
    const sync = () => {
      const { offsetWidth: width, offsetHeight: height } = element
      setSize(previous => width === previous.width && height === previous.height ? previous : { width, height })
    }
    sync()
    const observer = new ResizeObserver(sync)
    observer.observe(element)
    return () => observer.disconnect()
  }, [ref])
  return size
}

type RenderFactorySlot = (name: string, owner: { id: string; size: number; active: boolean }, options: { fallback: React.ReactNode }) => React.ReactNode

function GlintLauncher({ ctx, bounds, config, prefs, status, t, renderFactorySlot }: {
  ctx: ClientContext; bounds: Bounds; config: DockConfig; prefs: GlintPrefs; status: string; t: Translate
  renderFactorySlot?: RenderFactorySlot
}) {
  const stageRef = React.useRef<HTMLDivElement>(null)
  const launcherRef = React.useRef<HTMLDivElement>(null)
  const quickRef = React.useRef<HTMLDivElement>(null)
  const detailRef = React.useRef<HTMLDivElement>(null)
  const triggerRef = React.useRef<HTMLButtonElement>(null)
  const entryRef = React.useRef<HTMLButtonElement | null>(null)
  const drag = React.useRef<Drag | null>(null)
  const moved = React.useRef(false)
  const closeTimer = React.useRef<number | undefined>(undefined)
  const hoverTimer = React.useRef<number | undefined>(undefined)
  const idleTimer = React.useRef<number | undefined>(undefined)
  const alive = React.useRef(false)
  const inFlight = React.useRef(false)
  const [dragPosition, setDragPosition] = React.useState<Position>()
  const [idlePosition, setIdlePosition] = React.useState<Position>()
  const [open, setOpen] = React.useState(false)
  const [pinned, setPinned] = React.useState(false)
  const [entry, setEntry] = React.useState<EntryId>()
  const [detailVisible, setDetailVisible] = React.useState(false)
  const [pending, setPending] = React.useState(false)
  const [error, setError] = React.useState('')
  const [stopRow, setStopRow] = React.useState<SessionItem>()
  const [focusEntry, setFocusEntry] = React.useState(false)
  const [focusDetail, setFocusDetail] = React.useState(false)
  const [hint, setHint] = React.useState<EntryId>()
  const [panels, setPanels] = React.useState(() => readPanels(ctx))
  const workspaces = useHostSnapshot(ctx.workspaces.list)
  const sessions = useHostSnapshot(ctx.sessions.list)
  const dock = config.mode === 'dock'
  const positionKey = dock ? 'dock' : 'button'
  const entries = visibleEntries(config)
  const quickSize = useSize(quickRef)
  const detailSize = useSize(detailRef)
  const rawPosition = dragPosition ?? idlePosition ?? config[positionKey] ?? { x: 16, y: bounds.height * (dock ? .38 : .47), edge: 'left' }
  const dockLength = entries.length * 44 + 38
  const dockSize = rawPosition.edge === 'bottom'
    ? { width: Math.min(dockLength, bounds.width - MARGIN * 2), height: 54 }
    : { width: 54, height: Math.min(dockLength, bounds.height - bounds.top - MARGIN * 2) }
  const position = placeLauncher(rawPosition, bounds, dock ? dockSize : HANDLE_SIZE)
  const idle = !dock && idlePosition !== undefined
  const fan = config.mode === 'fan' ? fanLayout(entries.length, position, bounds) : undefined
  const menu = config.mode === 'menu' ? menuPlacement(position, bounds, quickSize) : undefined
  const anchor = fan ?? { left: menu?.left ?? 0, top: menu?.top ?? 0, ...quickSize }
  const placement = detailPlacement(anchor, entryRef.current?.offsetTop ?? 0,
    position, bounds, detailSize, dock && position.edge === 'bottom')

  const cancelTimers = React.useCallback(() => {
    window.clearTimeout(closeTimer.current)
    window.clearTimeout(hoverTimer.current)
    window.clearTimeout(idleTimer.current)
  }, [])

  const close = React.useCallback(() => {
    cancelTimers()
    setOpen(false)
    setPinned(false)
    setDetailVisible(false)
    setError('')
  }, [cancelTimers])

  React.useEffect(() => {
    alive.current = true
    return () => { alive.current = false; cancelTimers() }
  }, [cancelTimers])

  React.useEffect(() => {
    const sync = () => setPanels(readPanels(ctx))
    sync()
    const stopPanels = ctx.slots.subscribe('sidebar.panellist', sync)
    const stopMain = ctx.slots.subscribe('main', sync)
    return () => { stopPanels(); stopMain() }
  }, [ctx])

  React.useLayoutEffect(() => {
    if (focusEntry && open) {
      quickRef.current?.querySelector<HTMLElement>('[data-entry]')?.focus({ preventScroll: true })
      setFocusEntry(false)
    }
  }, [focusEntry, open])

  React.useLayoutEffect(() => {
    if (focusDetail && detailVisible) {
      const surface = detailRef.current
      const first = surface?.querySelector<HTMLElement>('input, button:not([disabled])')
      ;(first ?? surface)?.focus({ preventScroll: true })
      setFocusDetail(false)
    }
  }, [focusDetail, detailVisible, entry])

  React.useEffect(() => {
    close()
    setIdlePosition(undefined)
  }, [config.mode, close])

  function focusLauncher() {
    if (!dock) triggerRef.current?.focus({ preventScroll: true })
    else {
      const target = entryRef.current?.isConnected ? entryRef.current : quickRef.current?.querySelector<HTMLButtonElement>('.glint-grip')
      target?.focus({ preventScroll: true })
    }
  }

  function scheduleIdle() {
    window.clearTimeout(idleTimer.current)
    if (dock || idle || pinned) return
    idleTimer.current = window.setTimeout(() => {
      if (drag.current || launcherRef.current?.matches(':hover') || launcherRef.current?.querySelector(':focus-visible, input:focus')) return
      close()
      const edge = position.edge === 'free' ? (position.x + 24 < bounds.width / 2 ? 'left' : 'right') : position.edge
      setIdlePosition({ ...position, edge })
    }, IDLE_DELAY)
  }

  React.useEffect(() => {
    scheduleIdle()
    return () => window.clearTimeout(idleTimer.current)
  }, [dock, idle, pinned, position.x, position.y, position.edge, bounds.width])

  React.useEffect(() => {
    if (!open && !detailVisible) return
    const onOutside = (event: PointerEvent) => {
      if (stageRef.current?.contains(event.target as Node)) return
      close()
      scheduleIdle()
    }
    const onEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return
      event.preventDefault()
      event.stopPropagation()
      close()
      focusLauncher()
    }
    document.addEventListener('pointerdown', onOutside, true)
    document.addEventListener('keydown', onEscape, true)
    return () => {
      document.removeEventListener('pointerdown', onOutside, true)
      document.removeEventListener('keydown', onEscape, true)
    }
  }, [open, detailVisible, dock, idle, position.x, position.y, position.edge])

  function showEntry(id: EntryId, button: HTMLButtonElement, clicked = false, keyboard = false) {
    if (drag.current?.moved) return
    entryRef.current = button
    if (id === 'new') {
      if (clicked) {
        setDetailVisible(false)
        void navigate(() => ctx.uiWorkspace.startSession(currentWorkspaceId(sessions, workspaces)))
      }
      return
    }
    setEntry(id)
    if (entry !== id) setStopRow(undefined)
    if (entry !== id || !detailVisible) setError('')
    if (clicked) setPinned(true)
    if (clicked && (keyboard || id === 'workspaces' || id === 'panels' || id === 'sessions')) setFocusDetail(true)
    setDetailVisible(true)
  }

  function activeRefusal(cause: unknown) {
    const reason = cause as { name?: string, rpcError?: { code?: string } }
    return reason?.name === 'WorkspaceArchiveError' && reason.rpcError?.code === 'workspace/session-active'
  }

  function report(cause: unknown) {
    if (alive.current) setError(cause instanceof Error ? cause.message : String(cause))
  }

  function addWorkspace() {
    void navigate(async () => {
      const path = await ctx.uiWorkspace.pickDirectory()
      if (!path) return
      const created = await ctx.workspaces.create?.({ path })
      if (created?.workspaceId) await ctx.uiWorkspace.openWorkspace(created.workspaceId)
    })
  }

  function togglePin(row: SessionItem) {
    const action = row.pinned ? ctx.uiWorkspace.unpinSession(row.id) : ctx.uiWorkspace.pinSession(row.id)
    void action.catch(report)
  }

  function toggleArchive(row: SessionItem) {
    setStopRow(undefined)
    const action = row.archived ? ctx.uiWorkspace.unarchiveSession(row.id) : ctx.uiWorkspace.archiveSession(row.id)
    void action.catch(cause => {
      if (activeRefusal(cause)) {
        setStopRow(row)
        return
      }
      report(cause)
    })
  }

  function stopAndArchive(row: SessionItem) {
    setStopRow(undefined)
    void navigate(() => ctx.uiWorkspace.archiveSession(row.id, { stopActivity: true }))
  }

  function renameSession(row: SessionItem, title: string) {
    if (!ctx.sessions.using) return
    // Called on the service, never through a detached reference: `using` reads `this.retain`.
    void Promise.resolve(ctx.sessions.using(row.id, { source: 'glint' }, reference => reference.binding.session.rename(title)))
      .then(result => {
        if (result && typeof result === 'object' && 'ok' in result && !result.ok) throw new Error(result.error?.message ?? 'rename failed')
      })
      .catch(report)
  }

  function forkSession(row: SessionItem) {
    if (!ctx.uiWorkspace.forkSession) return
    void navigate(() => ctx.uiWorkspace.forkSession!(row.id, undefined, { allowMigration: false }))
  }

  function copySessionId(row: SessionItem) {
    void navigator.clipboard.writeText(row.id).catch(report)
  }

  async function navigate(action: () => unknown) {
    if (inFlight.current) return
    inFlight.current = true
    setPending(true)
    setError('')
    const source = entryRef.current
    try {
      await action()
      if (alive.current && entryRef.current === source) close()
    } catch (cause) {
      if (alive.current && entryRef.current === source) setError(cause instanceof Error ? cause.message : String(cause))
    } finally {
      inFlight.current = false
      if (alive.current) setPending(false)
    }
  }

  function scheduleClose() {
    window.clearTimeout(closeTimer.current)
    if (pinned) return
    closeTimer.current = window.setTimeout(() => {
      if (launcherRef.current?.matches(':hover') || detailRef.current?.contains(document.activeElement)) return
      close()
      scheduleIdle()
    }, CLOSE_DELAY)
  }

  function savePosition(next: Position) {
    void prefs.update(positionPatch(positionKey, next))
  }

  function beginDrag(event: React.PointerEvent<HTMLButtonElement>) {
    if (event.button !== 0 || !event.isPrimary || drag.current) return
    moved.current = false
    drag.current = { pointer: event.pointerId, startX: event.clientX, startY: event.clientY,
      offsetX: event.clientX - position.x, offsetY: event.clientY - position.y, moved: false }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function dragTo(event: React.PointerEvent<HTMLButtonElement>) {
    const current = drag.current
    const stage = stageRef.current?.getBoundingClientRect()
    if (!stage || !current || current.pointer !== event.pointerId) return
    if (!current.moved && Math.hypot(event.clientX - current.startX, event.clientY - current.startY) < 5) return
    if (!current.moved) close()
    current.moved = true
    const edge = magnet(event.clientX - stage.left, event.clientY - stage.top, bounds)
    setDragPosition({ x: event.clientX - current.offsetX, y: event.clientY - current.offsetY, edge })
  }

  function endDrag(event: React.PointerEvent<HTMLButtonElement>) {
    const current = drag.current
    if (!current || current.pointer !== event.pointerId) return
    drag.current = null
    moved.current = current.moved
    if (current.moved && event.type !== 'pointercancel') savePosition(position)
    setDragPosition(undefined)
    scheduleIdle()
  }

  function moveByKey(event: React.KeyboardEvent<HTMLButtonElement>) {
    const offset = OFFSETS.get(event.key)
    if (!offset) return
    event.preventDefault()
    close()
    const [dx, dy] = offset
    const size = dock ? dockSize : HANDLE_SIZE
    const x = position.x + dx
    const y = position.y + dy
    const edge = dy > 0 && y + size.height >= bounds.height - MARGIN ? 'bottom'
      : dx < 0 && x <= MARGIN ? 'left'
      : dx > 0 && x + size.width >= bounds.width - MARGIN ? 'right' : 'free'
    const nextY = dock && position.edge === 'bottom' && dy < 0 ? y - dockLength + 54 : y
    savePosition({ x, y: nextY, edge })
  }

  const handles = { onPointerDown: beginDrag, onPointerMove: dragTo, onPointerUp: endDrag, onPointerCancel: endDrag,
    onLostPointerCapture: endDrag, onKeyDown: moveByKey }

  function wake(focus: boolean) {
    setIdlePosition(undefined)
    if (focus) window.requestAnimationFrame(() => triggerRef.current?.focus({ preventScroll: true }))
  }

  return <div ref={stageRef} data-dsh-glint="" data-mode={config.mode} data-edge={position.edge} style={{ '--glint-top': `${bounds.top}px` } as React.CSSProperties}>
    {idle && <button className="glint-wake" type="button" aria-label={t('wake')} data-edge={position.edge}
      style={{ left: position.edge === 'bottom' ? position.x : position.edge === 'left' ? -HANDLE_SIZE.width / 2 : bounds.width - HANDLE_SIZE.width / 2,
        top: position.edge === 'bottom' ? bounds.height - HANDLE_SIZE.height / 2 : position.y }}
      onPointerEnter={event => { if (event.pointerType === 'mouse') wake(false) }} onClick={() => wake(true)}><Icon name="spark" /></button>}
    <div ref={launcherRef} data-glint-launcher="" data-open={dock || open} data-dragging={Boolean(dragPosition)} data-idle={idle}
      inert={idle} style={{ left: position.x, top: position.y }}
      onPointerEnter={() => { window.clearTimeout(closeTimer.current); window.clearTimeout(idleTimer.current) }}
      onPointerLeave={() => {
        window.clearTimeout(hoverTimer.current)
        scheduleIdle()
        scheduleClose()
      }}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) scheduleIdle()
      }}>
      {!dock && <button ref={triggerRef} className="glint-trigger" type="button" aria-label={t('expand')} aria-expanded={open}
        aria-controls="glint-entries" {...handles}
        onPointerEnter={event => { if (event.pointerType === 'mouse' && !drag.current) setOpen(true) }}
        onClick={event => {
          if (event.detail && moved.current) { moved.current = false; return }
          if (pinned) { close(); scheduleIdle(); return }
          setPinned(true)
          setOpen(true)
          if (!event.detail) setFocusEntry(true)
        }}><Icon name="spark" /></button>}
      <div ref={quickRef} id="glint-entries" className="glint-quick" role="group" aria-label={t('shortcuts')}
        inert={!dock && !open} data-side={menu?.side} style={fan ? { left: fan.left, top: fan.top, width: fan.width, height: fan.height } : menu ? { left: menu.left, top: menu.top } : undefined}>
        {dock && <button type="button" className="glint-grip" aria-label={t('move')} {...handles} />}
        {fan && <svg className="glint-fan-track" viewBox={`0 0 ${fan.width} ${fan.height}`} aria-hidden="true">
          <path className="glint-rim" d={fan.rim} /><path className="glint-guide" d={fan.guide} />
        </svg>}
        {entries.map((id, index) => {
          const point = fan?.points[index]
          const label = id === 'panels' ? panelEntryLabel(panels, t('panels')) : t(id)
          return <button key={id} type="button" className="glint-entry" data-entry={id} disabled={id === 'new' && pending} aria-haspopup={id === 'new' ? undefined : 'dialog'}
            aria-label={label} title={config.mode === 'menu' ? undefined : label} aria-expanded={id === 'new' ? undefined : detailVisible && id === entry}
            aria-controls={detailVisible && id === entry ? 'glint-details' : undefined}
            style={point ? { left: point.x, top: point.y, '--from-x': `${point.fromX}px`, '--from-y': `${point.fromY}px`, '--glint-delay': `${index * 18}ms` } as React.CSSProperties : undefined}
            onPointerEnter={event => {
              if (event.pointerType !== 'mouse' || drag.current || (pinned && detailRef.current?.contains(document.activeElement))) return
              const button = event.currentTarget
              window.clearTimeout(hoverTimer.current)
              if (id === 'new') {
                hoverTimer.current = window.setTimeout(() => {
                  setDetailVisible(false)
                  setHint('new')
                }, 60)
                return
              }
              hoverTimer.current = window.setTimeout(() => {
                setHint(undefined)
                showEntry(id, button)
              }, detailVisible ? 75 : 85)
            }} onPointerLeave={() => { window.clearTimeout(hoverTimer.current); setHint(undefined) }}
            onFocus={() => { if (id === 'new') setHint('new') }}
            onBlur={() => setHint(undefined)}
            onClick={event => {
              window.clearTimeout(hoverTimer.current)
              showEntry(id, event.currentTarget, true, event.detail === 0)
            }}>
            <Icon name={id} />{config.mode === 'menu' && <><span>{label}</span>{id !== 'new' && <span className="glint-arrow"><Icon name="right" /></span>}</>}
            {id === 'new' && hint === 'new' && <span className="glint-hint" role="tooltip">{label}</span>}
          </button>
        })}
      </div>
      {!detailVisible && error && <p role="alert" className="glint-error glint-error-floating">{error}</p>}
      <div ref={detailRef} id="glint-details" className="glint-detail" data-visible={detailVisible} data-side={placement.side}
        inert={!detailVisible} role="dialog" aria-label={entry ? (entry === 'panels' ? panelEntryLabel(panels, t('panels')) : t(entry)) : undefined} tabIndex={-1}
        style={{ left: placement.left, top: placement.top }} onPointerEnter={() => window.clearTimeout(hoverTimer.current)}>
        {entry === 'preferences' && <Preferences key="preferences" config={config} status={status} t={t}
          update={patch => { void prefs.update(patch) }} reset={() => { void prefs.reset() }} />}
        {entry && entry !== 'preferences' && (detailVisible || (entry !== 'account' && entry !== 'workspaces')) && <Detail key={entry} entry={entry} workspaces={workspaces} sessions={sessions} panels={panels}
          t={t} accountAnchor={entryRef.current} accountUi={ctx.get?.('accountUi')} onAccountSelected={close}
          pending={pending} openWorkspace={id => { void navigate(() => ctx.uiWorkspace.openWorkspace(id)) }}
          openSession={id => { void navigate(() => ctx.uiWorkspace.openSession(id)) }}
          renderPanelIcon={id => {
            const fallback = <Icon name="panels" />
            return renderFactorySlot?.('sidebar.panel.icon', { id, size: 18, active: false }, { fallback }) ?? fallback
          }}
          selectPanel={id => { void navigate(() => ctx.layout.selectPanel(id)) }}
          addWorkspace={addWorkspace}
          browsePlugins={ctx.get?.('pluginNavigation') ? () => { ctx.get?.('pluginNavigation')?.openList(); close() } : undefined}
          createPlugin={() => { close(); void ctx.uiWorkspace.startSession(undefined, { agentPreset: 'cordis', whenDraftExists: 'append' }).catch(report) }}
          pinSession={togglePin}
          archiveSession={toggleArchive}
          renameSession={ctx.sessions.using ? renameSession : undefined}
          forkSession={ctx.uiWorkspace.forkSession ? forkSession : undefined}
          copySessionId={copySessionId}
          />}
        {error && <p role="alert" className="glint-error">{error}</p>}
        {stopRow && <div className="glint-confirm" role="group" aria-label={t('stopAndArchive')}>
          <p>{t('stopAndArchive')}</p>
          <span>
            <button type="button" className="glint-chip" onClick={() => stopAndArchive(stopRow)}>{t('confirm')}</button>
            <button type="button" className="glint-chip" onClick={() => setStopRow(undefined)}>{t('cancel')}</button>
          </span>
        </div>}
      </div>
    </div>
  </div>
}

function Glint({ ctx, prefs, t, renderFactorySlot }: { ctx: ClientContext; prefs: GlintPrefs; t: Translate; renderFactorySlot?: RenderFactorySlot }) {
  const ref = React.useRef<HTMLDivElement>(null)
  const [bounds, setBounds] = React.useState<Bounds>()
  const value = React.useSyncExternalStore(prefs.subscribe, prefs.read)
  const status = React.useSyncExternalStore(prefs.subscribe, prefs.status)
  React.useLayoutEffect(() => {
    const frame = ref.current?.closest('[data-shell-overlay]')?.parentElement
    if (frame) return observeFrame(frame, setBounds)
  }, [])
  return <div ref={ref} className="glint-host">{bounds && <GlintLauncher ctx={ctx} bounds={bounds} config={toConfig(value)} prefs={prefs} status={status} t={t} renderFactorySlot={renderFactorySlot} />}</div>
}

type PluginDetail = { subject?: { kind: 'bundle' | 'row'; pkg: { name: string } } | { kind: 'item' } }

export default {
  name: NAMESPACE,
  inject: ['slots', 'workspaces', 'sessions', 'uiWorkspace', 'layout', 'locale', 'configForms'],
  apply(ctx: ClientContext) {
    const prefs = openPrefs(ctx, SPEC)
    ctx.effect(() => () => prefs.dispose(), `${NAMESPACE}: preferences`)
    const locale = installLocales(ctx, GLINT_LOCALES)

    function useTranslate() {
      React.useSyncExternalStore(locale.subscribe, locale.getSnapshot)
      return locale.t
    }

    function Settings() {
      const t = useTranslate()
      const value = React.useSyncExternalStore(prefs.subscribe, prefs.read)
      const status = React.useSyncExternalStore(prefs.subscribe, prefs.status)
      return <Preferences config={toConfig(value)} t={t} status={status}
        update={patch => { void prefs.update(patch) }} reset={() => { void prefs.reset() }} />
    }

    function SettingsAction({ subject }: PluginDetail) {
      const t = useTranslate()
      const [open, setOpen] = React.useState(false)
      if (!subject || subject.kind === 'item' || subject.pkg.name !== NAMESPACE) return null
      return <>
        <Button variant="outline" size="sm" icon={<Icon name="settings" />} onClick={() => setOpen(true)}>{t('settingsEntry')}</Button>
        {open && <Modal open title={t('settings')} onClose={() => setOpen(false)}><Settings /></Modal>}
      </>
    }

    function Overlay({ renderFactorySlot }: { renderFactorySlot?: RenderFactorySlot }) {
      return <Glint ctx={ctx} prefs={prefs} t={useTranslate()} renderFactorySlot={renderFactorySlot} />
    }

    ctx.effect(() => {
      const style = document.createElement('style')
      style.dataset.glintStyles = ''
      style.textContent = styles
      document.head.append(style)
      return () => style.remove()
    }, `${NAMESPACE}: styles`)
    ctx.slots.inject('shell.overlay', () => ctx.slots.register({ name: 'shell.overlay', id: NAMESPACE }, Overlay))
    ctx.slots.inject('plugins.detail.actions', () => ctx.slots.register({ name: 'plugins.detail.actions', id: NAMESPACE }, SettingsAction))
    ctx.slots.inject('settings.section', () => ctx.slots.register({ name: 'settings.section', id: NAMESPACE, label: () => 'Glint' }, Settings))
  },
}
