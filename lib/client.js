/**
 * dsh-bouncing-squares-example - browser half (hand-authored client bundle).
 *
 * Three bouncing squares (shell.overlay seat), one per granular-settings
 * scope:
 *
 *   session square    reads scope 'session'    (needs an open session)
 *   workspace square  reads scope 'workspace'  (needs an open session)
 *   global square     reads scope 'global'     (works sessionless: the
 *                     sessionless describe still carries globalValues, so
 *                     it keeps bouncing with no session open at all)
 *
 * One describe stream feeds all three: a describe response carries every
 * scope's values at once, so the three squares share one fetch, one cache
 * entry, and one doorbell subscription per context.
 *
 * Animation continuity: physics (position, velocity) live in module scope
 * and survive unmounts, re-renders, and context switches. Through a
 * describe gap a square keeps flying on its last-known visuals and swaps
 * the moment the new context's truth lands. The rAF effect deps are
 * [cacheKey, visible] so value tweaks never restart the loop.
 */
window.__ModuleLoader__.load({ id: 'dsh-bouncing-squares-example', factory: (require) => {
  var module = { exports: {} }; var exports = module.exports;
  const React = require('react')

  const NS = 'bouncing-squares'

  // Per-scope config: base = the slider value that means 1x velocity.
  const SCOPES = {
    session:   { base: 3,   color: '#3b82f6', text: 'SESSION',   start: { x: 90,  y: 150 }, vel: { dx: 1.7,  dy: 1.2 } },
    workspace: { base: 2,   color: '#f59e0b', text: 'WORKSPACE', start: { x: 520, y: 320 }, vel: { dx: -1.5, dy: 1.6 } },
    global:    { base: 2.5, color: '#10b981', text: 'GLOBAL',    start: { x: 300, y: 500 }, vel: { dx: 1.3,  dy: -1.4 } },
  }

  const PREFIX = { none: '', arrow: '\u2192', star: '\u2605' }
  const SUFFIX = { fire: '\uD83D\uDD25', ice: '\u2744', dot: '\u2022' }

  let gs = undefined             // granularSettingsClient (set in apply)

  // ---- continuity state (module scope: survives unmounts and re-renders) ----
  const flights = {}             // scope -> { x, y, dx, dy }
  for (const scope of Object.keys(SCOPES)) {
    flights[scope] = {
      x: SCOPES[scope].start.x, y: SCOPES[scope].start.y,
      dx: SCOPES[scope].vel.dx, dy: SCOPES[scope].vel.dy,
    }
  }
  const lastVisual = {}          // scope -> snapshot of the last known visuals

  // Effective visuals for one scope: the context's truth when loaded, else
  // the snapshot (through describe gaps). undefined before the first load.
  const visualOf = (cacheKey, scope) => {
    const cfg = SCOPES[scope]
    if (gs === undefined || cacheKey === undefined) return lastVisual[scope]
    if (gs.loaded(cacheKey) !== true) return lastVisual[scope]
    const v = (key, fallback) => {
      const raw = gs.valueOf(cacheKey, NS, scope, key)
      return raw !== undefined ? raw : fallback
    }
    const rawColor = v('color', cfg.color)
    const rawText = v('text', cfg.text)
    const rawSpeed = v('speed', cfg.base)
    let label = typeof rawText === 'string' ? rawText : cfg.text
    if (scope === 'workspace') {
      const prefix = PREFIX[v('prefix', 'none')] || ''
      const rawSuffixes = v('suffixes', [])
      const suffixes = (Array.isArray(rawSuffixes) ? rawSuffixes : [])
        .map((k) => SUFFIX[k] || '').join('')
      label = prefix + label + suffixes
    }
    const visual = {
      visible: v('show', true) === true,
      color: typeof rawColor === 'string' ? rawColor : cfg.color,
      label: label,
      speed: typeof rawSpeed === 'number' ? rawSpeed : cfg.base,
    }
    if (scope === 'global') {
      const rawSize = v('size', 90)
      visual.size = typeof rawSize === 'number' && Number.isFinite(rawSize)
        ? Math.min(200, Math.max(40, rawSize)) : 90
    }
    if (scope === 'session') {
      const rawHello = v('hello', '')
      visual.hello = typeof rawHello === 'string' ? rawHello : ''
    }
    lastVisual[scope] = visual
    return visual
  }

  // One square per scope. The global square renders sessionless: its
  // cacheKey falls back to '' (the sessionless describe context).
  const squareOf = (scope) => {
    const cfg = SCOPES[scope]
    return (props) => {
      const sid = props.useSessions((s) => s.current)
      const hasSession = sid !== undefined && sid !== null
      const cacheKey = scope === 'global'
        ? (hasSession ? sid : '')
        : (hasSession ? sid : undefined)
      const [, force] = React.useState(0)
      React.useEffect(() => {
        if (gs === undefined || cacheKey === undefined) return
        // Service lifecycle: want the context, hear its updates, drop the want.
        const off = gs.onChange(cacheKey, () => force((n) => n + 1))
        gs.ensure(cacheKey)
        return () => { off(); gs.release(cacheKey) }
      }, [cacheKey])

      const visual = visualOf(cacheKey, scope)

      const ref = React.useRef(null)
      React.useEffect(() => {
        // Deps [cacheKey, visible]: the loop restarts only on a context or
        // visibility change, never on a mere value tweak. Physics resume
        // from `flight`, wherever they currently are.
        if (cacheKey === undefined) return
        if (visual === undefined || visual.visible !== true) return
        const flight = flights[scope]
        let raf = 0
        const step = () => {
          const el = ref.current     // read EVERY tick: the node is replaced
          if (el !== null && el !== undefined) {   // across remounts
            const w = window.innerWidth, h = window.innerHeight
            const sw = el.offsetWidth || 100, sh = el.offsetHeight || 100
            const cur = visualOf(cacheKey, scope)  // live speed, snapshot-safe
            const spd = cur !== undefined && typeof cur.speed === 'number' ? cur.speed : cfg.base
            const m = spd / cfg.base
            flight.x += flight.dx * m; flight.y += flight.dy * m
            if (flight.x <= 0) { flight.x = 0; flight.dx = -flight.dx }
            else if (flight.x + sw >= w) { flight.x = Math.max(0, w - sw); flight.dx = -flight.dx }
            if (flight.y <= 0) { flight.y = 0; flight.dy = -flight.dy }
            else if (flight.y + sh >= h) { flight.y = Math.max(0, h - sh); flight.dy = -flight.dy }
            el.style.transform = 'translate(' + flight.x + 'px,' + flight.y + 'px)'
          }
          raf = requestAnimationFrame(step)
        }
        raf = requestAnimationFrame(step)
        return () => { cancelAnimationFrame(raf) }
      }, [cacheKey, visual !== undefined && visual.visible === true])

      if (cacheKey === undefined) return null
      if (visual === undefined) return null        // first-ever load pending
      if (visual.visible !== true) return null
      return React.createElement('div', {
        ref: ref,
        className: 'bsq-square bsq-' + scope,
        style: {
          background: visual.color,
          ...(scope === 'global' && visual.size !== undefined
            ? { width: visual.size + 'px', height: visual.size + 'px' } : {}),
        },
        title: 'Bouncing Squares example (' + scope + ' settings)',
      }, visual.label)
    }
  }
  const SessionSquare = squareOf('session')
  const WorkspaceSquare = squareOf('workspace')
  const GlobalSquare = squareOf('global')

  // ---- session keybind: hello -> notification ----
  // Normalization matches the platform's keybind control (modifier order
  // Ctrl+Alt+Shift+Meta, uppercased key, Space for ' ').
  const comboOf = (e) => {
    const parts = []
    if (e.ctrlKey) parts.push('Ctrl')
    if (e.altKey) parts.push('Alt')
    if (e.shiftKey) parts.push('Shift')
    if (e.metaKey) parts.push('Meta')
    let key = e.key
    if (key === ' ') key = 'Space'
    if (key.length === 1) key = key.toUpperCase()
    parts.push(key)
    return parts.join('+')
  }
  const isEditable = (node) => {
    if (node === null || node === undefined) return false
    const tag = node.tagName
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT'
      || node.isContentEditable === true
  }
  const onKeyDown = (e) => {
    const binding = lastVisual.session !== undefined ? lastVisual.session.hello : ''
    if (typeof binding !== 'string' || binding === '') return
    if (isEditable(e.target) === true) return
    if (comboOf(e) === binding) {
      e.preventDefault()
      fetch('/bouncing-squares/hello', { method: 'POST' }).catch(() => {})
    }
  }

  module.exports = {
    name: 'bouncing-squares-client',
    // HARD dependency on the platform's client service + the seat service.
    inject: ['granularSettingsClient', 'slots'],
    apply(ctx) {
      gs = ctx.granularSettingsClient
      const tag = document.createElement('style')
      tag.dataset.plugin = 'dsh-bouncing-squares-example'
      tag.textContent = '.bsq-square{position:fixed;top:0;left:0;z-index:9980;pointer-events:none;color:#fff;font-weight:700;font-size:13px;letter-spacing:.08em;padding:30px 22px;box-sizing:border-box;border-radius:10px;box-shadow:0 8px 30px rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center;user-select:none;white-space:nowrap}'
      document.head.appendChild(tag)
      document.addEventListener('keydown', onKeyDown)

      const offSession = ctx.slots.inject('shell.overlay', () => ctx.slots.register(
        { name: 'shell.overlay', id: 'bsq-session', order: 88, label: 'Bouncing Squares (session)' },
        SessionSquare))
      const offWorkspace = ctx.slots.inject('shell.overlay', () => ctx.slots.register(
        { name: 'shell.overlay', id: 'bsq-workspace', order: 89, label: 'Bouncing Squares (workspace)' },
        WorkspaceSquare))
      const offGlobal = ctx.slots.inject('shell.overlay', () => ctx.slots.register(
        { name: 'shell.overlay', id: 'bsq-global', order: 90, label: 'Bouncing Squares (global)' },
        GlobalSquare))

      return () => {
        document.removeEventListener('keydown', onKeyDown)
        for (const off of [offSession, offWorkspace, offGlobal]) { try { off() } catch (e) {} }
        try { tag.remove() } catch (e) {}
      }
    },
  }
  return module.exports
} })
