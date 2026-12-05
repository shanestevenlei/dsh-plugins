import React from 'react'
import { accountAction, withAccountMenu, type AccountAction, type AccountSnapshot } from './account.ts'
import { Icon } from './icons.tsx'
import type { Translate } from './i18n.ts'
import type { GlintPatch } from './prefs.ts'
import {
  currentWorkspaceId, isDefaultConfig,
  nextScope, recentSessions, searchSessions, workspaceItems, workspaceSessions,
  type DockConfig, type EntryId, type Mode, type SessionScope, type SessionItem, type SessionSnapshot, type WorkspaceSnapshot,
} from './model.ts'

export interface Panel { id: string; label: string }

interface RowProps {
  icon?: React.ReactNode
  title: string
  note?: string
  current?: boolean
  next?: boolean
  buttonRef?: React.Ref<HTMLButtonElement>
  disabled?: boolean
  actions?: React.ReactNode
  menu?: React.ReactNode
  onClick: () => void
}

function Row({ icon, title, note, current, next, buttonRef, disabled, actions, menu, onClick }: RowProps) {
  const body = <button ref={buttonRef} type="button" className="glint-row" disabled={disabled} aria-current={current || undefined} onClick={onClick}>
    {icon}
    <span><strong title={title}>{title}</strong>{note && <small title={note}>{note}</small>}</span>
    {next && <Icon name="right" />}
  </button>
  if (!actions && !menu) return body
  return <div className="glint-item" data-has-actions={actions ? '' : undefined} data-menu-open={menu ? '' : undefined}>{body}
    {actions && <span className="glint-row-actions">{actions}</span>}
    {menu}</div>
}

interface DetailProps {
  entry: EntryId
  workspaces: WorkspaceSnapshot
  sessions: SessionSnapshot
  panels: Panel[]
  t: Translate
  accountAnchor: HTMLButtonElement | null
  accountUi?: { getSnapshot(): AccountSnapshot }
  onAccountSelected: () => void
  pending: boolean
  openWorkspace: (id: string) => void
  openSession: (id: string) => void
  selectPanel: (id: string) => void
  renderPanelIcon: (id: string) => React.ReactNode
  addWorkspace?: () => void
  browsePlugins?: () => void
  createPlugin?: () => void
  pinSession?: (row: SessionItem) => void
  archiveSession?: (row: SessionItem) => void
  renameSession?: (row: SessionItem, title: string) => Promise<unknown> | void
  forkSession?: (row: SessionItem) => void
  copySessionId?: (row: SessionItem) => void
}

