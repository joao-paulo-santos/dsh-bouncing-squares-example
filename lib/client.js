/**
 * dsh-bouncing-squares-example - browser half.
 *
 * Three bouncing squares (shell.overlay seat), one per granular-settings
 * scope, each driven purely by the platform's useSetting hook:
 *
 *   const [color] = gs.useSetting(NS, scope, 'color')
 *
 * The platform owns the session context, describe caching, doorbell
 * resubscription, default fallback, and writes. What is left here is
 * squares and physics: flight state lives in module scope and survives
 * unmounts, re-renders, and context switches; value changes take effect on
 * the next animation tick without restarting the flight.
 *
 * Session and workspace squares need an open session (no session: their
 * values read as defaults and `show` is undefined, so they hide). The
 * global square works sessionless, which is half the point of the demo.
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

  let gs = undefined   // granularSettings client service (set in apply)

  // ---- physics (module scope: survive unmounts, re-renders, switches) ----
  const flights = {}
  for (const scope of Object.keys(SCOPES)) {
    flights[scope] = {
      x: SCOPES[scope].start.x, y: SCOPES[scope].start.y,
      dx: SCOPES[scope].vel.dx, dy: SCOPES[scope].vel.dy,
    }
  }

  // One square component per scope. Hook calls are conditional on `scope`,
  // which is a per-component CONSTANT (fixed by the closure), so hook order
  // is stable across renders of any given square.
  const squareOf = (scope) => {
    const cfg = SCOPES[scope]
    const Square = () => {
      const [show] = gs.useSetting(NS, scope, 'show')
      const [color] = gs.useSetting(NS, scope, 'color')
      const [text] = gs.useSetting(NS, scope, 'text')
      const [speed] = gs.useSetting(NS, scope, 'speed')
      const [prefix] = scope === 'workspace' ? gs.useSetting(NS, scope, 'prefix') : [undefined]
      const [suffixes] = scope === 'workspace' ? gs.useSetting(NS, scope, 'suffixes') : [undefined]
      const [size] = scope === 'global' ? gs.useSetting(NS, scope, 'size') : [undefined]
      // The session square's hello keybind: the platform normalizes combos
      // and skips editable targets; we only supply the action.
      if (scope === 'session') {
        gs.useKeybind(NS, scope, 'hello', () => {
          fetch('/bouncing-squares/hello', { method: 'POST' }).catch(() => {})
        })
      }

      let label = typeof text === 'string' ? text : cfg.text
      if (scope === 'workspace') {
        label = (PREFIX[prefix] || '') + label
          + (Array.isArray(suffixes) ? suffixes.map((k) => SUFFIX[k] || '').join('') : '')
      }
      const visual = {
        color: typeof color === 'string' ? color : cfg.color,
        label: label,
        speed: typeof speed === 'number' ? speed : cfg.base,
        size: scope === 'global' && typeof size === 'number' && Number.isFinite(size)
          ? Math.min(200, Math.max(40, size)) : undefined,
      }

      // The rAF loop reads the LATEST visuals through a ref: value changes
      // never restart the flight, they just apply on the next tick.
      const visualRef = React.useRef(visual)
      visualRef.current = visual

      const ref = React.useRef(null)
      React.useEffect(() => {
        if (show !== true) return
        const flight = flights[scope]
        let raf = 0
        const step = () => {
          const el = ref.current
          if (el !== null && el !== undefined) {
            const w = window.innerWidth, h = window.innerHeight
            const sw = el.offsetWidth || 100, sh = el.offsetHeight || 100
            const m = visualRef.current.speed / cfg.base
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
      }, [show === true])

      if (show !== true) return null
      return React.createElement('div', {
        ref: ref,
        className: 'bsq-square bsq-' + scope,
        style: {
          background: visual.color,
          ...(visual.size !== undefined ? { width: visual.size + 'px', height: visual.size + 'px' } : {}),
        },
        title: 'Bouncing Squares example (' + scope + ' settings)',
      }, visual.label)
    }
    return Square
  }

  module.exports = {
    name: 'bouncing-squares-client',
    inject: ['granularSettings', 'slots'],
    apply(ctx) {
      gs = ctx.granularSettings
      const tag = document.createElement('style')
      tag.dataset.plugin = 'dsh-bouncing-squares-example'
      tag.textContent = '.bsq-square{position:fixed;top:0;left:0;z-index:9980;pointer-events:none;color:#fff;font-weight:700;font-size:13px;letter-spacing:.08em;padding:30px 22px;box-sizing:border-box;border-radius:10px;box-shadow:0 8px 30px rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center;user-select:none;white-space:nowrap}'
      document.head.appendChild(tag)

      const offs = Object.keys(SCOPES).map((scope, i) =>
        ctx.slots.inject('shell.overlay', () => ctx.slots.register(
          { name: 'shell.overlay', id: 'bsq-' + scope, order: 88 + i, label: 'Bouncing Squares (' + scope + ')' },
          squareOf(scope))))

      return () => {
        for (const off of offs) { try { off() } catch (e) {} }
        try { tag.remove() } catch (e) {}
      }
    },
  }
  return module.exports
} })
