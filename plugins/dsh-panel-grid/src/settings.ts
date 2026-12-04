import type { CSSProperties, Key, ReactElement, ReactNode } from 'react'
import { effectiveColumns, type Model, type Panel } from './model.ts'
import type { Translate } from './i18n.ts'

/**
 * Factory slot renderer supplied by the Host sidebar. The settings preview
 * reuses it so a shortcut keeps the same glyph as the real navigation entry.
 */
export type RenderFactorySlot = (
  name: string,
  props: Record<string, unknown>,
  options?: { fallback?: ReactNode },
) => ReactNode

/** Everything the settings section needs from the Host client entry. */
export interface SettingsHost {
  React: typeof import('react')
  useTranslate: () => Translate
  renderPanelIcon: (panel: Panel, renderFactorySlot?: RenderFactorySlot) => ReactNode
}

type DataAttributes = { [key: `data-${string}`]: string | number | boolean | undefined }
type DomProps<K extends keyof import('react').JSX.IntrinsicElements> =
  import('react').JSX.IntrinsicElements[K] & DataAttributes
type CreateDomElement = <K extends keyof import('react').JSX.IntrinsicElements>(
  type: K,
  props?: (DomProps<K> & { key?: Key }) | null,
  ...children: ReactNode[]
) => ReactElement

const COLUMN_OPTIONS = [2, 3, 4, 5, 6] as const

const ICON_PATHS = {
  grip: 'M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01',
  up: 'M12 19V5m-6 6 6-6 6 6',
  down: 'M12 5v14m-6-6 6 6 6-6',
  more: 'M5 12h.01M12 12h.01M19 12h.01',
} as const

type GlyphName = keyof typeof ICON_PATHS

interface DropTarget {
  id: string
  after: boolean
}

interface PendingFocus {
  id: string
  action: string
}

/**
 * Builds the Settings → Panel grid section. The returned component reads the
 * model through its `use*` subscriptions, so the entry only needs to mount it
 * inside a `settings.section` slot.
 */
