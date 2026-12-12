// import CSS
import "../../CSS/Controls/CatalogExtentFilter/GPFcatalogExtentFilter.css";

// import OpenLayers
import Control from "../Control";
import { unByKey } from "ol/Observable";

// import local
import Logger from "../../Utils/LoggerByDefault";
import SelectorID from "../../Utils/SelectorID";
import CatalogExtentFilterDOM, { CLASSNAMES, toggleClass } from "./CatalogExtentFilterDOM";
import {
    CoverageError,
    prepareCoverages,
    normalizeViewExtent,
    collectAllowedLayersId,
    collectSelectedOutsideExtentLayersId,
    sameSet
} from "./coverage";

var logger = Logger.getLogger("catalogExtentFilter");

const CATALOG_LOADED = "catalog:loaded";
const READY_EVENT = "catalog:extentfilter:ready";
const SUPPORTED_MODES = ["none", "on-demand"];
const DEFAULT_LABEL = "Limiter aux couches de la zone affichée";

/** Classes de la recherche du catalogue (lecture seule pour le contrôle). */
const SEARCH_HIDDEN_CLASSES = ["gpf-hidden", "GPelementHidden"];

/**
 * @param {*} element - valeur
 * @returns {Boolean} élément DOM exploitable
 */
const isElement = (element) => !!element
    && typeof element.querySelectorAll === "function"
    && typeof element.insertBefore === "function";

/**
 * @param {*} node - nœud
 * @returns {Boolean} ligne de couche du catalogue
 */
const isRow = (node) => !!node && node.nodeType === 1
    && typeof node.hasAttribute === "function" && node.hasAttribute("data-layeritem");

/**
 * @param {*} node - nœud
 * @returns {Boolean} section de sous-catégorie du catalogue
 */
const isSection = (node) => !!node && node.nodeType === 1 && node.tagName === "SECTION"
    && typeof node.hasAttribute === "function" && node.hasAttribute("data-category");

/**
 * @param {Number} count - nombre
 * @param {String} singular - forme au singulier
 * @param {String} pluralForm - forme au pluriel
 * @returns {String} forme accordée précédée du nombre
 */
const plural = (count, singular, pluralForm) => `${count} ${count > 1 ? pluralForm : singular}`;

/**
 * @typedef {Object} CatalogExtentFilterOptions
 * @property {ol.control.Catalog} catalog - instance du contrôle Catalogue à filtrer (à créer avant ce contrôle)
 * @property {Boolean} [active=false] - activation initiale demandée du filtre
 * @property {String} [label="Limiter aux couches de la zone affichée"] - libellé visible du toggle
 * @property {Function} [onEvent] - callback de mesure d'utilisation, appelée après chaque changement
 *   effectif de l'état demandé : `{ type : "activate"|"deactivate", trigger : "user"|"api" }`.
 *   Elle ne reçoit ni coordonnées, ni emprise, ni identifiant de couche.
 * @property {String} [id] - identifiant unique utilisé pour les identifiants DOM du contrôle
 */

/**
 * Contrôle de filtrage du Catalogue par emprise : un toggle inséré dans le catalogue
 * limite les couches proposées à celles dont la couverture déclarée
 * (`globalConstraint.bbox`) intersecte l'emprise courante de la carte.
 *
 * - Les couches à couverture inconnue restent proposées.
 * - Une couche sélectionnée (présente sur la carte) reste proposée même hors emprise :
 *   sa ligne est grisée avec la mention « Hors de la zone affichée — couche active »,
 *   et sa case reste utilisable.
 * - Le filtre se compose par intersection avec la recherche et les catégories du catalogue,
 *   sans modifier `layer.hidden`, le classement de la recherche, ni les couches de la carte.
 * - L'emprise est actualisée à la fin d'un déplacement ou d'un zoom (`moveend`),
 *   au redimensionnement (`change:size`) et au remplacement de la vue (`change:view`).
 *
 * Le Catalogue ne connaît pas ce contrôle : l'adaptation de son rendu dépend de ses
 * structures internes (`layersList`, `contentCatalogContainer`, attributs des lignes,
 * `dataOnDemand`), vérifiées à l'exécution. Les modes d'optimisation `none` et `on-demand`
 * sont pris en charge ; `clusterize` est signalé comme incompatible, sans aucun filtrage.
 *
 * Cycle de vie : le contrôle s'initialise à son ajout à la carte, dès que le Catalogue est
 * sur la même carte et que ses données sont chargées (`catalog:loaded` ou branchement tardif).
 * Retirer ce contrôle avant de détruire le Catalogue : la destruction du Catalogue sans
 * retrait préalable du contrôle n'est pas prise en charge.
 *
 * Événement émis par le contrôle :
 *  - `catalog:extentfilter:ready` : une fois par initialisation réussie après ajout à la carte.
 *    Il indique que l'extension est initialisée, pas que toutes les catégories du catalogue
 *    sont construites. Si l'activation est demandée et la vue exploitable, le premier
 *    résultat est appliqué avant cet événement.
 *
 * Thème : DSFR (le thème Classic n'est pas encore pris en charge).
 *
 * @example
 * var catalog = new ol.control.Catalog({ collapsed : false }); // 1. d'abord le Catalogue
 * map.addControl(catalog);
 * var extentFilter = new ol.control.CatalogExtentFilter({ catalog : catalog }); // 2. puis le filtre
 * extentFilter.on("catalog:extentfilter:ready", function () { console.log("prêt"); });
 * map.addControl(extentFilter);
 * extentFilter.setActive(true);
 * // retrait : d'abord le filtre, puis le Catalogue
 * map.removeControl(extentFilter);
 * map.removeControl(catalog);
 *
 * @alias ol.control.CatalogExtentFilter
 */
