# Games — Modular Plug-and-Play Architecture

Zero-build, zero-dependency browser games using vanilla HTML, CSS, and native ES modules.

## Directory Layout

```text
games/
├── index.html          # Auto-generated hub rendered from registry.js
├── registry.js         # Single source of truth for categories and game metadata
├── shared/
│   ├── games.css       # Shared dark theme, layout, buttons, toolbar, stage
│   ├── dom.js          # Trusted-Types-safe DOM helpers (no innerHTML)
│   ├── storage.js      # Namespaced localStorage wrapper (np.games.<slug>.*)
│   ├── sound.js        # Web Audio API SFX presets + persisted mute state
│   ├── input.js        # Keyboard & touch swipe helpers with cleanup
│   ├── shell.js        # Shared header, stats, toolbar, live status, and GameAPI
│   ├── agent.js        # WebMCP & window.__gameAgent hook layer
│   ├── hub.js          # Renders the /games/ hub page from registry.js
│   └── boot.js         # Zero-inline-JS game entry bootstrapper
└── _template/          # Starter blueprint for adding a new game
    ├── index.html
    ├── game.css
    └── game.js
```

## Adding a New Game (3 Steps)

1. **Copy the template folder:**
   Duplicate `games/_template/` to `games/<slug>/`.
2. **Update `games/<slug>/index.html`:**
   - Remove `<meta name="robots" content="noindex">`
   - Set `<title>`, `<meta name="description">`, and `<link rel="canonical">`
   - Set `data-game="<slug>"` on `<div id="app" data-game="<slug>">`
3. **Implement `games/<slug>/game.js` and activate in `games/registry.js`:**
   - Export `mount(root, api)` returning `{ reset?, destroy? }`
   - Set `status: 'ready'` (or add a new entry) in `games/registry.js`

## Module Contract (`mount(root, api)`)

| Helper | Purpose |
| --- | --- |
| `api.el(tag, attrs, ...children)` | Trusted-Types-safe element builder (never uses `innerHTML`) |
| `api.clear(node)` | Clears children via `replaceChildren()` |
| `api.setStatus(text)` | Updates the accessible `aria-live="polite"` status line |
| `api.setScore(value, label?)` | Shows and updates the score stat in the header |
| `api.setBest(value, opts?)` | Compares and persists best score (`{ lowerIsBetter, label, format }`) |
| `api.getBest()` | Returns saved best score or `null` |
| `api.storage` | Scoped `get(key, fallback)` / `set(key, val)` / `remove(key)` |
| `api.sound` | `play('move' \| 'tick' \| 'match' \| 'win' \| 'lose')` or `play('tone', { freq, duration })` |
| `api.addControls(...nodes)` | Mounts game-specific controls (difficulty, mode) in the toolbar |
| `api.onReset(fn)` | Wires a handler to the shared Restart button |
| `api.onKeys(map, opts?)` | Keyboard bindings with automatic cleanup |
| `api.onSwipe(el, cb, opts?)` | Touch swipe gestures with automatic cleanup |
| `api.onCleanup(fn)` | Registers custom teardown (timers, `requestAnimationFrame`, listeners) |
| `api.registerAgent(config)` | Registers WebMCP tools (`get_game_state`, `play_move`, `restart_game`) and `window.__gameAgent` for browser agents |

## Local Preview

Because ES modules require HTTP, serve the repository root locally:

```sh
python -m http.server 8000
```

Then open `http://localhost:8000/games/` or `http://localhost:8000/games/_template/`.
