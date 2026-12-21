// import CSS
import "../../CSS/Controls/CatalogPreview/GPFcatalogPreview.css";

// import OpenLayers
import Control from "../Control";
import { toLonLat, getPointResolution } from "ol/proj";

// import local
import Config from "../../Utils/Config";
import LayerConfig from "../../Utils/LayerConfigUtils";
import LayerUtils from "../../Utils/LayerUtils.js";
import GeoportalWFS from "../../Layers/LayerWFS";
import GeoportalWMS from "../../Layers/LayerWMS";
import GeoportalWMTS from "../../Layers/LayerWMTS";
import GeoportalMapBox from "../../Layers/LayerMapBox";
import LayerPreview from "./LayerPreview.js";

const CATALOG_LOADED = "catalog:loaded";
const CATALOG_LAYER_ADD = "catalog:layer:add";
const CATALOG_HOVER_ENTER = "catalog:hover:enter";
const CATALOG_HOVER_LEAVE = "catalog:hover:leave";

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
class CatalogPreview extends Control {

    /**
     * @param {CatalogPreviewOptions} options - options
     */
    constructor (options) {
        options = options || {};
        // Le Catalogue doit exister : on attend l'instance du contrôle, pas une classe, un id ou un sélecteur.
        const catalog = options.catalog;
        if (!catalog || typeof catalog.on !== "function" || typeof catalog.un !== "function"
            || typeof catalog.dispatchEvent !== "function") {
            throw new TypeError(
                "CatalogPreview: l'option \"catalog\" doit être une instance de ol.control.Catalog, "
                + "à créer avant CatalogPreview"
            );
        }

        // L'élément du contrôle est le conteneur de la bulle, positionné à côté de la ligne survolée.
        const element = document.createElement("div");
        element.className = "gpf-layer-preview-bubble";

        super({
            element : element,
            target : options.target || document.body
        });

        this.options = Object.assign({
            basemap : "GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2",
            hoverBridge : true,
            collapseBridge : false
        }, options);

        /** @type {ol.control.Catalog} */
        this._catalog = options.catalog;
        /** @type {LayerPreview|null} */
        this._layerPreview = null;
        this._inlineTarget = null;
        this._unsubscribers = [];
        this._bridged = false;
        this._collapseBridged = false;
    }

    /**
     * Instance de {@link LayerPreview} (disponible une fois le catalogue chargé).
     * @returns {LayerPreview|null} l'aperçu
     */
    getLayerPreview () {
        return this._layerPreview;
    }

    /**
     * Surcharge de la méthode setMap d'OpenLayers : l'écoute du Catalogue démarre à l'ajout
     * du contrôle à la carte, et s'arrête (libération complète) à son retrait.
     *
     * @param {ol.Map} map - carte, ou null au retrait
     */
    setMap (map) {
        super.setMap(map);
        if (map) {
            this._attach();
        } else {
            this._detach();
        }
    }

    // ################################################################### //
    // ######################## private methods ########################## //
    // ################################################################### //

    /**
     * Lit l'identifiant de couche d'un événement du Catalogue.
     * Accepte `layerId`, `layerID`, ou l'attribut `data-layer` de la ligne (`target`).
     *
     * @param {Object} e - événement du Catalogue
     * @returns {String|undefined} identifiant au format "name:service"
     * @private
     */
    _layerIdOf (e) {
        if (!e) {
            return undefined;
        }
        if (e.layerId || e.layerID) {
            return e.layerId || e.layerID;
        }
        const row = e.target;
        const input = row && row.querySelector ? row.querySelector("input[data-layer]") : null;
        return input ? input.dataset.layer : undefined;
    }

    /**
     * @param {String} type - type d'événement du Catalogue
     * @param {Function} fn - écouteur
     * @private
     */
    _listen (type, fn) {
        this._catalog.on(type, fn);
        this._unsubscribers.push(() => this._catalog.un(type, fn));
    }

