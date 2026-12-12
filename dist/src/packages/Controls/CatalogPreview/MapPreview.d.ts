export default MapPreview;
/**
 * Mini-carte OpenLayers isolée :
 * UNE instance de ol/Map réutilisée pour tous les aperçus (PRV-PERF-011).
 * On échange la couche et la vue ; on ne recrée jamais la carte.
 */
declare class MapPreview {
    /**
     * Libère une couche et sa source.
     * @param {Object} layer - couche OpenLayers
     */
    static disposeLayer(layer: any): void;
    /**
     * @param {Object} o - options
     * @param {HTMLElement} o.target - conteneur de la carte
     * @param {Object} o.basemap - couche de fond
     */
    constructor({ target, basemap }: {
        target: HTMLElement;
        basemap: any;
    });
    basemap: any;
    layer: any;
    _cancelWait: (() => void) | null;
    view: View;
    map: Map;
    /** Recalcule la taille (conteneur affiché ou déplacé). */
    updateSize(): void;
    /**
     * Remplace la couche d'aperçu (la précédente reste en cache, elle n'est pas
     * détruite) et applique la vue.
     * @param {Object} layer - couche
     * @param {Object} view - {center:[lon,lat], scaleDenominator}
     */
    show(layer: any, { center, scaleDenominator }: any): void;
    /**
     * Applique la vue sans modifier les couches.
     * @param {Object} view - {center:[lon,lat], scaleDenominator}
     */
    setView({ center, scaleDenominator }: any): void;
    /** Retire la couche courante sans la détruire. */
    clearLayer(): void;
    /**
     * Résout après le rendu d'une ressource de la couche ou quand le rendu
     * complet est terminé ; rejette `{code:"load"}` si toutes les requêtes
     * échouent ou après `timeoutMs`, `{code:"cancelled"}` si remplacé ou fermé.
     * @param {Number} timeoutMs - délai maximal
     * @returns {Promise} promesse
     */
    whenReady(timeoutMs: number): Promise<any>;
    /** Libère la carte, le fond et les écouteurs. */
    dispose(): void;
}
import View from "ol/View.js";
import Map from "ol/Map.js";
//# sourceMappingURL=MapPreview.d.ts.map