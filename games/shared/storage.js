/**
 * Namespaced localStorage wrapper with safe fallback when storage is unavailable.
 */

const PREFIX = 'np.games';

/**
 * Create a scoped storage handle for a specific game or global namespace.
 * @param {string} namespace
 */
export function createStorage(namespace) {
  const keyOf = (key) => `${PREFIX}.${namespace}.${key}`;

  return {
    /**
     * @template T
     * @param {string} key
     * @param {T} [fallback=null]
     * @returns {T}
     */
    get(key, fallback = null) {
      try {
        const raw = window.localStorage.getItem(keyOf(key));
        return raw === null ? fallback : JSON.parse(raw);
      } catch {
        return fallback;
      }
    },

    /**
     * @param {string} key
     * @param {unknown} value
     */
    set(key, value) {
      try {
        window.localStorage.setItem(keyOf(key), JSON.stringify(value));
      } catch {
        // Ignore quota / privacy mode errors
      }
    },

    /**
     * @param {string} key
     */
    remove(key) {
      try {
        window.localStorage.removeItem(keyOf(key));
      } catch {
        // Ignore storage errors
      }
    },
  };
}
