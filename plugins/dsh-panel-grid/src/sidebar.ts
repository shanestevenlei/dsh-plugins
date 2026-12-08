import type { CSSProperties, KeyboardEvent, MouseEvent, ReactElement, ReactNode, Ref } from 'react';
import { effectiveColumns, type Model, type Panel } from './model.ts';
import type { RenderFactorySlot } from './settings.ts';

type SelectorHook<T> = <Value>(selector: (value: T) => Value) => Value;
type SetPinned = (id: string, pinned: boolean) => void;
type SidebarProps = {
  usePanels: SelectorHook<readonly Pick<Panel, 'id' | 'label'>[]>;
  useEntryPins: SelectorHook<ReadonlySet<string>>;
  useEntryActions: SelectorHook<boolean>;
  setPinned: SetPinned;
  drawer: boolean;
  collapsed: boolean;
};
type PanelRowProps = {
  id: string;
  label: string;
  unpinLabel: string;
  canUnpin: boolean;
  setPinned: SetPinned;
  usePanelInfo: SelectorHook<{ activePanelId?: string }>;
  selectPanel: (id: string) => void;
  trackEntryClick: (event: { menu_name: 'plugin' | 'cron'; position: 'sidebar' }) => void;
  renderFactorySlot: RenderFactorySlot;
};
type TreeProps = { children?: ReactNode } & Record<string, unknown>;
type NavigationProps = TreeProps & { ref?: Ref<HTMLElement>; style?: CSSProperties };
type Navigation = {
  nav: ReactElement<NavigationProps>;
  rows: ReactElement<PanelRowProps>[];
  more?: ReactElement<{ entries: unknown[]; wide: boolean }>;
  preferences: ReturnType<Model['getPreferences']>;
};
type SidebarComponent = (props: SidebarProps) => ReactNode;
type SidebarEntry = {
  component: SidebarComponent;
  inject?: unknown;
  children?: Record<string, unknown>;
  locale?: string;
  options: { priority?: number };
};
export type SidebarContext = {
  slots: {
    subscribe(name: 'sidebar', listener: () => void): () => void;
    entries(name: 'sidebar'): readonly SidebarEntry[];
    register(options: { name: 'sidebar'; priority: number }, component: () => null): () => void;
  };
  effect(install: () => () => void, label?: string): void;
};
export type SidebarHost = {
  React: typeof import('react');
  primitives: typeof import('@deepseek-ai/dsh-client-ui-primitives');
};

const CHILD_SEATS = [
  'sidebar.brand.mark', 'sidebar.brand.name', 'sidebar.toggle.badge',
  'sidebar.panellist.actions', 'sidebar.workspaces', 'sidebar.settings',
  'sidebar.footer.action',
];

export const sidebarCss = `
/* Outrank the host's .panelList when its stylesheet loads later. */
nav[data-dpg-grid] {
  display: grid;
  grid-template-columns: repeat(var(--dpg-columns), 36px);
  grid-auto-rows: 36px;
  justify-content: start;
  gap: 4px;
}
[data-dpg-grid] [data-dpg-cell],
[data-dpg-grid] [data-dpg-more] button[aria-haspopup='menu'] {
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 36px;
  height: 36px;
  min-height: 0;
  margin: 0;
  padding: 0;
  border: 0;
  border-radius: var(--dsw-radius-md);
  background: transparent;
  color: var(--dsw-alias-label-primary);
  cursor: pointer;
}
[data-dpg-grid] [data-dpg-cell][aria-current='page'],
[data-dpg-grid] [data-dpg-more] button[aria-expanded='true'] {
  background: var(--dsw-alias-interactive-bg-hover);
}
@media (hover: hover) {
  [data-dpg-grid] [data-dpg-cell]:hover,
  [data-dpg-grid] [data-dpg-more] button[aria-haspopup='menu']:hover {
    background: var(--dsw-alias-interactive-bg-hover);
  }
}
[data-dpg-grid] [data-dpg-cell]:focus-visible,
[data-dpg-grid] [data-dpg-more] button[aria-haspopup='menu']:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: -2px;
}
[data-dpg-glyph] {
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
`;