export function createSettings(host: SettingsHost, model: Model) {
  const { createElement, useId, useLayoutEffect, useRef, useState } = host.React
  // React's own createElement overloads infer events from the props object, which
  // leaves `currentTarget` at the generic HTMLElement. Route intrinsic tags
  // through the JSX per-tag prop map instead, so handlers keep their real types.
  const h = createElement as unknown as CreateDomElement

  function glyph(name: GlyphName): ReactNode {
    return h('svg', {
      'aria-hidden': true,
      width: 16,
      height: 16,
      viewBox: '0 0 24 24',
      fill: 'none',
      stroke: 'currentColor',
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
      strokeWidth: name === 'grip' || name === 'more' ? 3 : 1.8,
    }, h('path', { d: ICON_PATHS[name] }))
  }

  function panelIcon(panel: Panel, renderFactorySlot?: RenderFactorySlot): ReactNode {
    const icon = host.renderPanelIcon(panel, renderFactorySlot)
    return h('span', { className: 'dpg-icon', 'aria-hidden': true },
      icon ?? Array.from(panel.label.trim())[0] ?? '•')
  }

  function segments(
    id: string,
    label: string,
    value: string,
    options: ReadonlyArray<readonly [string, string]>,
    onChange: (value: string) => void,
  ): ReactNode {
    return h('div', { className: 'dpg-setting' },
      h('span', { id, className: 'dpg-label' }, label),
      h('div', { className: 'dpg-segments', role: 'radiogroup', 'aria-labelledby': id },
        options.map(([option, text]) => h('label', { key: option },
          h('input', {
            type: 'radio',
            name: id,
            checked: value === option,
            onChange: () => onChange(option),
          }),
          h('span', null, text)))))
  }

  return function PanelGridSettings({ renderFactorySlot }: { renderFactorySlot?: RenderFactorySlot }) {
    const t: Translate = host.useTranslate()
    const { mode, columns, sort } = model.usePreferences()
    const panels = model.usePanels()
    const width = model.useWidth()
    const showMore = model.useHasMore()
    const uid = useId()
    const [dropTarget, setDropTarget] = useState<DropTarget | null>(null)
    const [confirming, setConfirming] = useState(false)
    const [announcement, setAnnouncement] = useState<string | null>(null)
    const source = useRef<string | null>(null)
    const rows = useRef<HTMLOListElement | null>(null)
    const pendingFocus = useRef<PendingFocus | null>(null)
    const resetButton = useRef<HTMLButtonElement | null>(null)
    const cancelButton = useRef<HTMLButtonElement | null>(null)
    const returnToReset = useRef(false)
    const iconsOnly = mode === 'icons'
    const actualColumns = iconsOnly ? effectiveColumns(columns, width) : 1
    const visiblePanels = panels.filter(panel => panel.pinned)
    const autoFit = columns === 'auto'
    const fitHint = !iconsOnly ? null
      : autoFit ? t('autoFit', { count: actualColumns })
        : actualColumns < columns ? t('constraint', { count: actualColumns })
          : null

    useLayoutEffect(() => {
      const pending = pendingFocus.current
      if (!pending) return
      pendingFocus.current = null
      const row = Array.from(rows.current?.children ?? []).find(
        (element): element is HTMLElement => element instanceof HTMLElement && element.dataset.panelId === pending.id,
      )
      const previous = row?.querySelector<HTMLButtonElement>(`[data-action="${pending.action}"]:not(:disabled)`)
      const control = previous ?? row?.querySelector<HTMLButtonElement>('[data-action="grip"]')
      control?.focus()
    })

    useLayoutEffect(() => {
      if (confirming) cancelButton.current?.focus()
      else if (returnToReset.current) {
        returnToReset.current = false
        resetButton.current?.focus()
      }
    }, [confirming])

    function movePanel(panel: Panel, index: number, targetIndex: number, after: boolean, action: string) {
      const target = panels[targetIndex]
      if (!target || target.id === panel.id) return
      const position = targetIndex + (after ? 1 : 0) - (index < targetIndex ? 1 : 0)
      if (position === index) return
      pendingFocus.current = { id: panel.id, action }
      model.move(panel.id, target.id, after)
      setAnnouncement(t('moved', { label: panel.label, position: position + 1, total: panels.length }))
    }

    function endDrag() {
      source.current = null
      setDropTarget(null)
    }

    function isAfter(event: React.DragEvent<HTMLLIElement>) {
      const bounds = event.currentTarget.getBoundingClientRect()
      return event.clientY >= bounds.top + bounds.height / 2
    }

    function orderRow(panel: Panel, index: number): ReactNode {
      function step(direction: number, action: string) {
        movePanel(panel, index, index + direction, direction > 0, action)
      }

      return h('li', {
        key: panel.id,
        className: 'dpg-order-row',
        'data-panel-id': panel.id,
        'data-drop': dropTarget?.id === panel.id ? (dropTarget.after ? 'after' : 'before') : undefined,
        onKeyDown: (event: React.KeyboardEvent<HTMLLIElement>) => {
          if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
          if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
          event.preventDefault()
          const action = (event.target as HTMLElement).dataset.action ?? 'grip'
          step(event.key === 'ArrowUp' ? -1 : 1, action)
        },
        onDragOver: (event: React.DragEvent<HTMLLIElement>) => {
          if (!source.current || source.current === panel.id) return
          event.preventDefault()
          event.dataTransfer.dropEffect = 'move'
          const after = isAfter(event)
          setDropTarget(current => (
            current?.id === panel.id && current.after === after ? current : { id: panel.id, after }
          ))
        },
        onDragLeave: (event: React.DragEvent<HTMLLIElement>) => {
          if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) return
          setDropTarget(current => (current?.id === panel.id ? null : current))
        },
        onDrop: (event: React.DragEvent<HTMLLIElement>) => {
          if (!source.current) return
          event.preventDefault()
          const sourceIndex = panels.findIndex(entry => entry.id === source.current)
          if (sourceIndex !== -1) movePanel(panels[sourceIndex], sourceIndex, index, isAfter(event), 'grip')
          endDrag()
        },
      },
      h('button', {
        type: 'button',
        className: 'dpg-icon-button dpg-grip',
        'data-action': 'grip',
        'aria-label': t('handle', { label: panel.label }),
        'aria-describedby': `${uid}-instructions`,
        draggable: true,
        onClick: (event: React.MouseEvent<HTMLButtonElement>) => event.currentTarget.focus(),
        onDragStart: (event: React.DragEvent<HTMLButtonElement>) => {
          source.current = panel.id
          event.dataTransfer.setData('text/plain', panel.id)
          event.dataTransfer.effectAllowed = 'move'
        },
        onDragEnd: endDrag,
      }, glyph('grip')),
      panelIcon(panel, renderFactorySlot),
      h('span', { className: 'dpg-entry' },
        h('span', { className: 'dpg-entry-name', title: panel.label }, panel.label),
        !panel.pinned && h('span', { className: 'dpg-hidden' }, t('hidden'))),
      h('div', { className: 'dpg-arrows' },
        h('button', {
          type: 'button',
          className: 'dpg-icon-button',
          'data-action': 'up',
          disabled: index === 0,
          'aria-label': t('up', { label: panel.label }),
          onClick: () => step(-1, 'up'),
        }, glyph('up')),
        h('button', {
          type: 'button',
          className: 'dpg-icon-button',
          'data-action': 'down',
          disabled: index === panels.length - 1,
          'aria-label': t('down', { label: panel.label }),
          onClick: () => step(1, 'down'),
        }, glyph('down'))))
    }

    function closeConfirmation() {
      returnToReset.current = true
      setConfirming(false)
    }

    return h('div', { className: 'dpg-settings' },
      h('div', { className: 'dpg-controls' },
        segments(`${uid}-mode`, t('mode'), mode, [['icons', t('icons')], ['list', t('list')]], value => model.update({ mode: value as 'icons' | 'list' })),
        h('div', { className: 'dpg-setting', 'data-disabled': !iconsOnly || undefined },
          h('label', { htmlFor: `${uid}-columns`, className: 'dpg-label' }, t('columns')),
          h('select', {
            id: `${uid}-columns`,
            className: 'dpg-select',
            value: String(columns),
            disabled: !iconsOnly,
            'aria-describedby': fitHint ? `${uid}-fit` : undefined,
            onChange: (event: React.ChangeEvent<HTMLSelectElement>) => {
              const value = event.currentTarget.value
              model.update({ columns: value === 'auto' ? 'auto' : Number(value) })
            },
          }, [
            h('option', { key: 'auto', value: 'auto' }, t('tiling')),
            ...COLUMN_OPTIONS.map(value => h('option', { key: value, value: String(value) }, value)),
          ])),
        segments(`${uid}-sort`, t('sort'), sort, [['auto', t('auto')], ['manual', t('manual')]], value => model.update({ sort: value as 'auto' | 'manual' }))),
      h('section', { className: 'dpg-preview', 'aria-labelledby': `${uid}-preview` },
        h('div', { className: 'dpg-preview-heading' },
          h('h3', { id: `${uid}-preview` }, t('preview')),
          fitHint && h('p', {
            id: `${uid}-fit`,
            className: 'dpg-hint',
            role: 'status',
            'data-fit': autoFit ? 'auto' : 'fixed',
          }, fitHint)),
        visiblePanels.length || showMore
          ? h('ul', {
            className: 'dpg-preview-nav',
            'data-layout': mode,
            'aria-labelledby': `${uid}-preview`,
            style: { '--dpg-columns': actualColumns } as CSSProperties,
          }, [...visiblePanels.map(panel => h('li', { key: `preview:panel:${panel.id}`, title: panel.label },
            panelIcon(panel, renderFactorySlot),
            h('span', { className: iconsOnly ? 'dpg-sr' : 'dpg-preview-label' }, panel.label))),
          ...(showMore ? [h('li', { key: 'preview:more', title: t('more') }, glyph('more'),
            h('span', { className: iconsOnly ? 'dpg-sr' : 'dpg-preview-label' }, t('more')))] : [])])
          : h('p', { className: 'dpg-hint' }, t('noVisible'))),
      sort === 'manual' && h('section', { className: 'dpg-order', 'aria-labelledby': `${uid}-order` },
        h('h3', { id: `${uid}-order` }, t('order')),
        panels.length > 0
          ? h('p', { id: `${uid}-instructions`, className: 'dpg-hint' }, t('instructions'))
          : h('p', { className: 'dpg-hint' }, t('noPanels')),
        panels.length > 0 && h('ol', { ref: rows, className: 'dpg-order-list', role: 'list' }, panels.map(orderRow))),
      h('div', { className: 'dpg-reset' },
        confirming ? h('div', {
          className: 'dpg-confirm',
          role: 'group',
          'aria-labelledby': `${uid}-reset-prompt`,
          onKeyDown: (event: React.KeyboardEvent<HTMLDivElement>) => {
            if (event.key !== 'Escape') return
            event.stopPropagation()
            closeConfirmation()
          },
        }, h('p', { id: `${uid}-reset-prompt` }, t('resetPrompt')),
        h('div', { className: 'dpg-confirm-actions' },
          h('button', {
            type: 'button',
            ref: cancelButton,
            className: 'dpg-button',
            onClick: closeConfirmation,
          }, t('cancel')),
          h('button', {
            type: 'button',
            className: 'dpg-button dpg-button-primary',
            onClick: () => {
              model.reset()
              setAnnouncement(t('resetDone'))
              closeConfirmation()
            },
          }, t('reset')))) : h('button', {
          type: 'button',
          ref: resetButton,
          className: 'dpg-button',
          onClick: () => setConfirming(true),
        }, t('reset'))),
      h('div', { className: 'dpg-sr', role: 'status' }, announcement))
  }
}

