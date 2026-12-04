/** A fake Host settings document, so store behaviour can be tested without DSH. */
export function hostPort(initial, { writable = true } = {}) {
  let section = initial === undefined ? undefined : { value: { ...initial }, writable }
  const listeners = new Set()
  const writes = []
  let accept = true

  const port = {
    read: () => section,
    subscribe(listener) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    async write(fields) {
      writes.push({ ...fields })
      if (!accept) return false
      section = { value: { ...(section?.value ?? {}), ...fields }, writable }
      for (const listener of [...listeners]) listener()
      return true
    },
    async clear(fields) {
      writes.push({ clear: [...fields] })
      if (!accept) return false
      const next = { ...(section?.value ?? {}) }
      for (const name of fields) delete next[name]
      section = { value: next, writable }
      for (const listener of [...listeners]) listener()
      return true
    },
  }

  return {
    port,
    writes,
    /** Replace the Host section, as another page or another write would. */
    publish(value) {
      section = { value: { ...value }, writable }
      for (const listener of [...listeners]) listener()
    },
    /** Make the Host refuse every later write. */
    refuse() {
      accept = false
    },
    section: () => section,
  }
}

/** A store cache that keeps its value in memory. */
export function memoryCache(initial) {
  let value = initial
  return {
    read: () => value,
    write: next => { value = next },
    current: () => value,
  }
}

/** Resolve after the given number of milliseconds. */
export function wait(ms) {
  return new Promise(resolve => { setTimeout(resolve, ms) })
}