function createReplacement(React: SidebarHost['React'], primitives: SidebarHost['primitives'], NativeSidebar: SidebarComponent, model: Model) {
  const { Children, cloneElement, createElement: h, isValidElement, useLayoutEffect, useRef, useState } = React;
  const { Menu, Tooltip, IconPinFillRegular, focusWithoutRing } = primitives;

  function IconCell({ row }: { row: PanelRowProps }) {
    const { id, label, unpinLabel, canUnpin, setPinned, usePanelInfo, selectPanel, trackEntryClick, renderFactorySlot } = row;
    const active = usePanelInfo(info => info.activePanelId === id);
    const [open, setOpen] = useState(false);
    const trigger = useRef<HTMLButtonElement>(null);
    const showMenu = (event: MouseEvent | KeyboardEvent) => {
      event.preventDefault();
      setOpen(true);
    };
    const anchor = h(Tooltip, { label, delayMs: 500, disabled: open, portal: true,
      children: h('button', {
        ref: trigger,
        type: 'button',
        'data-dpg-cell': id,
        'aria-label': label,
        'aria-current': active ? 'page' : undefined,
        'aria-haspopup': canUnpin ? 'menu' : undefined,
        'aria-expanded': canUnpin ? open : undefined,
        onClick() {
          const menuName = id === 'plugins' ? 'plugin' : id === 'schedules' ? 'cron' : undefined;
          if (menuName !== undefined) trackEntryClick({ menu_name: menuName, position: 'sidebar' });
          selectPanel(id);
        },
        onContextMenu: canUnpin ? showMenu : undefined,
        onKeyDown: canUnpin ? (event: KeyboardEvent<HTMLButtonElement>) => {
          if (event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')) showMenu(event);
        } : undefined,
      }, h('span', { 'data-dpg-glyph': '', 'aria-hidden': true },
        renderFactorySlot('sidebar.panel.icon', { id, size: 18, active }))) });
    if (!canUnpin) return anchor;
    return h(Menu, {
      anchor, open, onClose: () => setOpen(false), portal: true, autoFocus: true,
      items: [{
        id: 'unpin',
        label: unpinLabel,
        icon: IconPinFillRegular && h(IconPinFillRegular, { size: 14, 'aria-hidden': true }),
      }],
      onSelect() {
        const more = trigger.current?.closest('nav')?.querySelector<HTMLButtonElement>('[data-dpg-more] button[aria-haspopup="menu"]');
        if (more) {
          if (focusWithoutRing) focusWithoutRing(more);
          else more.focus();
        }
        setOpen(false);
        setPinned(id, false);
      },
    });
  }

  function PanelNavigation({ nav, rows, more, preferences }: Navigation) {
    const ref = useRef<HTMLElement>(null);
    const width = model.useWidth();
    useLayoutEffect(() => {
      const element = ref.current;
      if (!element) return;
      const measure = () => model.setWidth(element.clientWidth);
      measure();
      if (typeof ResizeObserver !== 'function') return;
      const observer = new ResizeObserver(measure);
      observer.observe(element);
      return () => observer.disconnect();
    }, []);

    if (preferences.mode === 'list') {
      return cloneElement(nav, { ref, 'data-dpg-nav': 'list' }, rows, more);
    }
    return cloneElement(nav, {
      ref,
      'data-dpg-nav': 'icons',
      'data-dpg-grid': '',
      style: { ...nav.props.style, '--dpg-columns': effectiveColumns(preferences.columns, width) } as CSSProperties,
    }, [
      ...rows.map(row => h(IconCell, { key: row.props.id, row: row.props })),
      more && h('div', { key: 'more', 'data-dpg-more': '' }, cloneElement(more, { wide: false })),
    ]);
  }

  function adaptNavigation(tree: ReactNode, preferences: Navigation['preferences'], orderedPanels: readonly Panel[], drawerClosed: boolean) {
    if (!isValidElement<TreeProps>(tree) || drawerClosed) return tree;
    let found = false;
    const children = Children.map(tree.props.children, child => {
      if (found || !isValidElement<TreeProps>(child)) return child;
      const region = Children.map(child.props.children, scroll => {
        // CLI and Desktop builds share the scrollport marker. Some builds
        // do not mark its parent, and the collapsed sidebar leaves it unset.
        if (found || !isValidElement<TreeProps>(scroll) || scroll.props['data-sidebar-scrollport'] === undefined) return scroll;
        const body = Children.map(scroll.props.children, nav => {
          if (!isValidElement<NavigationProps>(nav) || nav.type !== 'nav') return nav;
          const entries = Children.toArray(nav.props.children);
          const rows = entries.filter((entry): entry is ReactElement<PanelRowProps> =>
            isValidElement<Partial<PanelRowProps>>(entry) && typeof entry.props.id === 'string');
          const more = entries.find((entry): entry is NonNullable<Navigation['more']> =>
            isValidElement<TreeProps>(entry) && Array.isArray(entry.props.entries));
          // Leave the shipped render intact if the sidebar's internal layout changes.
          if (rows.length + Number(more !== undefined) !== entries.length
            || rows.some(row => typeof row.props.renderFactorySlot !== 'function')) return nav;
          const rank = new Map(orderedPanels.map(({ id }, index) => [id, index]));
          rows.sort((a, b) => (rank.get(a.props.id) ?? Infinity) - (rank.get(b.props.id) ?? Infinity));
          found = true;
          return h(PanelNavigation, { nav, rows, more, preferences });
        });
        return found ? cloneElement(scroll, undefined, body) : scroll;
      });
      return found ? cloneElement(child, undefined, region) : child;
    });
    return found ? cloneElement(tree, undefined, children) : tree;
  }

  return function SidebarPanelGrid(props: SidebarProps) {
    const panels = props.usePanels(value => value);
    const unpinned = props.useEntryPins(value => value);
    const hasMore = props.useEntryActions(value => value);
    const preferences = model.usePreferences();
    const orderedPanels = model.usePanels();
    useLayoutEffect(() => {
      const hidden = new Set(hasMore ? unpinned : []);
      model.setPanels(panels.map(panel => ({
        id: panel.id,
        label: panel.label,
        pinned: panel.id === 'plugins' || !hidden.has(panel.id),
      })));
    }, [panels, unpinned, hasMore]);
    useLayoutEffect(() => {
      model.setHasMore(Boolean(hasMore));
      model.bindPinAction(hasMore ? props.setPinned : null);
      return () => model.bindPinAction(null);
    }, [hasMore, props.setPinned]);

    // The host registers a plain function. Evaluate it once on every render,
    // in this component's hook sequence, to edit the React navigation tree
    // before reconciliation. Keep the host's own refs and all other seats.
    const tree = NativeSidebar(props);
    return adaptNavigation(tree, preferences, orderedPanels, props.drawer && props.collapsed);
  };
}

export function installSidebar(ctx: SidebarContext, host: SidebarHost, model: Model) {
  const { React, primitives } = host;
  if (typeof React?.createElement !== 'function' || !primitives?.Tooltip || !primitives?.Menu) {
    throw new Error('[dsh-panel-grid] Host React, Tooltip and Menu are required');
  }
  const slots = ctx.slots;
  const style = document.createElement('style');
  style.dataset.dshPanelGrid = 'sidebar';
  style.textContent = sidebarCss;
  let patch: { entry: SidebarEntry; original: SidebarComponent; replacement: SidebarComponent } | undefined;
  let reportedIssue: string | undefined;
  let disposed = false;

  function refresh() {
    const entries = slots.entries('sidebar');
    if (!entries.length) return;
    const priority = Math.max(...entries.map(entry => entry.options.priority ?? 0)) + 1;
    // Publish a registry change without displacing the owning entry, so an
    // already mounted sidebar can pick up the changed component on hot reload.
    slots.register({ name: 'sidebar', priority }, () => null)();
  }

  function restore() {
    if (!patch) return;
    const { entry, original, replacement } = patch;
    patch = undefined;
    if (entry.component === replacement) {
      entry.component = original;
      if (slots.entries('sidebar').includes(entry)) refresh();
    }
  }

  function synchronize() {
    if (disposed) return;
    const entries = slots.entries('sidebar');
    const shipped = entries.length === 1 ? entries[0] : undefined;
    if (shipped && patch?.entry === shipped) return;
    restore();
    const issue = entries.length > 1 ? 'Another plugin already replaces the sidebar'
      : shipped && (typeof shipped.component !== 'function' || typeof shipped.inject !== 'function'
        || shipped.locale !== 'sidebar' || CHILD_SEATS.some(seat => !shipped.children?.[seat])
        || !Object.getOwnPropertyDescriptor(shipped, 'component')?.writable)
        ? 'The shipped ui-sidebar entry has an unsupported slot contract' : undefined;
    if (issue && issue !== reportedIssue) console.warn(`[dsh-panel-grid] ${issue}`);
    reportedIssue = issue;
    if (!shipped || issue) return;

    // Child seats can only be declared once. Retain the live owner entry so
    // its native renderSlot and renderFactorySlot bindings remain authorized.
    const original = shipped.component;
    const replacement = createReplacement(React, primitives, original, model);
    shipped.component = replacement;
    patch = { entry: shipped, original, replacement };
    try {
      refresh();
    } catch (error) {
      shipped.component = original;
      patch = undefined;
      console.warn('[dsh-panel-grid] Could not refresh the sidebar slot', error);
    }
  }

  const unsubscribe = slots.subscribe('sidebar', synchronize);
  document.head.append(style);
  synchronize();
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    unsubscribe();
    style.remove();
    model.setHasMore(false);
    model.bindPinAction(null);
    restore();
  };
  ctx.effect(() => dispose, 'dsh-panel-grid: sidebar icon grid');
  return dispose;
}
