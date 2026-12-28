/**
 * Shared WebMCP & browser-agent hook layer for /games/.
 * Feature-detects WebMCP safely and exposes deterministic hooks for agents.
 */

function getModelContext() {
  try {
    return document.modelContext || navigator.modelContext;
  } catch {
    return undefined;
  }
}

/**
 * Safely register a WebMCP tool if supported by the browser.
 * Returns an idempotent unregister function.
 * @param {{ name: string, description?: string, inputSchema?: object, execute: (input?: any) => Promise<any> | any }} tool
 * @returns {() => void}
 */
export function registerWebMcpTool(tool) {
  const mc = getModelContext();
  let unregistered = false;

  if (mc && typeof mc.registerTool === 'function') {
    try {
      const res = mc.registerTool(tool);
      if (res && typeof res.catch === 'function') {
        res.catch(() => {});
      }
    } catch {
      // Ignore unsupported or failed registration
    }
  }

  return () => {
    if (unregistered) return;
    unregistered = true;
    const current = getModelContext() || mc;
    if (current && typeof current.unregisterTool === 'function') {
      try {
        const res = current.unregisterTool(tool.name);
        if (res && typeof res.catch === 'function') {
          res.catch(() => {});
        }
      } catch {
        // Ignore teardown errors
      }
    }
  };
}

/**
 * Attach WebMCP tools and window.__gameAgent for an active game instance.
 * @param {{
 *   meta: { slug: string, title: string },
 *   getReset: () => (() => any) | null,
 *   config: {
 *     description: string,
 *     moveSchema: object,
 *     getState: () => object,
 *     move: (input: any) => object,
 *   },
 * }} opts
 * @returns {() => void}
 */
export function attachGameAgent({ meta, getReset, config }) {
  const readState = () => ({
    game: meta.slug,
    title: meta.title,
    ...config.getState(),
  });

  const runMove = (input) => {
    const result = config.move(input || {});
    return {
      ...result,
      state: readState(),
    };
  };

  const runRestart = () => {
    const reset = getReset();
    if (typeof reset === 'function') {
      reset();
    }
    return {
      ok: true,
      state: readState(),
    };
  };

  const unregisters = [
    registerWebMcpTool({
      name: 'get_game_state',
      description: 'Read the current state of the active game.',
      inputSchema: { type: 'object', properties: {} },
      execute: async () => readState(),
    }),
    registerWebMcpTool({
      name: 'play_move',
      description: config.description,
      inputSchema: config.moveSchema,
      execute: async (input) => runMove(input),
    }),
    registerWebMcpTool({
      name: 'restart_game',
      description: 'Restart the current game.',
      inputSchema: { type: 'object', properties: {} },
      execute: async () => runRestart(),
    }),
  ];

  const agent = {
    slug: meta.slug,
    title: meta.title,
    description: config.description,
    moveSchema: config.moveSchema,
    getState: readState,
    move: runMove,
    restart: runRestart,
  };

  window.__gameAgent = agent;

  return () => {
    for (const unregister of unregisters) {
      unregister();
    }
    if (window.__gameAgent === agent) {
      delete window.__gameAgent;
    }
  };
}
