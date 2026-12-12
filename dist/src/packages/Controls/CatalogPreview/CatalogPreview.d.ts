export default CatalogPreview;
export type CatalogPreviewOptions = {
    /**
     * - contrôle Catalogue dont on prévisualise les couches
     */
    catalog: ol.control.Catalog;
    /**
     * - conteneur du contrôle (par défaut `document.body`)
     */
    target?: string | HTMLElement | undefined;
    /**
     * - ({type:"open"|"ready"|"warning"|"error"|"add", ...}) pour la mesure (ex. Matomo)
     */
    onEvent?: Function | undefined;
    /**
     * - couche WMTS du fond de l'aperçu
     */
    basemap?: string | undefined;
    /**
     * - émet `catalog:hover:*` depuis les événements DOM si le
     * Catalogue ne le fait pas (sans danger s'il le fait déjà : l'ouverture est idempotente)
     */
    hoverBridge?: boolean | undefined;
    /**
     * - émet `catalog:row:expand` et `catalog:row:collapse`
     * depuis les boutons « En savoir plus » pour afficher l'aperçu intégré dans le détail
     */
    collapseBridge?: boolean | undefined;
    /**
     * - cf. {@link LayerPreview}
     */
    intentDelay?: number | undefined;
    /**
     * - cf. {@link LayerPreview}
     */
    closeDelay?: number | undefined;
    /**
     * - cf. {@link LayerPreview}
     */
    loadTimeout?: number | undefined;
    /**
     * - cf. {@link LayerPreview}
     */
    cacheSize?: number | undefined;
};
/**
 * @typedef {Object} CatalogPreviewOptions
 * @property {ol.control.Catalog} catalog - contrôle Catalogue dont on prévisualise les couches
 * @property {HTMLElement|String} [target] - conteneur du contrôle (par défaut `document.body`)
 * @property {Function} [onEvent] - ({type:"open"|"ready"|"warning"|"error"|"add", ...}) pour la mesure (ex. Matomo)
 * @property {String} [basemap="GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2"] - couche WMTS du fond de l'aperçu
 * @property {Boolean} [hoverBridge=true] - émet `catalog:hover:*` depuis les événements DOM si le
 *   Catalogue ne le fait pas (sans danger s'il le fait déjà : l'ouverture est idempotente)
 * @property {Boolean} [collapseBridge=false] - émet `catalog:row:expand` et `catalog:row:collapse`
 *   depuis les boutons « En savoir plus » pour afficher l'aperçu intégré dans le détail
 * @property {Number} [intentDelay=350] - cf. {@link LayerPreview}
 * @property {Number} [closeDelay=150] - cf. {@link LayerPreview}
 * @property {Number} [loadTimeout=6000] - cf. {@link LayerPreview}
 * @property {Number} [cacheSize=8] - cf. {@link LayerPreview}
 */
/**
 * Contrôle de prévisualisation des couches du Catalogue : au survol d'une ligne,
 * une mini-carte s'ouvre à côté de la ligne.
 *
 * Événements du Catalogue consommés :
 *  - `catalog:loaded`      : le catalogue est chargé → création de l'aperçu ;
 *  - `catalog:hover:enter` : `{ layerId, target: <ligne>, pointerType? }` → ouverture ;
 *  - `catalog:hover:leave` : fermeture différée.
 *
 * Événements optionnels (si le Catalogue les émet) : `catalog:preview:activate`,
 * `catalog:row:expand`, `catalog:row:collapse`, `catalog:scroll`, `catalog:tab:change`,
 * `catalog:filter:change`, `catalog:hidden`.
 *
 * Prérequis : le Catalogue doit être instancié avant le contrôle (`catalog` est une instance, pas
 * une classe ni un sélecteur). Il n'a pas besoin d'être déjà chargé : l'aperçu s'initialise sur
 * `catalog:loaded`, ou immédiatement si les couches sont déjà disponibles à l'ajout à la carte.
 *
 * @example
 * var catalog = new ol.control.Catalog({ position : "top-left" }); // 1. d'abord le Catalogue
 * map.addControl(catalog);
 * map.addControl(new ol.control.CatalogPreview({ catalog : catalog })); // 2. puis l'aperçu
 *
 * @alias ol.control.CatalogPreview
 */