    /** @private */
    _attach () {
        if (this._unsubscribers.length) {
            return;
        }

        this._listen(CATALOG_LOADED, () => this._onLoaded());
        this._listen(CATALOG_LAYER_ADD, (e) => {
            if (this._layerPreview) {
                this._layerPreview.recordLayerAdd(e);
            }
        });
        // branchement tardif : le Catalogue a déjà fini de charger
        if (this._catalog.layersList && Object.keys(this._catalog.layersList).length > 0) {
            this._onLoaded();
        }

        this._listen(CATALOG_HOVER_ENTER, (e) => {
            const layerId = this._layerIdOf(e);
            const row = e.target;
            if (!this._layerPreview || !layerId || !row || e.pointerType === "touch" || this._inlineTarget) {
                return; // pas de survol tactile
            }
            this._placeNextTo(row);
            this._layerPreview.open(layerId, { trigger : "pointer", target : this.element });
        });

        this._listen(CATALOG_HOVER_LEAVE, (e) => {
            if (this._layerPreview && e.pointerType !== "touch" && !this._inlineTarget) {
                this._layerPreview.close({ trigger : "pointer" }); // différé, annulé si on entre dans la bulle
            }
        });

        // (optionnel) icône d'œil : focus ou activation clavier
        this._listen("catalog:preview:activate", (e) => {
            const layerId = this._layerIdOf(e);
            if (this._layerPreview && layerId && e.target) {
                this._inlineTarget = null;
                this._placeNextTo(e.target);
                this._layerPreview.open(layerId, { trigger : "focus", target : this.element });
            }
        });

        // (optionnel) mode intégré tactile : `target` = zone dédiée dans le détail de la ligne
        this._listen("catalog:row:expand", (e) => {
            const layerId = this._layerIdOf(e);
            if (this._layerPreview && layerId && e.target) {
                if (this._isPreviewDisabled(layerId)) {
                    this._inlineTarget = null;
                    this._layerPreview.close();
                    return;
                }
                this._inlineTarget = e.target;
                this._layerPreview.open(layerId, { trigger : "inline", target : e.target });
            }
        });

        // (optionnel) fermetures pilotées par le Catalogue
        ["catalog:row:collapse", "catalog:scroll", "catalog:tab:change", "catalog:filter:change", "catalog:hidden"]
            .forEach((type) => {
                this._listen(type, () => {
                    this._inlineTarget = null;
                    if (this._layerPreview) {
                        this._layerPreview.close();
                    }
                });
            });
    }

    /** @private */
    _detach () {
        this._unsubscribers.forEach((off) => off());
        this._unsubscribers = [];
        if (this._layerPreview) {
            this._layerPreview.dispose();
        }
        this._layerPreview = null;
        this._inlineTarget = null;
        this._bridged = false;
        this._collapseBridged = false;
    }

    /** @private */
    _onLoaded () {
        // un second catalog:loaded (rechargement) ferme simplement l'aperçu en cours
        if (this._layerPreview) {
            this._inlineTarget = null;
            this._layerPreview.close();
            return;
        }
        // Instance unique : légère, aucune carte ni requête avant la première ouverture.
        this._layerPreview = new LayerPreview({
            target : this.element,
            createLayer : (entry) => this._createLayer(entry),
            createBasemap : () => this._createBasemap(),
            resolveLayer : (id) => this._resolveLayer(id),
            getCurrentView : () => this._getCurrentView(),
            onEvent : this.options.onEvent,
            intentDelay : this.options.intentDelay,
            closeDelay : this.options.closeDelay,
            loadTimeout : this.options.loadTimeout,
            cacheSize : this.options.cacheSize
        });
        if (this.options.hoverBridge && !this._bridged) {
            this._bridged = true;
            this._bridgeHover();
        }
        if (this.options.collapseBridge && !this._collapseBridged) {
            this._collapseBridged = true;
            this._bridgeCollapse();
        }
    }