export function Detail(props: DetailProps) {
  const { entry, sessions, workspaces, panels, pending, t } = props
  const [query, setQuery] = React.useState('')
  const [workspaceId, setWorkspaceId] = React.useState<string>()
  const [searchOpen, setSearchOpen] = React.useState(false)
  const [scope, setScope] = React.useState<SessionScope>('active')
  const [menu, setMenu] = React.useState<string>()
  const [renaming, setRenaming] = React.useState<string>()
  const back = React.useRef<HTMLButtonElement>(null)
  const workspaceButtons = React.useRef(new Map<string, HTMLButtonElement>())
  const lastWorkspace = React.useRef<string>(undefined)
  const search = entry === 'workspaces'
  const workspaceRows = entry === 'workspaces' ? workspaceItems(workspaces, t('untitledWorkspace')) : []
  const workspace = workspaceRows.find(row => row.id === workspaceId)
  const workspaceList = entry === 'workspaces' && !workspace
  const activeWorkspace = entry === 'workspaces' && !query.trim() ? currentWorkspaceId(sessions, workspaces) : undefined
  const labels = { workspace: t('untitledWorkspace'), session: t('untitledSession'), ungrouped: t('ungrouped') }
  const sessionRows = workspace
    ? workspaceSessions(sessions, workspaces, workspace.id, labels, scope)
    : entry === 'sessions'
      ? recentSessions(sessions, workspaces, 12, labels, scope)
      : search ? searchSessions(sessions, workspaces, query, labels) : []
  React.useLayoutEffect(() => {
    if (workspace) {
      lastWorkspace.current = workspace.id
      back.current?.focus({ preventScroll: true })
    } else if (lastWorkspace.current) {
      workspaceButtons.current.get(lastWorkspace.current)?.focus({ preventScroll: true })
      lastWorkspace.current = undefined
    }
  }, [workspace?.id])
  if (entry === 'account') return <AccountDetail anchor={props.accountAnchor} accountUi={props.accountUi} t={t} onSelected={props.onAccountSelected} />
  const collapsible = entry === 'workspaces'
  const showField = collapsible ? searchOpen : false
  const field = <div className="glint-field" data-open={showField}>
    <div>
      <label className="glint-search">
        <Icon name="search" />
        <input type="search" aria-label={t('search')} placeholder={t('search')} value={query} onChange={event => setQuery(event.currentTarget.value)} />
      </label>
    </div>
  </div>
  const menuItem = (label: string, run: () => void) => <button key={label} type="button" className="glint-menu-item"
    onClick={event => {
      event.stopPropagation()
      setMenu(undefined)
      run()
    }}>{label}</button>
  const sessionRow = (row: SessionItem, note?: string) => {
    if (renaming === row.id) {
      return <form key={row.id} className="glint-rename" onSubmit={event => {
        event.preventDefault()
        const value = String(new FormData(event.currentTarget).get('title') ?? '').trim()
        setRenaming(undefined)
        if (value) void props.renameSession?.(row, value)
      }}>
        <input name="title" aria-label={t('rename')} defaultValue={row.title} autoFocus onKeyDown={event => {
          if (event.key !== 'Escape') return
          event.stopPropagation()
          setRenaming(undefined)
        }} />
        <button type="submit" className="glint-chip" aria-label={t('save')}>{t('save')}</button>
      </form>
    }
    const open = menu === row.id
    return <Row key={row.id} icon={<Icon name="sessions" />} title={row.title} note={note} disabled={pending}
      onClick={() => props.openSession(row.id)}
      actions={<>
        {props.pinSession && <button type="button" className="glint-row-action" aria-pressed={Boolean(row.pinned)} aria-label={row.pinned ? t('unpin') : t('pin')} title={row.pinned ? t('unpin') : t('pin')}
          onClick={() => props.pinSession?.(row)}><Icon name="pin" size={14} /></button>}
        {(props.renameSession || props.forkSession || props.copySessionId || props.archiveSession) && <button type="button" className="glint-row-action" aria-expanded={open}
          aria-label={t('more')} title={t('more')} onClick={() => setMenu(open ? undefined : row.id)}><Icon name="more" /></button>}
      </>}
      menu={open && <div className="glint-menu" role="group" aria-label={t('more')}>
        {props.renameSession && menuItem(t('rename'), () => setRenaming(row.id))}
        {props.forkSession && menuItem(t('fork'), () => props.forkSession?.(row))}
        {props.copySessionId && menuItem(t('copyId'), () => props.copySessionId?.(row))}
        {props.archiveSession && menuItem(row.archived ? t('unarchive') : t('archive'), () => props.archiveSession?.(row))}
      </div>} />
  }
  return <div className="glint-content">
    <div className="glint-head">
      {workspace && <button ref={back} type="button" className="glint-back" aria-label={t('workspaces')} onClick={() => setWorkspaceId(undefined)}><Icon name="right" /></button>}
      <h3 title={workspace ? workspace.label : t(entry)}>{workspace ? workspace.label : t(entry)}</h3>
      {(entry === 'sessions' || Boolean(workspace)) && <button type="button" className="glint-chip" aria-label={`${t('filter')} · ${t(scope === 'active' ? 'scopeActive' : scope === 'archived' ? 'scopeArchived' : 'scopeAll')}`}
        data-scope={scope} onClick={() => { setMenu(undefined); setRenaming(undefined); setScope(nextScope) }}>{t(scope === 'active' ? 'scopeActive' : scope === 'archived' ? 'scopeArchived' : 'scopeAll')}</button>}
      {workspaceList && props.addWorkspace && <button type="button" className="glint-icon-button" aria-label={t('addWorkspace')} title={t('addWorkspace')} onClick={props.addWorkspace}><Icon name="addWorkspace" /></button>}
      {collapsible && <button type="button" className="glint-icon-button" aria-label={t('search')} aria-expanded={searchOpen} title={t('search')}
        onClick={() => {
          setSearchOpen(value => {
            if (value) setQuery('')
            return !value
          })
        }}><Icon name="search" /></button>}
    </div>
    {collapsible && field}
    {workspace && <Row icon={<Icon name="workspaces" />} title={t('openWorkspace')} disabled={pending} onClick={() => props.openWorkspace(workspace.id)} />}
    {workspaceList && !query.trim() && (workspaceRows.length ? workspaceRows.map(row => <Row key={row.id} icon={<Icon name="workspaces" />} title={row.label} note={row.path} current={row.id === activeWorkspace} next buttonRef={button => {
      if (button) workspaceButtons.current.set(row.id, button)
      else workspaceButtons.current.delete(row.id)
    }} onClick={() => setWorkspaceId(row.id)} />) : <p className="glint-note">{t('noWorkspaces')}</p>)}
    {(workspace || entry === 'sessions' || (entry === 'workspaces' && Boolean(query.trim()))) && (sessionRows.length ? sessionRows.map(row => sessionRow(row, workspace || row.workspace === row.title ? undefined : row.workspace))
      : <p className="glint-note" role="status">{!workspace && query.trim() ? t('noMatches') : scope === 'archived' ? t('noArchived') : t('noSessions')}</p>)}
    {entry === 'panels' && <>{panels.length ? panels.map(panel => <Row key={panel.id} icon={props.renderPanelIcon(panel.id)} title={panel.label} disabled={pending} onClick={() => props.selectPanel(panel.id)} />) : <p className="glint-note">{t('noPanels')}</p>}
      {(props.browsePlugins || props.createPlugin) && <div className="glint-footer">
        {props.browsePlugins && <Row icon={<Icon name="panels" />} title={t('browsePlugins')} disabled={pending} onClick={props.browsePlugins} />}
        {props.createPlugin && <Row icon={<Icon name="new" />} title={t('createPlugin')} disabled={pending} onClick={props.createPlugin} />}
      </div>}</>}
  </div>
}

