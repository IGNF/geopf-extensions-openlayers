export default LruCache;
/**
 * Cache LRU des couches d'aperçu (PRV-PERF-021).
 * `onEvict` libère la ressource évincée.
 */
declare class LruCache {
    /**
     * @param {Number} max - nombre maximal d'entrées
     * @param {Function} [onEvict] - appelé avec (valeur, clé) à l'éviction
     */
    constructor(max: number, onEvict?: Function);
    max: number;
    onEvict: Function | undefined;
    items: Map<any, any>;
    /**
     * @param {String} key - clé
     * @returns {*} la valeur, qui devient la plus récente
     */
    get(key: string): any;
    /**
     * @param {String} key - clé
     * @param {*} value - valeur
     */
    set(key: string, value: any): void;
    /** Vide le cache en libérant chaque entrée. */
    clear(): void;
}
//# sourceMappingURL=LruCache.d.ts.map