    /**
     * Entrée du catalogue à partir de "name:service" (valeur de data-layer).
     * @param {String} id - identifiant de couche
     * @returns {Object|undefined} entrée du catalogue
     * @private
     */
    _resolveLayer (id) {
        if (!id) {
            return undefined;
        }
        const i = id.lastIndexOf(":");
        return i > 0 ? this._catalog.getLayer(id.slice(0, i), id.slice(i + 1)) : undefined;
    }

    /**
     * @param {String} id - identifiant de couche
     * @returns {Boolean} si l'aperçu est désactivé
     * @private
     */
    _isPreviewDisabled (id) {
        return this._resolveLayer(id)?.preview?.disabled === true;
    }

    /**
     * Même logique que Catalog.addLayer : la configuration n'est passée que si Gp.Config n'est pas chargée.
     * @param {Object} entry - entrée du catalogue
     * @returns {Object|null} configuration
     * @private
     */
    _configurationFor (entry) {
        return Config.isConfigLoaded() ? null : LayerConfig.getLayerConfig(entry);
    }

    /**
     * Fabrique : NOUVELLE couche, jamais ajoutée à la carte principale (PRV-FUN-060/061).
     * @param {Object} entry - entrée du catalogue
     * @returns {Object} couche OpenLayers
     * @private
     */
    _createLayer (entry) {
        const o = { layer : entry.name, configuration : this._configurationFor(entry) };
        switch (entry.service) {
            case "WMTS":
                return new GeoportalWMTS(o);
            case "WMS":
                return new GeoportalWMS(o);
            case "TMS":
                return new GeoportalMapBox(o, { declutter : false });
            case "WFS":
                return new GeoportalWFS(o);
            default:
                throw new Error(`service non supporté : ${entry.service}`);
        }
    }

    /**
     * @returns {Object} couche de fond neutre (niveaux de gris via CSS)
     * @private
     */
    _createBasemap () {
        const entry = this._resolveLayer(`${this.options.basemap}:WMTS`);
        return new GeoportalWMTS({
            layer : this.options.basemap,
            configuration : entry ? this._configurationFor(entry) : null,
            olParams : { className : "gpf-layer-preview__basemap" }
        });
    }

    /**
     * Vue courante de la carte principale, convertie en lon/lat + dénominateur d'échelle.
     * @returns {Object|null} {center:[lon,lat], scaleDenominator}
     * @private
     */
    _getCurrentView () {
        const map = this.getMap() || this._catalog.getMap();
        const view = map && map.getView();
        if (!view) {
            return null;
        }
        const projection = view.getProjection();
        const res = view.getResolution();
        const center = view.getCenter();
        if (!res || !center) {
            return null;
        }
        return {
            center : toLonLat(center, projection),
            scaleDenominator : LayerUtils.getScaleDenominatorFromGroundResolution(
                getPointResolution(projection, res, center, "m")
            )
        };
    }

    /**
     * Place la bulle à côté de la ligne fournie par le Catalogue. Pas d'espace mort entre ligne
     * et bulle (le décalage visuel se fait par padding interne), sinon la sortie de ligne ferme
     * avant l'entrée dans la bulle.
     * @param {HTMLElement} row - ligne du catalogue
     * @private
     */
    _placeNextTo (row) {
        const panel = row.closest?.(".gpf-panel") || row;
        const panelRect = panel.getBoundingClientRect();
        const rowRect = row.getBoundingClientRect();
        this.element.style.width = "";
        const width = this.element.offsetWidth || 300;
        const availableRight = Math.max(0, window.innerWidth - panelRect.right);
        const availableLeft = Math.max(0, panelRect.left);
        const placeRight = availableRight >= width || (
            availableLeft < width && availableRight >= availableLeft
        );
        const available = placeRight ? availableRight : availableLeft;
        const previewWidth = available ? Math.min(width, available) : width;
        const left = placeRight ? panelRect.right : panelRect.left - previewWidth;
        if (previewWidth < width) {
            this.element.style.width = `${previewWidth}px`;
        }
        this.element.style.left = `${Math.max(0, Math.min(left, window.innerWidth - previewWidth))}px`;
        this.element.style.top = `${Math.max(0, Math.min(rowRect.top, window.innerHeight - 320))}px`;
    }