function AccountDetail({ anchor, accountUi, t, onSelected }: {
  anchor: HTMLButtonElement | null
  accountUi?: DetailProps['accountUi']
  t: Translate
  onSelected: () => void
}) {
  const account = React.useSyncExternalStore(React.useCallback(listener => {
    if (!accountUi) return () => {}
    // The host exposes a snapshot reader without a subscription.
    const timer = window.setInterval(listener, 250)
    return () => window.clearInterval(timer)
  }, [accountUi]), () => accountUi?.getSnapshot())
  const signedIn = account?.view?.status === 'credential-stored'
  const profile = account?.details?.profile
  const name = profile?.status === 'ready' ? profile.value?.name?.trim() : undefined
  const contact = profile?.status === 'ready' ? profile.value?.contact?.trim() : undefined
  const primary = name || contact || t('signedIn')
  const secondary = name && contact && name !== contact ? contact : undefined
  const avatar = account?.avatar?.status === 'ready' ? account.avatar.url : undefined
  const [failedAvatar, setFailedAvatar] = React.useState<string>()
  const [actions, setActions] = React.useState<AccountAction[]>()
  const [pending, setPending] = React.useState(false)
  const [failed, setFailed] = React.useState(false)
  const lifetime = React.useRef<AbortController>(undefined)
  React.useEffect(() => {
    const controller = new AbortController()
    lifetime.current = controller
    setActions(undefined)
    if (anchor) void withAccountMenu(anchor, rows => rows.map(accountAction), controller.signal).then(items => {
      if (!controller.signal.aborted) setActions(items ?? [])
    })
    else setActions([])
    return () => controller.abort()
  }, [anchor, signedIn])

  async function select(action: AccountAction) {
    const signal = lifetime.current?.signal
    if (!anchor || pending || !signal || signal.aborted) return
    setPending(true)
    setFailed(false)
    try {
      const selected = await withAccountMenu(anchor, rows => {
        const row = rows[action.index]
        if (!row) return false
        const current = accountAction(row, action.index)
        if (current.disabled || current.label !== action.label) return false
        row.click()
        return true
      }, signal)
      if (signal.aborted) return
      if (selected) onSelected()
      else setFailed(true)
    } finally {
      if (!signal.aborted) setPending(false)
    }
  }

  return <div className="glint-content">
    {signedIn ? <header className="glint-account-profile" aria-label={t('account')}>
      <span className="glint-account-avatar" aria-hidden="true">
        {avatar && failedAvatar !== avatar
          ? <img src={avatar} alt="" referrerPolicy="no-referrer" onError={() => setFailedAvatar(avatar)} />
          : <Icon name="user" />}
      </span>
      <div className="glint-account-identity">
        <strong title={primary}>{primary}</strong>
        {secondary && <small title={secondary}>{secondary}</small>}
      </div>
    </header> : <h3>{t('account')}</h3>}
    {(failed || actions?.length === 0) && <p className="glint-note" role="status">{t('accountUnavailable')}</p>}
    {actions?.map(action => <Row key={action.index} icon={action.icon && <span className="glint-account-glyph" aria-hidden="true">
      {'href' in action.icon ? <svg><use href={action.icon.href} /></svg>
        : <svg className="glint-inline-glyph" viewBox={action.icon.viewBox} fill="currentColor">
          {action.icon.paths.map((path, index) => <path key={index} d={path} />)}
        </svg>}
    </span>} title={action.label}
      disabled={action.disabled || pending} onClick={() => { void select(action) }} />)}
  </div>
}

