const ACCOUNT_TRIGGER = 'button[data-signed-out][aria-haspopup="menu"]'
const BRIDGE_ANCHOR = '--glint-account-bridge'

export interface AccountSnapshot {
  view?: { status: string }
  details?: { profile?: { status: string; value?: { name?: string; contact?: string } } }
  avatar?: { status: string; url?: string }
}

export interface AccountAction {
  label: string
  disabled: boolean
  index: number
  icon?: { href: string } | { viewBox: string; paths: string[] }
}

/** Read live host actions or delegate a selection to the host's own handler. */
export async function withAccountMenu<T>(anchor: HTMLElement, use: (rows: HTMLElement[]) => T, signal?: AbortSignal): Promise<T | undefined> {
  const frame = anchor.closest('[data-shell-overlay]')?.parentElement
  const trigger = frame?.querySelector<HTMLButtonElement>(ACCOUNT_TRIGGER)
  const nativeAnchor = trigger?.parentElement?.style.getPropertyValue('anchor-name')
  if (!trigger || !nativeAnchor || trigger.getAttribute('aria-expanded') === 'true' || signal?.aborted) return

  const previousFocus = document.activeElement
  let menu: HTMLElement | undefined
  let selected = false
  try {
    menu = await new Promise<HTMLElement | undefined>(resolve => {
      const observer = new MutationObserver(sync)
      const timeout = window.setTimeout(finish, 500)
      function finish(surface?: HTMLElement) {
        observer.disconnect()
        window.clearTimeout(timeout)
        signal?.removeEventListener('abort', finishOnAbort)
        resolve(surface)
      }
      function finishOnAbort() { finish() }
      function sync() {
        const surface = Array.from(document.querySelectorAll<HTMLElement>('[role="menu"][data-menu-material]'))
          .find(node => node.style.getPropertyValue('position-anchor') === nativeAnchor)
        if (!surface) return
        surface.style.setProperty('position-anchor', BRIDGE_ANCHOR)
        finish(surface)
      }
      signal?.addEventListener('abort', finishOnAbort, { once: true })
      observer.observe(document.body, { childList: true, subtree: true })
      trigger.click()
      sync()
    })
    if (!menu || signal?.aborted) return
    const rows = Array.from(menu.querySelectorAll<HTMLElement>('[role="menuitem"]'))
    const result = use(rows)
    selected = result === true
    return result
  } finally {
    if (!selected && trigger.getAttribute('aria-expanded') === 'true') trigger.click()
    if (!selected && previousFocus instanceof HTMLElement && previousFocus.isConnected &&
      (menu?.contains(document.activeElement) || document.activeElement === trigger || document.activeElement === document.body)) {
      previousFocus.focus({ preventScroll: true })
    }
  }
}

export function accountAction(row: HTMLElement, index: number): AccountAction {
  const label = Array.from(row.childNodes)
    .filter(node => !(node instanceof Element && node.getAttribute('aria-hidden') === 'true'))
    .map(node => node.textContent ?? '').join('').trim()
  const svg = row.querySelector('svg')
  const href = svg?.querySelector('use')?.getAttribute('href')
  const viewBox = svg?.getAttribute('viewBox')
  const paths = Array.from(svg?.querySelectorAll('path[d]') ?? [], path => path.getAttribute('d')!)
  const icon = href && /^#dsw-icon-[\w-]+$/.test(href) ? { href }
    : viewBox && paths.length ? { viewBox, paths } : undefined
  return { label, index, icon, disabled: row.matches(':disabled,[aria-disabled="true"]') }
}