    /**
     * Pont DOM → événements du Catalogue pour l'aperçu intégré dans le détail d'une ligne.
     * @private
     */
    _bridgeCollapse () {
        const container = this._catalog.getContainer ? this._catalog.getContainer() : this._catalog.element;
        if (!container) {
            return;
        }
        let activeDetail = null;
        const targets = new Set();
        const onClick = (event) => {
            const button = event.target && event.target.closest
                ? event.target.closest("button[role^='button-collapse-more-']") : null;
            if (!button) {
                return;
            }
            const row = button.closest("[data-layeritem]");
            const input = row && row.querySelector("input[data-layer]");
            const detail = row && row.querySelector(".catalog-layer-info");
            if (!input || !detail) {
                return;
            }
            if (button.getAttribute("aria-pressed") === "true") {
                if (this._isPreviewDisabled(input.dataset.layer)) {
                    if (activeDetail) {
                        this._catalog.dispatchEvent({ type : "catalog:row:collapse" });
                        activeDetail = null;
                    }
                    return;
                }
                let target = detail.querySelector(".gpf-layer-preview-inline");
                if (!target) {
                    target = document.createElement("div");
                    target.className = "gpf-layer-preview-inline";
                    detail.appendChild(target);
                    targets.add(target);
                }
                if (activeDetail) {
                    this._catalog.dispatchEvent({ type : "catalog:row:collapse" });
                }
                activeDetail = detail;
                this._catalog.dispatchEvent({
                    type : "catalog:row:expand",
                    layerId : input.dataset.layer,
                    target : target
                });
            } else if (activeDetail === detail) {
                this._catalog.dispatchEvent({ type : "catalog:row:collapse" });
                activeDetail = null;
            }
        };
        // En propagation : le Catalogue a déjà mis à jour aria-pressed et la visibilité du détail.
        container.addEventListener("click", onClick);
        this._unsubscribers.push(() => {
            container.removeEventListener("click", onClick);
            targets.forEach((target) => target.remove());
        });
    }

    /**
     * Pont DOM → événements du Catalogue, si le Catalogue n'émet pas `catalog:hover:*`.
     * @private
     */
    _bridgeHover () {
        const container = this._catalog.getContainer ? this._catalog.getContainer() : this._catalog.element;
        if (!container) {
            return;
        }
        const emitFrom = (type) => (e) => {
            const row = e.target;
            // pointerenter/leave sont dispatchés sur chaque descendant : on ne garde que la ligne elle-même
            if (!row || !row.matches || !row.matches("[data-layeritem]")) {
                return;
            }
            const input = row.querySelector("input[data-layer]");
            if (!input) {
                return;
            }
            this._catalog.dispatchEvent({
                type : type,
                layerId : input.dataset.layer,
                target : row,
                pointerType : e.pointerType
            });
        };
        const onEnter = emitFrom(CATALOG_HOVER_ENTER);
        const onLeave = emitFrom(CATALOG_HOVER_LEAVE);
        // pointerenter/leave ne remontent pas : on les capture sur le conteneur stable (délégation)
        container.addEventListener("pointerenter", onEnter, true);
        container.addEventListener("pointerleave", onLeave, true);
        this._unsubscribers.push(() => {
            container.removeEventListener("pointerenter", onEnter, true);
            container.removeEventListener("pointerleave", onLeave, true);
        });
    }

}

export default CatalogPreview;

// Expose Export as ol.control.CatalogPreview (for a build bundle)
if (window.ol && window.ol.control) {
    window.ol.control.CatalogPreview = CatalogPreview;
}