class CatalogExtentFilter extends Control {

    /**
     * @param {CatalogExtentFilterOptions} options - options
     */
    constructor (options) {
        options = options || {};
        // Le Catalogue doit exister : on attend l'instance du contrôle, pas une classe, un id ou un sélecteur.
        const catalog = options.catalog;
        if (!catalog || typeof catalog.on !== "function" || typeof catalog.un !== "function"
            || typeof catalog.getMap !== "function") {
            throw new TypeError(
                "CatalogExtentFilter: l'option \"catalog\" doit être une instance de ol.control.Catalog, "
                + "à créer avant CatalogExtentFilter"
            );
        }

        const uid = options.id || SelectorID.generate();
        const label = typeof options.label === "string" && options.label.trim() ? options.label : DEFAULT_LABEL;
        const dom = CatalogExtentFilterDOM._createExtentFilterElement(uid, label);

        super({ element : dom.container });

        /**
         * Nom de la classe (heritage)
         * @private
         */
        this.CLASSNAME = "CatalogExtentFilter";

        this.options = Object.assign({}, options, { label : label });

        /** @private */
        this._catalog = catalog;
        /** @private */
        this._uid = uid;
        /** @private */
        this._input = dom.input;
        /** @private */
        this._message = dom.message;

        /**
         * état d'activation demandé (indépendant de la disponibilité du calcul)
         * @private
         */
        this._requestedActive = options.active === true;

        // cycle de vie
        /** @private */
        this._attached = false;
        /** @private */
        this._initialized = false;
        /**
         * disponibilité : "detached" | "waiting" | "mismatch" | "incompatible" | "ready"
         * @private
         */
        this._availability = "detached";
        /**
         * état du filtre une fois disponible : "inactive" | "applied" | "suspended" | "error"
         * @private
         */
        this._filterStatus = "inactive";
        /** @private */
        this._incompatibility = null;
        /** @private */
        this._unsubscribers = [];
        /** @private */
        this._controlsListenerKeys = [];
        /** @private */
        this._mapListenerKeys = [];
        /** @private */
        this._layersListenerKeys = [];
        /** @private */
        this._observer = null;
        /** @private */
        this._selectionTimer = null;

        // données préparées
        /**
         * entrées { id, layer } construites à partir de catalog.layersList
         * @private
         */
        this._catalogLayers = [];
        /** @private */
        this._catalogLayersSource = null;
        /**
         * couvertures normalisées par identifiant, ou null si le cache est invalidé
         * @private
         */
        this._coveragesByLayerId = null;
        /** @private */
        this._idsByKey = new Map();
        /** @private */
        this._keyById = new Map();
        /** @private */
        this._layerByKey = new Map();

        // résultats
        /**
         * dernier ensemble autorisé appliqué avec succès, ou null
         * @private
         */
        this._allowedLayersId = null;
        /**
         * couches sélectionnées hors emprise (grisées) actuellement appliquées
         * @private
         */
        this._selectedOutsideExtentLayersId = new Set();
        /**
         * couches masquées par l'emprise actuellement appliquées
         * @private
         */
        this._hiddenLayersId = new Set();

        // annonces et avertissements
        /** @private */
        this._announced = "";
        /** @private */
        this._announceDeactivation = false;
        /** @private */
        this._warnings = new Set();

        // écouteur du toggle : changement par l'utilisateur
        this._onToggleChange = () => this._setRequestedActive(this._input.checked, "user");
        this._input.addEventListener("change", this._onToggleChange);

        this._syncInput();
    }

    // ################################################################### //
    // ##################### public methods ############################## //
    // ################################################################### //

    /**
     * État d'activation demandé du filtre. Un filtre actif peut être en attente
     * (catalogue en chargement, vue indisponible) ou indisponible (mode incompatible).
     *
     * @returns {Boolean} activation demandée
     */
    getActive () {
        return this._requestedActive;
    }

    /**
     * Demande l'activation ou la désactivation du filtre. L'état demandé est conservé
     * même si le contrôle n'est pas encore sur la carte, et appliqué dès que possible.
     * Un changement effectif appelle `onEvent` avec `trigger : "api"`.
     *
     * @param {Boolean} active - activation demandée
     */
    setActive (active) {
        this._setRequestedActive(active === true, "api");
    }

    /**
     * Surcharge de la méthode setMap d'OpenLayers : l'initialisation démarre à l'ajout
     * du contrôle à la carte, et s'arrête (libération complète) à son retrait.
     *
     * @param {ol.Map} map - carte, ou null au retrait
     */
    setMap (map) {
        // détachement de l'ancienne carte avant tout rattachement (pas de doublon d'abonnements)
        this._detach();
        super.setMap(map);
        if (map) {
            this._attach(map);
        }
    }

    /**
     * Libération du contrôle (idempotente).
     * @private
     */
    disposeInternal () {
        this._detach();
        this._input.removeEventListener("change", this._onToggleChange);
        super.disposeInternal();
    }

