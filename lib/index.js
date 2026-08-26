/**
 * dsh-bouncing-squares-example - host half.
 *
 * The example plugin for dsh-granular-settings: registers the settings that
 * drive three bouncing squares, one per scope. The same four keys ('show',
 * 'color', 'text', 'speed') exist in all three scopes so the scope axis is
 * easy to see, and each scope adds a control type the others do not have:
 *
 *   session:   'hello' keybind (fires a notification through the optional
 *              notifications service)
 *   workspace: 'prefix' enum + 'suffixes' multiselect (glyphs around the
 *              square's text)
 *   global:    'size' number (square side in px, 40 to 200)
 *
 * dsh-granular-settings is a HARD dependency: the squares are pure
 * demonstration surface, and their only controls live in the Granular
 * Settings page.
 */
export const name = 'bouncing-squares'

export const inject = ['granularSettings']

const NS = 'bouncing-squares'
const OWNER = 'Bouncing Squares'

export function apply(ctx) {
  const gs = ctx.granularSettings
  const regs = []
  const reg = (input) => {
    regs.push(gs.register({ namespace: NS, owner: OWNER, ...input }))
  }

  // ---- session scope: one value per session ----
  reg({
    scope: 'session', key: 'show', type: 'toggle',
    label: 'Show session square',
    description: 'Driven by session settings: every session has its own value.',
    defaultValue: true,
  })
  reg({ scope: 'session', key: 'color', type: 'color', label: 'Session square color', defaultValue: '#3b82f6' })
  reg({ scope: 'session', key: 'text', type: 'text', label: 'Session square text', defaultValue: 'SESSION' })
  reg({ scope: 'session', key: 'speed', type: 'slider', label: 'Session square speed', min: 0, max: 10, step: 0.5, defaultValue: 3 })
  reg({
    scope: 'session', key: 'hello', type: 'keybind',
    label: 'Say hello',
    description: 'Pressing this combo fires a notification (notifications plugin optional).',
    defaultValue: '',
  })

  // ---- workspace scope: one value per workspace, shared by its sessions ----
  reg({
    scope: 'workspace', key: 'show', type: 'toggle',
    label: 'Show workspace square',
    description: 'Driven by workspace settings: every session in this workspace shares the value.',
    defaultValue: true,
  })
  reg({ scope: 'workspace', key: 'color', type: 'color', label: 'Workspace square color', defaultValue: '#f59e0b' })
  reg({ scope: 'workspace', key: 'text', type: 'text', label: 'Workspace square text', defaultValue: 'WORKSPACE' })
  reg({ scope: 'workspace', key: 'speed', type: 'slider', label: 'Workspace square speed', min: 0, max: 10, step: 0.5, defaultValue: 2 })
  reg({
    scope: 'workspace', key: 'prefix', type: 'enum',
    label: 'Text prefix',
    options: [
      { value: 'none', label: 'None' },
      { value: 'arrow', label: '\u2192' },
      { value: 'star', label: '\u2605' },
    ],
    defaultValue: 'none',
  })
  reg({
    scope: 'workspace', key: 'suffixes', type: 'multiselect',
    label: 'Text suffixes',
    options: [
      { value: 'fire', label: '\uD83D\uDD25' },
      { value: 'ice', label: '\u2744' },
      { value: 'dot', label: '\u2022' },
    ],
    defaultValue: [],
  })

  // ---- global scope: one plugin-wide value, unrelated to any workspace ----
  reg({
    scope: 'global', key: 'show', type: 'toggle',
    label: 'Show global square',
    description: 'Driven by global settings: the same value in every workspace and session.',
    defaultValue: true,
  })
  reg({ scope: 'global', key: 'color', type: 'color', label: 'Global square color', defaultValue: '#10b981' })
  reg({ scope: 'global', key: 'text', type: 'text', label: 'Global square text', defaultValue: 'GLOBAL' })
  reg({ scope: 'global', key: 'speed', type: 'slider', label: 'Global square speed', min: 0, max: 10, step: 0.5, defaultValue: 2.5 })
  reg({
    scope: 'global', key: 'size', type: 'number',
    label: 'Global square size',
    description: 'Square side in pixels.',
    min: 40, max: 200,
    defaultValue: 90,
  })

  // ---- keybind bridge: the browser hears the combo, we push the greeting ----
  // through the OPTIONAL notifications service (installed separately).
  let offRoute = undefined
  const webServer = ctx.get('webServer')
  if (webServer !== undefined) {
    offRoute = webServer.register({
      kind: 'exact',
      path: '/bouncing-squares/hello',
      handler: async (req, res) => {
        res.setHeader('content-type', 'application/json')
        try {
          const notifications = ctx.get('notifications')
          if (notifications === undefined) {
            res.statusCode = 503
            res.end(JSON.stringify({ error: 'notifications service not installed' }))
            return
          }
          const note = notifications.push({
            title: 'Hello from Bouncing Squares',
            body: 'The session keybind works end to end.',
            severity: 'info',
            source: 'bouncing-squares',
          })
          res.statusCode = note !== undefined ? 200 : 500
          res.end(JSON.stringify({ ok: note !== undefined }))
        } catch (e) {
          res.statusCode = 500
          res.end(JSON.stringify({ error: String((e && e.message) || e) }))
        }
      },
    })
  }

  return () => {
    for (const r of regs) { try { r.dispose() } catch (e) {} }
    if (offRoute !== undefined) { try { offRoute() } catch (e) {} }
  }
}
