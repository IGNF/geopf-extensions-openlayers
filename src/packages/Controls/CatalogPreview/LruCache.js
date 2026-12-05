/**
 * Cache LRU des couches d'aperçu (PRV-PERF-021).
 * `onEvict` libère la ressource évincée.
 */
class LruCache {

    /**
     * @param {Number} max - nombre maximal d'entrées
     * @param {Function} [onEvict] - appelé avec (valeur, clé) à l'éviction
     */
    constructor (max, onEvict) {
        this.max = max;
        this.onEvict = onEvict;
        this.items = new Map();
    }

    /**
     * @param {String} key - clé
     * @returns {*} la valeur, qui devient la plus récente
     */
    get (key) {
        if (!this.items.has(key)) {
            return undefined;
        }
        const value = this.items.get(key);
        this.items.delete(key);
        this.items.set(key, value);
        return value;
    }

    /**
     * @param {String} key - clé
     * @param {*} value - valeur
     */
    set (key, value) {
        this.items.delete(key);
        this.items.set(key, value);
        while (this.items.size > this.max) {
            const [oldKey, oldValue] = this.items.entries().next().value;
            this.items.delete(oldKey);
            if (this.onEvict) {
                this.onEvict(oldValue, oldKey);
            }
        }
    }

    /** Vide le cache en libérant chaque entrée. */
    clear () {
        for (const [k, v] of this.items) {
            if (this.onEvict) {
                this.onEvict(v, k);
            }
        }
        this.items.clear();
    }

}

export default LruCache;