    // ################################################################### //
    // ######################## cycle de vie ############################# //
    // ################################################################### //

    /**
     * @param {ol.Map} map - carte
     * @private
     */
    _attach (map) {
        this._attached = true;
        this._availability = "waiting";
        this._insertElement();

        this._listenCatalog(CATALOG_LOADED, () => this._onCatalogLoaded());
        // le catalogue peut être ajouté, retiré ou déplacé sur une autre carte
        const controls = map.getControls && map.getControls();
        if (controls && typeof controls.on === "function") {
            const onControlsChange = (e) => {
                if (e.element === this._catalog) {
                    this._scheduleSelectionRefresh();
                }
            };
            this._controlsListenerKeys = [
                controls.on("add", onControlsChange),
                controls.on("remove", onControlsChange)
            ];
        }

        // écoute de la carte si le filtre est actif, puis branchement tardif ou attente du chargement
        this._syncMapListeners();
        this._refreshAllowedLayersId();
        this._syncInput();
    }

    /** @private */
    _detach () {
        if (!this._attached) {
            return;
        }
        clearTimeout(this._selectionTimer);
        this._selectionTimer = null;
        if (this._observer) {
            this._observer.disconnect();
            this._observer = null;
        }
        this._unlistenMap();
        unByKey(this._controlsListenerKeys);
        this._controlsListenerKeys = [];
        this._unsubscribers.forEach((off) => off());
        this._unsubscribers = [];

        if (this._initialized) {
            this._clearContribution();
            try {
                this._render({ restore : true });
            } catch (e) {
                logger.error("CatalogExtentFilter: échec de la restauration du rendu du catalogue", e);
            }
        }
        this._initialized = false;
        this._attached = false;
        this._availability = "detached";
        this._filterStatus = "inactive";
        this._setMessage("");
        this._syncInput();
    }

    /**
     * Insère l'interface dans le catalogue : après la recherche globale si elle existe,
     * sinon avant la zone d'attente et les onglets.
     * @private
     */
    _insertElement () {
        const container = this._catalog.contentCatalogContainer;
        if (!isElement(container)) {
            return;
        }
        const reference = Array.from(container.children || []).find((child) => {
            return child !== this.element && (child === this._catalog.waitingContainer
                || child.classList.contains("catalog-container-tabs"));
        });
        container.insertBefore(this.element, reference || null);
    }

    /**
     * @param {String} type - type d'événement du Catalogue
     * @param {Function} fn - écouteur
     * @private
     */
    _listenCatalog (type, fn) {
        this._catalog.on(type, fn);
        this._unsubscribers.push(() => this._catalog.un(type, fn));
    }

    /** @private */
    _onCatalogLoaded () {
        // nouvelles données : les couvertures et le dernier résultat sont invalidés
        this._catalogLayersSource = null;
        this._coveragesByLayerId = null;
        this._allowedLayersId = null;
        this._refreshAllowedLayersId();
    }

    /**
     * Vérifie que le mode et les structures internes du catalogue sont pris en charge.
     *
     * @returns {Object|null} incompatibilité { code, message } ou null
     * @private
     */
    _checkCompatibility () {
        const catalog = this._catalog;
        const options = catalog.options || {};
        const mode = options.optimisation === undefined ? "none" : options.optimisation;
        if (mode === "clusterize") {
            return {
                code : "clusterize",
                message : "Filtre par zone indisponible : l'optimisation « clusterize » du catalogue n'est pas prise en charge."
            };
        }
        if (!SUPPORTED_MODES.includes(mode)) {
            return {
                code : "mode",
                message : `Filtre par zone indisponible : l'optimisation « ${mode} » du catalogue n'est pas prise en charge.`
            };
        }
        const structureOk = isElement(catalog.contentCatalogContainer)
            && (catalog.layersList === undefined || (catalog.layersList !== null && typeof catalog.layersList === "object"))
            && (mode !== "on-demand" || (catalog.dataOnDemand !== null && typeof catalog.dataOnDemand === "object"));
        if (!structureOk) {
            return {
                code : "structure",
                message : "Filtre par zone indisponible : la structure de ce catalogue n'est pas prise en charge."
            };
        }
        return null;
    }

    /**
     * Distingue un catalogue chargé (même vide) d'un catalogue en attente :
     * à `catalog:loaded`, `configData.layers` est la liste des couches du catalogue.
     *
     * @returns {Boolean} données du catalogue chargées
     * @private
     */
    _isCatalogLoaded () {
        const { configData, layersList } = this._catalog;
        return !!configData && typeof configData === "object"
            && !!layersList && typeof layersList === "object"
            && configData.layers === layersList;
    }

    /**
     * Établit la disponibilité du filtre et initialise l'extension si nécessaire.
     *
     * @returns {Boolean} l'extension est initialisée et disponible (sans initialisation en cours)
     * @private
     */
    _evaluate () {
        if (!this._attached) {
            return false;
        }
        const incompatibility = this._checkCompatibility();
        if (incompatibility) {
            this._setIncompatible(incompatibility);
            return false;
        }
        if (this._availability === "incompatible") {
            this._incompatibility = null;
            this._availability = "waiting";
            this._syncInput();
            this._syncMapListeners();
        }
        if (this._catalog.getMap() !== this.getMap()) {
            this._suspend("mismatch");
            return false;
        }
        if (!this._isCatalogLoaded()) {
            this._suspend("waiting");
            return false;
        }
        this._availability = "ready";
        if (!this._initialized) {
            this._initialize();
            return false;
        }
        return true;
    }