export const settingsCss = `
.dpg-settings {
  --dpg-line: var(--dsw-alias-border-l2, var(--dsh-line, color-mix(in srgb, currentColor 15%, transparent)));
  --dpg-text: var(--dsw-alias-label-primary, var(--dsh-fg, CanvasText));
  --dpg-muted: var(--dsw-alias-label-secondary, var(--dsh-muted, CanvasText));
  --dpg-hover: var(--dsw-alias-interactive-bg-hover, var(--dsh-hover, color-mix(in srgb, currentColor 8%, transparent)));
  --dpg-focus: var(--dsw-focus-ring-color, var(--dsh-accent, Highlight));
  --dpg-surface: var(--dsw-alias-bg-base, var(--dsh-card, Canvas));
  --dpg-radius: var(--dsw-radius-sm, var(--dsh-radius-sm, 8px));
  color: var(--dpg-text);
  min-inline-size: 0;
  display: grid;
  align-content: start;
  gap: 24px;
  font-size: 14px;
  line-height: 1.5;
}
.dpg-settings h3, .dpg-settings p { margin: 0; }
.dpg-settings h3 { font-size: 14px; font-weight: 600; }
.dpg-controls { border-block: 1px solid var(--dpg-line); }
.dpg-setting {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
  min-block-size: 52px;
  padding-block: 8px;
  box-sizing: border-box;
}
.dpg-setting + .dpg-setting { border-block-start: 1px solid var(--dpg-line); }
.dpg-label { font-weight: 500; }
.dpg-setting[data-disabled] .dpg-label { color: var(--dpg-muted); }
.dpg-segments {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 2px;
  padding: 2px;
  border-radius: var(--dpg-radius);
  background: var(--dpg-hover);
}
.dpg-segments label { position: relative; cursor: pointer; }
.dpg-sr, .dpg-segments input {
  position: absolute;
  inline-size: 1px;
  block-size: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
.dpg-segments label span {
  display: flex;
  align-items: center;
  min-block-size: 28px;
  padding-inline: 10px;
  box-sizing: border-box;
  border: 1px solid transparent;
  border-radius: calc(var(--dpg-radius) - 2px);
  color: var(--dpg-muted);
  font-size: 13px;
  font-weight: 500;
  transition: background-color 140ms ease, color 140ms ease;
}
.dpg-segments label:hover span { color: var(--dpg-text); }
.dpg-segments input:checked + span {
  color: var(--dpg-text);
  background: var(--dpg-surface);
  border-color: var(--dpg-line);
}
.dpg-select, .dpg-button, .dpg-icon-button {
  box-sizing: border-box;
  border: 1px solid var(--dpg-line);
  border-radius: var(--dpg-radius);
  color: inherit;
  background-color: transparent;
  font: inherit;
}
.dpg-select {
  min-inline-size: 72px;
  max-inline-size: 100%;
  min-block-size: 32px;
  padding-inline: 8px;
  background-color: var(--dpg-surface);
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}
.dpg-select:disabled, .dpg-icon-button:disabled { opacity: .45; }
.dpg-select:not(:disabled), .dpg-button, .dpg-icon-button:not(:disabled) { cursor: pointer; }
.dpg-settings :is(button, select):focus-visible, .dpg-segments input:focus-visible + span {
  outline: 2px solid var(--dpg-focus);
  outline-offset: 2px;
}
.dpg-preview {
  padding: 12px 16px;
  border: 1px solid var(--dpg-line);
  border-radius: var(--dsw-radius-md, var(--dsh-radius-md, 12px));
  background: color-mix(in srgb, var(--dpg-hover) 40%, transparent);
}
.dpg-preview-heading { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 12px; margin-block-end: 8px; }
.dpg-settings .dpg-hint { color: var(--dpg-muted); font-size: 13px; }
.dpg-preview-nav, .dpg-order-list { list-style: none; margin: 0; padding: 0; }
.dpg-preview-nav { display: grid; gap: 4px; }
.dpg-preview-nav[data-layout="icons"] {
  /* Same 36px tracks and 4px gap as the real sidebar grid: the preview wraps
     exactly where the sidebar wraps. Narrow host space scrolls instead of
     squeezing the cells, which would silently change the column count. */
  grid-template-columns: repeat(var(--dpg-columns), 36px);
  grid-auto-rows: 36px;
  justify-content: start;
  max-inline-size: 100%;
  overflow-x: auto;
  overscroll-behavior-x: contain;
  scrollbar-width: thin;
}
.dpg-preview-nav[data-layout="list"] { max-inline-size: 248px; }
.dpg-preview-nav li {
  display: flex;
  align-items: center;
  gap: 8px;
  min-block-size: 36px;
  min-inline-size: 0;
  box-sizing: border-box;
  border: 1px solid var(--dpg-line);
  border-radius: var(--dpg-radius);
  background: var(--dpg-surface);
}
.dpg-preview-nav[data-layout="icons"] li { justify-content: center; }
.dpg-preview-nav[data-layout="list"] li { padding-inline: 8px; }
.dpg-icon { display: inline-grid; flex: none; place-items: center; inline-size: 18px; block-size: 18px; font-size: 13px; font-weight: 600; }
.dpg-icon > :is(svg, img) { max-inline-size: 100%; max-block-size: 100%; }
.dpg-preview-label, .dpg-entry-name { overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.dpg-order > .dpg-hint { margin-block-start: 2px; }
.dpg-order-list { margin-block-start: 8px; border-block: 1px solid var(--dpg-line); }
.dpg-order-row {
  position: relative;
  display: flex;
  align-items: center;
  gap: 8px;
  min-block-size: 44px;
  padding-block: 4px;
  box-sizing: border-box;
}
.dpg-order-row + .dpg-order-row { border-block-start: 1px solid var(--dpg-line); }
.dpg-order-row[data-drop]::after {
  content: '';
  position: absolute;
  inset-inline: 0;
  block-size: 2px;
  background: var(--dpg-focus);
  border-radius: 2px;
  pointer-events: none;
  z-index: 1;
}
.dpg-order-row[data-drop="before"]::after { inset-block-start: -1px; }
.dpg-order-row[data-drop="after"]::after { inset-block-end: -1px; }
.dpg-entry { display: grid; flex: 1; min-inline-size: 0; }
.dpg-hidden { color: var(--dpg-muted); font-size: 12px; }
.dpg-arrows { display: flex; gap: 4px; }
.dpg-icon-button {
  flex: none;
  display: inline-grid;
  place-items: center;
  inline-size: 28px;
  block-size: 28px;
  padding: 0;
  border-color: transparent;
  color: var(--dpg-muted);
}
.dpg-icon-button svg { pointer-events: none; }
.dpg-icon-button.dpg-grip { cursor: grab; }
.dpg-icon-button.dpg-grip:active { cursor: grabbing; }
.dpg-button:hover, .dpg-icon-button:not(:disabled):hover { background: var(--dpg-hover); color: var(--dpg-text); }
.dpg-button { min-block-size: 32px; padding: 4px 12px; font-size: 13px; font-weight: 500; }
.dpg-confirm {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding-block-start: 12px;
  border-block-start: 1px solid var(--dpg-line);
}
.dpg-confirm p { flex: 1 1 18rem; color: var(--dpg-muted); font-size: 13px; }
.dpg-confirm-actions { display: flex; flex-wrap: wrap; gap: 8px; }
.dpg-button-primary, .dpg-button-primary:hover {
  background: var(--dsw-alias-button-primary-fill, var(--dsh-btn, CanvasText));
  color: var(--dsw-alias-label-primary-foreground, var(--dsh-btn-fg, Canvas));
}
.dpg-button-primary:hover { filter: brightness(.92); }
.dpg-detail {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-inline-size: 0;
}
.dpg-detail-title {
  margin: 0;
  font-size: 14px;
  line-height: 20px;
  font-weight: 500;
  color: var(--dsw-alias-label-primary, inherit);
}
@media (prefers-reduced-motion: reduce) {
  .dpg-segments label span { transition: none; }
}
`