declare class CatalogPreview extends Control {
    /**
     * @param {CatalogPreviewOptions} options - options
     */
    constructor(options: CatalogPreviewOptions);
    options: {
        basemap: string;
        hoverBridge: boolean;
        collapseBridge: boolean;
    } & CatalogPreviewOptions;
    /** @type {ol.control.Catalog} */
    _catalog: ol.control.Catalog;
    /** @type {LayerPreview|null} */
    _layerPreview: LayerPreview | null;
    _inlineTarget: any;
    _unsubscribers: any[];
    _bridged: boolean;
    _collapseBridged: boolean;
    /**
     * Instance de {@link LayerPreview} (disponible une fois le catalogue chargé).
     * @returns {LayerPreview|null} l'aperçu
     */
    getLayerPreview(): LayerPreview | null;
    /**
     * Surcharge de la méthode setMap d'OpenLayers : l'écoute du Catalogue démarre à l'ajout
     * du contrôle à la carte, et s'arrête (libération complète) à son retrait.
     *
     * @param {ol.Map} map - carte, ou null au retrait
     */
    setMap(map: ol.Map): void;
    /**
     * Lit l'identifiant de couche d'un événement du Catalogue.
     * Accepte `layerId`, `layerID`, ou l'attribut `data-layer` de la ligne (`target`).
     *
     * @param {Object} e - événement du Catalogue
     * @returns {String|undefined} identifiant au format "name:service"
     * @private
     */
    private _layerIdOf;
    /**
     * @param {String} type - type d'événement du Catalogue
     * @param {Function} fn - écouteur
     * @private
     */
    private _listen;
    /** @private */
    private _attach;
    /** @private */
    private _detach;
    /** @private */
    private _onLoaded;
    /**
     * Entrée du catalogue à partir de "name:service" (valeur de data-layer).
     * @param {String} id - identifiant de couche
     * @returns {Object|undefined} entrée du catalogue
     * @private
     */
    private _resolveLayer;
    /**
     * @param {String} id - identifiant de couche
     * @returns {Boolean} si l'aperçu est désactivé
     * @private
     */
    private _isPreviewDisabled;
    /**
     * Même logique que Catalog.addLayer : la configuration n'est passée que si Gp.Config n'est pas chargée.
     * @param {Object} entry - entrée du catalogue
     * @returns {Object|null} configuration
     * @private
     */
    private _configurationFor;
    /**
     * Fabrique : NOUVELLE couche, jamais ajoutée à la carte principale (PRV-FUN-060/061).
     * @param {Object} entry - entrée du catalogue
     * @returns {Object} couche OpenLayers
     * @private
     */
    private _createLayer;
    /**
     * @returns {Object} couche de fond neutre (niveaux de gris via CSS)
     * @private
     */
    private _createBasemap;
    /**
     * Vue courante de la carte principale, convertie en lon/lat + dénominateur d'échelle.
     * @returns {Object|null} {center:[lon,lat], scaleDenominator}
     * @private
     */
    private _getCurrentView;
    /**
     * Place la bulle à côté de la ligne fournie par le Catalogue. Pas d'espace mort entre ligne
     * et bulle (le décalage visuel se fait par padding interne), sinon la sortie de ligne ferme
     * avant l'entrée dans la bulle.
     * @param {HTMLElement} row - ligne du catalogue
     * @private
     */
    private _placeNextTo;
    /**
     * Pont DOM → événements du Catalogue pour l'aperçu intégré dans le détail d'une ligne.
     * @private
     */
    private _bridgeCollapse;
    /**
     * Pont DOM → événements du Catalogue, si le Catalogue n'émet pas `catalog:hover:*`.
     * @private
     */
    private _bridgeHover;
}
import Control from "../Control";
import LayerPreview from "./LayerPreview.js";
//# sourceMappingURL=CatalogPreview.d.ts.map