    /**
     * Initialisation : couvertures préparées, observation du rendu, premier résultat,
     * puis événement de disponibilité.
     * @private
     */
    _initialize () {
        try {
            this._prepareCatalogLayers();
            this._ensureCoverages();
        } catch (e) {
            this._fail(e);
            return;
        }
        this._observe();
        this._initialized = true;
        this._applyFilter();
        if (this._filterStatus === "error") {
            return;
        }
        /**
         * event triggered when the extension is initialized
         *
         * @event catalog:extentfilter:ready
         * @defaultValue "catalog:extentfilter:ready"
         * @group Events
         * @property {Object} type - event
         * @property {Boolean} active - activation demandée
         * @property {Boolean} applied - un résultat de filtrage est appliqué
         * @property {Object} target - instance CatalogExtentFilter
         * @example
         * extentFilter.on("catalog:extentfilter:ready", function (e) {
         *   console.log(e.active, e.applied);
         * })
         */
        this.dispatchEvent({
            type : READY_EVENT,
            active : this._requestedActive,
            applied : this._filterStatus === "applied"
        });
    }

    /**
     * @param {Object} incompatibility - { code, message }
     * @private
     */
    _setIncompatible (incompatibility) {
        if (this._availability !== "incompatible") {
            logger.warn("CatalogExtentFilter: " + incompatibility.message);
        }
        this._availability = "incompatible";
        this._incompatibility = incompatibility;
        this._syncMapListeners();
        this._syncInput();
        this._announceState();
    }

    /**
     * Suspend la contribution du filtre (sans perdre l'état demandé).
     *
     * @param {String} reason - "waiting" | "mismatch"
     * @private
     */
    _suspend (reason) {
        if (reason === "mismatch" && this._availability !== "mismatch") {
            logger.warn("CatalogExtentFilter: le catalogue n'est pas associé à la carte du contrôle, filtrage suspendu.");
        }
        this._availability = reason;
        this._withdrawContribution();
        this._announceState();
    }

    /**
     * Signale une erreur inattendue, retire la contribution et l'annonce.
     *
     * @param {Error} error - erreur
     * @private
     */
    _fail (error) {
        logger.error("CatalogExtentFilter: filtrage par zone indisponible", error);
        this._filterStatus = "error";
        try {
            this._withdrawContribution();
        } catch (e) {
            logger.error("CatalogExtentFilter: échec du retrait du filtrage", e);
        }
        this._announceState();
    }

    // ################################################################### //
    // ######################## état demandé ############################# //
    // ################################################################### //

    /**
     * @param {Boolean} active - activation demandée
     * @param {String} trigger - "user" | "api"
     * @private
     */
    _setRequestedActive (active, trigger) {
        if (active === this._requestedActive) {
            this._syncInput();
            return;
        }
        this._requestedActive = active;
        this._announceDeactivation = !active;
        this._syncInput();
        this._syncMapListeners();
        if (this._attached) {
            this._refreshAllowedLayersId();
        } else {
            this._announceState();
        }
        this._notify({ type : active ? "activate" : "deactivate", trigger : trigger });
    }

    /**
     * Synchronise la case native avec l'état demandé et la compatibilité.
     * @private
     */
    _syncInput () {
        const incompatible = this._availability === "incompatible";
        this._input.disabled = incompatible;
        this._input.checked = !incompatible && this._requestedActive;
    }

    /**
     * Callback de mesure : une exception est signalée sans annuler le changement d'état.
     *
     * @param {Object} event - { type, trigger }
     * @private
     */
    _notify (event) {
        const onEvent = this.options.onEvent;
        if (typeof onEvent !== "function") {
            return;
        }
        try {
            onEvent(event);
        } catch (e) {
            logger.error("CatalogExtentFilter: erreur dans la callback onEvent", e);
        }
    }

    // ################################################################### //
    // ######################## écoute de la carte ####################### //
    // ################################################################### //

    /**
     * Les écouteurs de carte ne sont présents que pendant l'activation,
     * y compris l'attente d'une vue ou d'un catalogue exploitables.
     * @private
     */
    _syncMapListeners () {
        if (this._attached && this._requestedActive && this._availability !== "incompatible") {
            this._listenMap();
        } else {
            this._unlistenMap();
        }
    }

    /** @private */
    _listenMap () {
        const map = this.getMap();
        if (!map || this._mapListenerKeys.length) {
            return;
        }
        this._mapListenerKeys = [
            map.on("moveend", () => this._refreshAllowedLayersId()),
            map.on("change:size", () => this._refreshAllowedLayersId()),
            map.on("change:view", () => {
                this._invalidateCoverageCache();
                this._refreshAllowedLayersId();
            }),
            map.on("change:layergroup", () => {
                this._listenLayers();
                this._scheduleSelectionRefresh();
            })
        ];
        this._listenLayers();
    }