export function Preferences({ config, t, update, reset, status }: {
  config: DockConfig; t: Translate; update: (patch: GlintPatch) => void; reset: () => void; status: string
}) {
  const locked = status === 'read-only'
  const group = React.useId()
  const renderMode = (mode: Mode) => <label className="glint-mode" key={mode}>
    <span className={`glint-sample glint-sample-${mode}`} aria-hidden="true"><i /><b /><b /><b /></span>
    <span>{t(mode)}</span>
    <input type="radio" name={group} checked={config.mode === mode} onChange={() => update({ mode })} />
  </label>
  return <div className="glint-preferences" data-glint-preferences="" data-glint-status={status}>
    {locked && <p role="status">{t('preferencesUnavailable')}</p>}
    <fieldset disabled={locked}><legend>{t('floatingMenu')}</legend>{renderMode('dock')}</fieldset>
    <fieldset disabled={locked}><legend>{t('floatingButton')}</legend>{renderMode('fan')}{renderMode('menu')}</fieldset>
    <fieldset disabled={locked}><legend>{t('visibleEntries')}</legend>
      {config.entryOrder.map((id, index) => {
        const renderMove = (offset: -1 | 1) => {
          const destination = index + offset
          const neighbor = config.entryOrder[destination]
          const label = `${t(offset === -1 ? 'moveUp' : 'moveDown')} · ${t(id)}`
          return <button type="button" className="glint-move-entry" aria-label={label} title={label}
            aria-disabled={!neighbor} onClick={() => {
              if (!neighbor) return
              const order = [...config.entryOrder]
              order[index] = neighbor
              order[destination] = id
              update({ entryOrder: order })
            }}>
            <span aria-hidden="true">{offset === -1 ? '↑' : '↓'}</span>
          </button>
        }
        return <div className="glint-option-row" key={id}>
          <label className="glint-option">
            <Icon name={id} /><span>{t(id)}</span><input type="checkbox" checked={config.entries[id]}
              onChange={event => update({ [id]: event.currentTarget.checked })} />
          </label>
          {renderMove(-1)}{renderMove(1)}
        </div>
      })}
    </fieldset>
    <button type="button" className="glint-reset" disabled={locked || isDefaultConfig(config)} onClick={reset}>{t('reset')}</button>
  </div>
}
