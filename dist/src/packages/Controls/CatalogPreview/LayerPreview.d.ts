export namespace DEFAULTS_OPTIONS {
    export let intentDelay: number;
    export let closeDelay: number;
    export let loadTimeout: number;
    export let cacheSize: number;
    export let respectSaveData: boolean;
    export { DEFAULTS_ZONES as zones };
}
export default LayerPreview;
export type LayerPreviewOptions = {
    /**
     * - conteneur fourni par l'hôte (bulle) ; la classe n'écrit que dedans
     */
    target: HTMLElement;
    /**
     * - fabrique (entry) → NOUVELLE couche, sans effet de bord
     */
    createLayer: Function;
    /**
     * - fabrique () → couche de fond neutre
     */
    createBasemap: Function;
    /**
     * - (layerId) → entrée du catalogue
     */
    resolveLayer: Function;
    /**
     * - () → {center:[lon,lat], scaleDenominator}|null
     */
    getCurrentView?: Function | undefined;
    /**
     * - ({type:"open"|"ready"|"warning"|"error", layerId, trigger, ...}) → void
     */
    onEvent?: Function | undefined;
    /**
     * - délai d'intention au survol (ms)
     */
    intentDelay?: number | undefined;
    /**
     * - délai de fermeture au survol (ms)
     */
    closeDelay?: number | undefined;
    /**
     * - délai de chargement maximal (ms)
     */
    loadTimeout?: number | undefined;
    /**
     * - taille du cache de couches
     */
    cacheSize?: number | undefined;
    /**
     * - pas d'aperçu au survol si `saveData`
     */
    respectSaveData?: boolean | undefined;
    /**
     * - zones de référence
     */
    zones?: any[] | undefined;
};
/**
 * Zones de référence,
 * par ordre de priorité (annexe A.1).
 */
declare const DEFAULTS_ZONES: {
    id: string;
    name: string;
    center: number[];
}[];
/**
 * @typedef {Object} LayerPreviewOptions
 * @property {HTMLElement} target - conteneur fourni par l'hôte (bulle) ; la classe n'écrit que dedans
 * @property {Function} createLayer - fabrique (entry) → NOUVELLE couche, sans effet de bord
 * @property {Function} createBasemap - fabrique () → couche de fond neutre
 * @property {Function} resolveLayer - (layerId) → entrée du catalogue
 * @property {Function} [getCurrentView] - () → {center:[lon,lat], scaleDenominator}|null
 * @property {Function} [onEvent] - ({type:"open"|"ready"|"warning"|"error", layerId, trigger, ...}) → void
 * @property {Number} [intentDelay=350] - délai d'intention au survol (ms)
 * @property {Number} [closeDelay=150] - délai de fermeture au survol (ms)
 * @property {Number} [loadTimeout=6000] - délai de chargement maximal (ms)
 * @property {Number} [cacheSize=8] - taille du cache de couches
 * @property {Boolean} [respectSaveData=true] - pas d'aperçu au survol si `saveData`
 * @property {Array} [zones] - zones de référence
 */
/**
 * Aperçu d'une couche du catalogue dans une mini-carte
 * (SPEC-CAT-PRV-001 §7.3 à 7.5).
 *
 * Une instance gère une mini-carte ({@link MapPreview})
 * et un seul aperçu actif à la fois (PRV-FUN-051).
 * La carte est créée à la première ouverture et réutilisée ensuite.
 *
 * @example
 * var preview = new LayerPreview({ target, createLayer, createBasemap, resolveLayer });
 * preview.open("PLAN.IGN:TMS", { trigger : "pointer" });
 * preview.close({ trigger : "pointer" });
 * preview.dispose();
 */
declare class LayerPreview {
    /**
     * @param {LayerPreviewOptions} options - options
     */
    constructor(options: LayerPreviewOptions);
    options: {
        intentDelay: number;
        closeDelay: number;
        loadTimeout: number;
        cacheSize: number;
        respectSaveData: boolean;
        zones: {
            id: string;
            name: string;
            center: number[];
        }[];
    } & LayerPreviewOptions;
    _dom: any;
    _host: HTMLElement;
    _cache: LruCache;
    _mapPreview: MapPreview | null;
    _activeId: any;
    _lastTrigger: string | null;
    _openedAt: number | null;
    _token: number;
    _intentTimer: NodeJS.Timeout | null;
    _closeTimer: NodeJS.Timeout | null;
    _intentPending: boolean;
    _disposed: boolean;
    _onRootEnter: () => void;
    _onRootLeave: () => void;
    _onKeyDown: (e: any) => void;
    /**
     * Ouvre l'aperçu de `layerId`. Remplace l'aperçu en cours le cas échéant.
     * Avec le déclencheur "pointer", rien n'est fait avant `intentDelay` (PRV-FUN-014).
     * Une couche dont `preview.disabled` vaut true ne peut pas être prévisualisée.
     *
     * @param {String} layerId - identifiant de la couche
     * @param {Object} [opts] - options
     * @param {String} [opts.trigger="pointer"] - "pointer" | "focus" | "inline"
     * @param {HTMLElement} [opts.target] - conteneur du moment (bulle ou détail de ligne)
     */
    open(layerId: string, { trigger, target }?: {
        trigger?: string | undefined;
        target?: HTMLElement | undefined;
    }): void;
    /**
     * Ferme l'aperçu. Avec `trigger: "pointer"`, la fermeture est différée de `closeDelay`
     * (annulée si le pointeur entre dans la bulle ou si un nouvel `open` survient).
     *
     * @param {Object} [opts] - options
     * @param {String} [opts.trigger] - "pointer" pour une fermeture différée
     */
    close({ trigger }?: {
        trigger?: string | undefined;
    }): void;
    /**
     * Consigne l'ajout de la couche prévisualisée au Catalogue, s'il est encore actif.
     * @param {Object} event - événement `catalog:layer:add`
     */
    recordLayerAdd(event: any): void;
    /**
     * Libère la mini-carte, le cache de couches, les écouteurs et le DOM.
     * À appeler une seule fois, à la destruction du widget ou du panneau.
     */
    dispose(): void;
    /**
     * @param {String} type - type d'événement
     * @param {Object} data - données
     * @private
     */
    private _emit;
    /** @private */
    private _scheduleClose;
    /** @private */
    private _doClose;
    /**
     * @param {String} layerId - identifiant de la couche
     * @param {String} trigger - déclencheur
     * @param {Number} myToken - jeton de la demande
     * @private
     */
    private _run;
}
import LruCache from "./LruCache.js";
import MapPreview from "./MapPreview.js";
//# sourceMappingURL=LayerPreview.d.ts.map