    /** @private */
    _listenLayers () {
        unByKey(this._layersListenerKeys);
        this._layersListenerKeys = [];
        const layers = this.getMap() && this.getMap().getLayers();
        if (layers && typeof layers.on === "function") {
            this._layersListenerKeys = [
                layers.on("add", () => this._scheduleSelectionRefresh()),
                layers.on("remove", () => this._scheduleSelectionRefresh())
            ];
        }
    }

    /** @private */
    _unlistenMap () {
        unByKey(this._mapListenerKeys);
        this._mapListenerKeys = [];
        unByKey(this._layersListenerKeys);
        this._layersListenerKeys = [];
    }

    /**
     * Regroupe les notifications et actualise après les écouteurs synchrones du catalogue.
     * @private
     */
    _scheduleSelectionRefresh () {
        if (!this._attached || this._selectionTimer !== null) {
            return;
        }
        this._selectionTimer = setTimeout(() => {
            this._selectionTimer = null;
            this._refreshAllowedLayersId();
        }, 0);
    }

    /**
     * Invalide les couvertures normalisées dépendant du référentiel.
     * @private
     */
    _invalidateCoverageCache () {
        this._coveragesByLayerId = null;
        this._allowedLayersId = null;
    }

    // ################################################################### //
    // ######################## calcul du filtre ######################### //
    // ################################################################### //

    /**
     * Actualise le filtre : vérifie la disponibilité, puis applique l'état demandé.
     * @private
     */
    _refreshAllowedLayersId () {
        if (this._evaluate()) {
            this._applyFilter();
        }
    }

    /**
     * Applique l'état demandé sur la vue courante (extension initialisée et disponible).
     * @private
     */
    _applyFilter () {
        if (!this._requestedActive) {
            this._filterStatus = "inactive";
            this._clearContribution();
            this._safeRender();
            this._announceState();
            return;
        }
        const map = this.getMap();
        const view = map && map.getView();
        const size = map && map.getSize();
        if (!view || !view.isDef() || !Array.isArray(size) || !(size[0] > 0 && size[1] > 0)) {
            this._suspendView();
            return;
        }
        try {
            const currentViewExtents = normalizeViewExtent(view.calculateExtent(size), view.getProjection());
            this._ensureCoverages();
            const selectedLayersId = this._readSelectedLayersId();
            const nextAllowedLayersId = collectAllowedLayersId(
                this._catalogLayers, currentViewExtents, this._coveragesByLayerId, selectedLayersId
            );
            const nextSelectedOutsideExtentLayersId = collectSelectedOutsideExtentLayersId(
                this._catalogLayers, currentViewExtents, this._coveragesByLayerId, selectedLayersId
            );
            if (this._filterStatus === "applied"
                && sameSet(this._allowedLayersId, nextAllowedLayersId)
                && sameSet(this._selectedOutsideExtentLayersId, nextSelectedOutsideExtentLayersId)) {
                // résultat inchangé : pas de rafraîchissement du rendu
                return;
            }
            const hiddenLayersId = new Set();
            for (const { id } of this._catalogLayers) {
                if (!nextAllowedLayersId.has(id)) {
                    hiddenLayersId.add(id);
                }
            }
            this._hiddenLayersId = hiddenLayersId;
            this._selectedOutsideExtentLayersId = nextSelectedOutsideExtentLayersId;
            this._render();
            // mémorisation seulement après application réussie
            this._allowedLayersId = nextAllowedLayersId;
            this._filterStatus = "applied";
            this._announceState();
        } catch (e) {
            if (e instanceof CoverageError) {
                logger.warn("CatalogExtentFilter: vue de la carte inexploitable", e.message);
                this._suspendView();
                return;
            }
            this._fail(e);
        }
    }

    /**
     * Vue ou taille indisponible : aucun résultat obsolète n'est conservé.
     * @private
     */
    _suspendView () {
        this._filterStatus = "suspended";
        this._withdrawContribution();
        this._announceState();
    }

    /**
     * Retire le masquage et le grisé appliqués, et invalide le résultat mémorisé.
     * @private
     */
    _withdrawContribution () {
        const had = this._hiddenLayersId.size > 0 || this._selectedOutsideExtentLayersId.size > 0;
        this._clearContribution();
        if (had && this._initialized) {
            this._render();
        }
    }

    /** @private */
    _clearContribution () {
        this._hiddenLayersId = new Set();
        this._selectedOutsideExtentLayersId = new Set();
        this._allowedLayersId = null;
    }

    /**
     * Construit les entrées { id, layer } et les correspondances avec les lignes du DOM
     * (attribut `data-layer` = "name:service").
     * @private
     */
    _prepareCatalogLayers () {
        const list = this._catalog.layersList || {};
        this._catalogLayers = Object.entries(list)
            .filter(([, layer]) => layer && typeof layer === "object")
            .map(([id, layer]) => ({ id, layer }));
        this._idsByKey = new Map();
        this._keyById = new Map();
        this._layerByKey = new Map();
        for (const { id, layer } of this._catalogLayers) {
            const key = `${layer.name}:${layer.service}`;
            if (!this._idsByKey.has(key)) {
                this._idsByKey.set(key, []);
                this._layerByKey.set(key, layer);
            }
            this._idsByKey.get(key).push(id);
            this._keyById.set(id, key);
        }
        this._catalogLayersSource = list;
        this._coveragesByLayerId = null;
    }

    /**
     * Prépare les couvertures une seule fois par jeu de données et référentiel.
     * @private
     */
    _ensureCoverages () {
        if (this._catalogLayersSource !== this._catalog.layersList) {
            this._prepareCatalogLayers();
        }
        if (!this._coveragesByLayerId) {
            this._coveragesByLayerId = prepareCoverages(this._catalogLayers, (id, code, message) => {
                const warning = `${id}|${code}`;
                if (!this._warnings.has(warning)) {
                    this._warnings.add(warning);
                    logger.warn(`CatalogExtentFilter: couverture inconnue pour la couche ${id} (${code}) : ${message}`);
                }
            });
        }
    }

    /**
     * Couches du catalogue présentes sur la carte, d'après `name` et `service`
     * (indépendamment des cases montées dans le DOM).
     *
     * @returns {Set<String>} identifiants des couches sélectionnées
     * @private
     */
    _readSelectedLayersId () {
        const selected = new Set();
        const layers = this.getMap().getLayers();
        layers.forEach((layer) => {
            if (!layer || !layer.name || !layer.service) {
                return;
            }
            for (const id of this._idsByKey.get(`${layer.name}:${layer.service}`) || []) {
                selected.add(id);
            }
        });
        return selected;
    }

    // ################################################################### //
    // ##################### adaptateur du rendu ######################### //
    // ################################################################### //

    /**
     * Racines à traiter : le DOM affiché et, en mode `on-demand`, les fragments conservés.
     *
     * @returns {Array<Object>} racines
     * @private
     */
    _renderRoots () {
        const catalog = this._catalog;
        const roots = [catalog.contentCatalogContainer];
        if ((catalog.options || {}).optimisation === "on-demand" && catalog.dataOnDemand) {
            for (const data of Object.values(catalog.dataOnDemand)) {
                if (!data) {
                    continue;
                }
                const fragments = typeof data.querySelectorAll === "function" ? [data] : Object.values(data);
                for (const fragment of fragments) {
                    if (fragment && typeof fragment.querySelectorAll === "function") {
                        roots.push(fragment);
                    }
                }
            }
        }
        return roots;
    }

    /**
     * Rendu protégé : une erreur d'adaptation est signalée sans casser le contrôle.
     * @private
     */
    _safeRender () {
        try {
            this._render();
        } catch (e) {
            this._fail(e);
        }
    }

    /**
     * Applique aux lignes du catalogue (DOM affiché et fragments) le masquage par emprise,
     * le grisé des couches sélectionnées hors emprise et la synchronisation de la recherche,
     * puis recalcule les sections et compteurs. Les classes de la recherche et `layer.hidden`
     * ne sont jamais modifiés par le contrôle.
     *
     * @param {Object} [options] - options
     * @param {Boolean} [options.restore=false] - retrait complet (détachement) : les lignes
     *   synchronisées reçoivent d'abord les classes de recherche du catalogue
     * @private
     */
    _render (options) {
        const restore = !!(options && options.restore);
        const hiddenKeys = this._keysOf(this._hiddenLayersId, true);
        const outsideKeys = this._keysOf(this._selectedOutsideExtentLayersId, false);
        const syncRestore = new Map();

        for (const root of this._renderRoots()) {
            for (const row of root.querySelectorAll("[data-layeritem]")) {
                const input = row.querySelector("input[data-layer]");
                const key = input && input.getAttribute("data-layer");
                if (!key) {
                    continue;
                }
                toggleClass(row, CLASSNAMES.hidden, hiddenKeys.has(key));
                this._updateExtentFilterOutsideRow(row, input, outsideKeys.has(key), this._uid);

                const layer = this._layerByKey.get(key);
                const searchHidden = !!layer && layer.hidden === true;
                const needsSync = searchHidden && !row.classList.contains(SEARCH_HIDDEN_CLASSES[0]);
                if (restore) {
                    if (row.classList.contains(CLASSNAMES.searchSync)) {
                        if (!syncRestore.has(key)) {
                            syncRestore.set(key, []);
                        }
                        syncRestore.get(key).push(row);
                    }
                } else {
                    toggleClass(row, CLASSNAMES.searchSync, needsSync);
                }
            }
        }

        if (restore && syncRestore.size) {
            this._restoreSearchSync(syncRestore);
        }
        this._updateSectionCounters();
        this._discardOwnMutations();
    }

    /**
     * Retrait de la classe de synchronisation : le catalogue applique d'abord ses propres
     * classes de recherche aux lignes concernées (sans modification de `layer.hidden`).
     *
     * @param {Map<String, Array<HTMLElement>>} rowsByKey - lignes synchronisées par clé
     * @private
     */
    _restoreSearchSync (rowsByKey) {
        const catalog = this._catalog;
        if (typeof catalog.updateVisibilityFilteredLayers === "function") {
            const elements = typeof catalog._indexSearchElements === "function" ? catalog._indexSearchElements() : undefined;
            for (const key of rowsByKey.keys()) {
                const layer = this._layerByKey.get(key);
                if (layer) {
                    catalog.updateVisibilityFilteredLayers(layer.name, layer.service, layer.hidden === true, elements);
                }
            }
        }
        for (const rows of rowsByKey.values()) {
            rows.forEach((row) => toggleClass(row, CLASSNAMES.searchSync, false));
        }
    }

    /**
     * Convertit des identifiants du catalogue en clés "name:service" des lignes.
     *
     * @param {Set<String>} ids - identifiants
     * @param {Boolean} all - la clé est retenue si tous ses identifiants le sont (sinon : l'un d'eux)
     * @returns {Set<String>} clés
     * @private
     */
    _keysOf (ids, all) {
        const keys = new Set();
        for (const id of ids) {
            const key = this._keyById.get(id);
            if (!key || keys.has(key)) {
                continue;
            }
            const sameKeyIds = this._idsByKey.get(key) || [id];
            if (!all || sameKeyIds.every((other) => ids.has(other))) {
                keys.add(key);
            }
        }
        return keys;
    }

    /**
     * @param {HTMLElement} row - ligne
     * @returns {Boolean} ligne visible selon la recherche et le filtre
     * @private
     */
    _isRowVisible (row) {
        const classList = row.classList;
        return !SEARCH_HIDDEN_CLASSES.some((className) => classList.contains(className))
            && !classList.contains(CLASSNAMES.hidden)
            && !classList.contains(CLASSNAMES.searchSync);
    }

    /**
     * Recalcule compteurs et visibilité des sections dans le périmètre de chaque section,
     * à partir de la recherche et du filtre. En mode `on-demand`, le décompte porte sur le
     * fragment conservé (comme le catalogue). Une section dépliée en plein écran
     * (`catalog-section-full`) reste affichée et les autres sections restent masquées.
     * @private
     */
    _updateSectionCounters () {
        const catalog = this._catalog;
        const onDemand = (catalog.options || {}).optimisation === "on-demand";
        const sections = Array.from(catalog.contentCatalogContainer.querySelectorAll("section[data-category][data-id]"));
        const fullByCategory = new Map();
        for (const section of sections) {
            if (section.classList.contains("catalog-section-full")) {
                fullByCategory.set(section.getAttribute("data-category"), section);
            }
        }
        for (const section of sections) {
            const categoryId = section.getAttribute("data-category");
            const collapseId = `section-accordion-${categoryId}-${section.getAttribute("data-id")}`;
            let source = null;
            if (onDemand && catalog.dataOnDemand) {
                const data = catalog.dataOnDemand[categoryId];
                const fragment = data && typeof data.querySelectorAll !== "function" ? data[collapseId] : null;
                source = fragment && typeof fragment.querySelectorAll === "function" ? fragment : null;
            }
            if (!source) {
                source = section.querySelector(".fr-collapse");
            }
            if (!source) {
                continue;
            }
            let count = 0;
            for (const row of source.querySelectorAll("[data-layeritem]")) {
                if (this._isRowVisible(row)) {
                    count++;
                }
            }
            const countElement = section.querySelector(".catalog-section-count");
            if (countElement && countElement.textContent !== String(count)) {
                countElement.textContent = String(count);
            }
            const full = fullByCategory.get(categoryId);
            if (count === 0 && section !== full) {
                SEARCH_HIDDEN_CLASSES.forEach((className) => toggleClass(section, className, true));
            } else if (count > 0 && (!full || full === section)) {
                SEARCH_HIDDEN_CLASSES.forEach((className) => toggleClass(section, className, false));
            }
        }
    }

    /**
     * Observe les lignes créées ou remplacées et les changements des classes de recherche.
     * @private
     */
    _observe () {
        if (this._observer || typeof MutationObserver === "undefined") {
            return;
        }
        this._observer = new MutationObserver((records) => this._onMutations(records));
        this._observer.observe(this._catalog.contentCatalogContainer, {
            childList : true,
            subtree : true,
            attributes : true,
            attributeFilter : ["class"],
            attributeOldValue : true
        });
    }

    /**
     * Ignore les mutations provoquées par le contrôle lui-même (pas de boucle d'observation).
     * @private
     */
    _discardOwnMutations () {
        if (this._observer) {
            this._observer.takeRecords();
        }
    }

    /**
     * Réapplique le résultat courant aux nouvelles lignes et recalcule les compteurs
     * après une insertion ou une recherche, même si l'ensemble autorisé n'a pas changé.
     *
     * @param {Array<MutationRecord>} records - mutations
     * @private
     */
    _onMutations (records) {
        if (!this._initialized) {
            return;
        }
        let relevant = false;
        let addedRows = false;
        for (const record of records) {
            if (this.element.contains(record.target)) {
                continue;
            }
            if (record.type === "attributes") {
                if (isRow(record.target)) {
                    const before = ` ${record.oldValue || ""} `.includes(` ${SEARCH_HIDDEN_CLASSES[0]} `);
                    if (before !== record.target.classList.contains(SEARCH_HIDDEN_CLASSES[0])) {
                        relevant = true;
                    }
                } else if (isSection(record.target)) {
                    // visibilité des sections recalculée par le catalogue (recherche, dépliage)
                    relevant = true;
                }
            } else if (record.type === "childList") {
                if (record.target.classList && record.target.classList.contains("catalog-section-count")) {
                    // compteur réécrit par le catalogue sans tenir compte du filtre
                    relevant = true;
                    continue;
                }
                for (const node of record.addedNodes) {
                    if (isRow(node) || (node.nodeType === 1 && node.querySelector("[data-layeritem]"))) {
                        relevant = true;
                        addedRows = true;
                        break;
                    }
                }
            }
        }
        if (!relevant) {
            return;
        }
        try {
            this._render();
            if (addedRows) {
                this._resortSearch();
                this._discardOwnMutations();
            }
            this._announceState();
        } catch (e) {
            this._fail(e);
        }
    }

    /**
     * Pour une recherche saisie dans l'interface du catalogue, réutilise son calcul de
     * pertinence et son tri sur les nouvelles lignes, après avoir vérifié que la saisie
     * correspond à l'état de recherche appliqué (`layer.hidden`).
     * @private
     */
    _resortSearch () {
        const catalog = this._catalog;
        if (typeof catalog._searchLayers !== "function" || typeof catalog._sortSearchElements !== "function"
            || typeof catalog._indexSearchElements !== "function") {
            return;
        }
        if (!this._catalogLayers.some(({ layer }) => layer.hidden === true)) {
            return;
        }
        const container = catalog.contentCatalogContainer;
        const inputs = ["catalog-input-search-specific", "catalog-input-search-global"]
            .map((id) => container.querySelector(`[id="${id}"]`))
            .filter((input) => input && typeof input.value === "string" && input.value.trim());
        for (const input of inputs) {
            const matches = catalog._searchLayers(input.value);
            const consistent = this._catalogLayers.every(({ layer }) => (layer.hidden !== true) === matches.has(layer.key));
            if (!consistent) {
                continue;
            }
            const scores = new Map();
            for (const { layer } of this._catalogLayers) {
                if (layer.hidden !== true) {
                    scores.set(`${layer.name}:${layer.service}`, matches.get(layer.key));
                }
            }
            catalog._sortSearchElements(catalog._indexSearchElements(), scores);
            return;
        }
    }

    // ################################################################### //
    // ######################## annonces ################################# //
    // ################################################################### //

    /**
     * Met à jour la zone de statut selon l'état courant (annonces dédupliquées).
     * @private
     */
    _announceState () {
        if (!this._attached) {
            this._setMessage("");
            return;
        }
        if (this._availability === "incompatible") {
            this._setMessage(this._incompatibility.message, "warning");
            return;
        }
        if (!this._requestedActive) {
            this._setMessage(this._announceDeactivation ? "Filtre par zone désactivé." : "");
            return;
        }
        if (this._availability === "waiting") {
            this._setMessage("Filtre par zone en attente du chargement du catalogue.");
            return;
        }
        if (this._availability === "mismatch") {
            this._setMessage("Filtre par zone suspendu : le catalogue n'est pas associé à cette carte.", "warning");
            return;
        }
        if (this._filterStatus === "error") {
            this._setMessage("Filtre par zone indisponible suite à une erreur : les couches ne sont pas filtrées.", "error");
            return;
        }
        if (this._filterStatus === "suspended") {
            this._setMessage("Filtre par zone en attente : la vue de la carte n'est pas disponible.", "warning");
            return;
        }
        if (this._filterStatus === "applied") {
            this._setMessage(this._resultMessage());
        }
    }

    /**
     * Résultat utile : nombre de couches distinctes proposées, couverture inconnue
     * et couches actives hors zone.
     *
     * @returns {String} message
     * @private
     */
    _resultMessage () {
        const searchActive = this._catalogLayers.some(({ layer }) => layer.hidden === true);
        let visible = 0;
        let unknown = 0;
        for (const { id, layer } of this._catalogLayers) {
            if (!this._allowedLayersId || !this._allowedLayersId.has(id) || layer.hidden === true) {
                continue;
            }
            visible++;
            const coverage = this._coveragesByLayerId && this._coveragesByLayerId.get(id);
            if (coverage && coverage.status === "unknown") {
                unknown++;
            }
        }
        if (visible === 0) {
            return searchActive
                ? "Aucune couche ne correspond à la zone affichée et à la recherche. Déplacez la carte, modifiez la recherche ou désactivez le filtre."
                : "Aucune couche ne correspond à la zone affichée. Déplacez la carte ou désactivez le filtre.";
        }
        let message = `${plural(visible, "couche proposée", "couches proposées")} pour la zone affichée`
            + (searchActive ? " et la recherche." : ".");
        if (unknown) {
            message += ` Dont ${plural(unknown, "couche sans emprise connue", "couches sans emprise connue")}.`;
        }
        const outside = this._selectedOutsideExtentLayersId.size;
        if (outside) {
            message += ` ${plural(outside, "couche active est", "couches actives sont")} hors de la zone affichée.`;
        }
        return message;
    }

    /**
     * @param {String} text - message (vide pour effacer)
     * @param {String} [type="info"] - "info" | "warning" | "error"
     * @private
     */
    _setMessage (text, type) {
        if (text === this._announced) {
            return;
        }
        this._announced = text;
        this._message.className = "fr-message gpf-catalog-extent-filter__message"
            + (text ? ` fr-message--${type || "info"}` : "");
        this._message.textContent = text;
    }

}

// on récupère les méthodes de la classe DOM
Object.assign(CatalogExtentFilter.prototype, CatalogExtentFilterDOM);

export default CatalogExtentFilter;

// Expose Export as ol.control.CatalogExtentFilter (for a build bundle)
if (window.ol && window.ol.control) {
    window.ol.control.CatalogExtentFilter = CatalogExtentFilter;
}
