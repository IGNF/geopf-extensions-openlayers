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
    extentScore,
    collectAllowedLayersId,
    collectSelectedOutsideExtentLayersId,
    sameSet,
    sameScores
} from "./coverage";

var logger = Logger.getLogger("catalogExtentFilter");

const CATALOG_LOADED = "catalog:loaded";
const READY_EVENT = "catalog:extentfilter:ready";
const SUPPORTED_MODES = ["none", "on-demand"];
const DEFAULT_LABEL = "Limiter aux couches de la zone affichée";

/** Classes de la recherche du catalogue (lecture seule pour le contrôle). */
const SEARCH_HIDDEN_CLASSES = ["gpf-hidden", "GPelementHidden"];

/** Messages des états où le filtre demandé ne s'applique pas : [texte, type DSFR]. */
const STATUS_MESSAGES = {
    waiting : ["Filtre par zone en attente du chargement du catalogue.", "info"],
    mismatch : ["Filtre par zone suspendu : le catalogue n'est pas associé à cette carte.", "warning"],
    suspended : ["Filtre par zone en attente : la vue de la carte n'est pas disponible.", "warning"],
    error : ["Filtre par zone indisponible suite à une erreur : les couches ne sont pas filtrées.", "error"]
};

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
 * @returns {Boolean} nœud qui est ou contient une ligne de couche
 */
const containsRow = (node) => isRow(node)
    || (!!node && node.nodeType === 1 && !!node.querySelector("[data-layeritem]"));

/**
 * @param {*} node - nœud
 * @returns {Boolean} section de sous-catégorie du catalogue
 */
const isSection = (node) => !!node && node.nodeType === 1 && node.tagName === "SECTION"
    && typeof node.hasAttribute === "function" && node.hasAttribute("data-category");

/**
 * @param {Object} layer - configuration d'une couche (catalogue ou carte)
 * @returns {String} clé "name:service", valeur de l'attribut `data-layer` des lignes
 */
const keyOf = (layer) => `${layer.name}:${layer.service}`;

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
 * @property {Boolean} [sortByExtent=true] - filtre actif et sans recherche saisie : les couches de chaque
 *   liste sont ordonnées de la plus adaptée à la zone affichée à la moins adaptée (emprise et zoom)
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
 * - Sans recherche saisie, les couches proposées sont ordonnées selon leur adéquation à la vue
 *   (voir `extentScore`) : une couche locale passe devant une couche nationale quand la vue
 *   est zoomée sur sa zone. Les couches sans emprise connue ou hors emprise viennent en dernier.
 *   L'ordre initial est rétabli quand le filtre ne s'applique plus (option `sortByExtent`).
 * - L'emprise est actualisée à la fin d'un déplacement ou d'un zoom (`moveend`),
 *   au redimensionnement (`change:size`) et au remplacement de la vue (`change:view`).
 *
 * Le Catalogue ne connaît pas ce contrôle : l'adaptation de son rendu dépend de ses
 * structures internes (`layersList`, attributs des lignes,
 * `dataOnDemand`), vérifiées à l'exécution. Les modes d'optimisation `none` et `on-demand`
 * sont pris en charge ; `clusterize` est signalé comme incompatible, sans aucun filtrage.
 *
 * Fonctionnement : toute actualisation passe par `_refreshAllowedLayersId()`, qui
 * détermine l'état du contrôle (`_status`), applique ou retire le filtre, puis met
 * l'interface en accord avec cet état (`_setStatus()`).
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
            || typeof catalog.getMap !== "function" || typeof catalog.getContentContainer !== "function") {
            throw new TypeError(
                "CatalogExtentFilter: l'option \"catalog\" doit être une instance de ol.control.Catalog, "
                + "à créer avant CatalogExtentFilter"
            );
        }

        super(options);

        const uid = options.id || SelectorID.generate();
        const label = typeof options.label === "string" && options.label.trim() ? options.label : DEFAULT_LABEL;
        const dom = this._createExtentFilterElement(uid, label);

        // ajout du container
        (this.element) ? this.element.appendChild(dom.container) : this.element = dom.container;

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
        /** @private Bouton Toggle du filtre */
        this._input = dom.input;
        /** @private */
        this._message = dom.message;

        // ---------------------------------------------------------------- état

        /**
         * activation demandée par l'utilisateur ou l'API (valeur de `getActive()`)
         * @private
         */
        this._requestedActive = options.active === true;
        /**
         * état courant, d'où découle toute l'interface (toggle, message, écouteurs de carte) :
         * - "detached" : contrôle hors carte ;
         * - "incompatible" : mode du catalogue non pris en charge (toggle désactivé) ;
         * - "mismatch" : catalogue sur une autre carte ;
         * - "waiting" : données du catalogue pas encore chargées ;
         * - "inactive" : prêt, filtre non demandé ;
         * - "suspended" : filtre demandé, vue de la carte inexploitable ;
         * - "applied" : filtre appliqué à la vue courante ;
         * - "error" : erreur inattendue, aucune couche n'est filtrée.
         * @private
         */
        this._status = "detached";
        /** @private contrôle présent sur une carte */
        this._attached = false;
        /** @private données préparées et rendu observé (une fois par ajout à la carte) */
        this._initialized = false;
        /** @private une désactivation a eu lieu : elle est annoncée */
        this._announceDeactivation = false;

        // ---------------------------------------------------------------- écouteurs

        /** @private */
        this._mapListenerKeys = [];
        /** @private */
        this._layersListenerKeys = [];
        /** @private */
        this._observer = null;
        /** @private */
        this._layersChangeTimer = null;
        // chargement du catalogue : couches et couvertures à préparer de nouveau
        this._onCatalogLoaded = () => {
            this._catalogLayersSource = null;
            this._refreshAllowedLayersId();
        };
        // changement du toggle par l'utilisateur
        this._onToggleChange = () => this._setRequestedActive(this._input.checked, "user");
        this._input.addEventListener("change", this._onToggleChange);

        // ---------------------------------------------------------------- données préparées

        /**
         * entrées { id, layer } construites à partir de catalog.layersList
         * @private
         */
        this._catalogLayers = [];
        /** @private objet `layersList` d'où proviennent les données préparées */
        this._catalogLayersSource = null;
        /** @private entrées { id, layer } par clé "name:service" des lignes */
        this._layersByKey = new Map();
        /** @private couvertures normalisées par identifiant */
        this._coveragesByLayerId = new Map();
        /** @private avertissements déjà signalés */
        this._warnings = new Set();

        // ---------------------------------------------------------------- résultat

        /**
         * dernier ensemble autorisé appliqué avec succès, ou null
         * @private
         */
        this._allowedLayersId = null;
        /** @private couches masquées par l'emprise, affichées */
        this._hiddenLayersId = new Set();
        /** @private couches sélectionnées hors emprise (grisées), affichées */
        this._selectedOutsideExtentLayersId = new Set();
        /** @private le rendu doit être refait même si le résultat est inchangé */
        this._needsRender = true;
        /**
         * scores d'adéquation à la vue par clé "name:service", ou null si le filtre ne s'applique pas
         * @private
         */
        this._scores = null;
        /**
         * scores selon lesquels les lignes sont actuellement ordonnées,
         * ou null si l'ordre est celui du catalogue (initial ou recherche)
         * @private
         */
        this._orderedScores = null;

        this._setStatus("detached");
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
            this._attach();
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
     * Ajout à la carte. Le Catalogue doit déjà être sur cette carte, et y rester
     * jusqu'au retrait de ce contrôle : ses ajouts et retraits ne sont pas suivis.
     * @private
     */
    _attach () {
        this._attached = true;
        this._insertElement();
        this._catalog.on(CATALOG_LOADED, this._onCatalogLoaded);

        // branchement tardif : le catalogue est peut-être déjà chargé
        this._refreshAllowedLayersId();
    }

    /** @private */
    _detach () {
        if (!this._attached) {
            return;
        }
        clearTimeout(this._layersChangeTimer);
        this._layersChangeTimer = null;
        if (this._observer) {
            this._observer.disconnect();
            this._observer = null;
        }
        this._catalog.un(CATALOG_LOADED, this._onCatalogLoaded);

        if (this._initialized) {
            // retrait du masquage et du grisé, sans effacer la recherche
            this._hiddenLayersId = new Set();
            this._selectedOutsideExtentLayersId = new Set();
            this._scores = null;
            try {
                this._render({ restore : true });
                this._applyOrder();
            } catch (e) {
                logger.error("CatalogExtentFilter: échec de la restauration du rendu du catalogue", e);
            }
        }
        this._attached = false;
        this._initialized = false;
        this._allowedLayersId = null;
        this._orderedScores = null;
        this._setStatus("detached");
    }

    /**
     * Insère l'interface dans le catalogue : après la recherche globale si elle existe,
     * sinon avant la zone d'attente et les onglets.
     * @private
     */
    _insertElement () {
        const container = this._catalog.getContentContainer();
        if (!isElement(container)) {
            return;
        }
        const reference = Array.from(container.children || []).find((child) => {
            return child !== this.element && (child === this._catalog.waitingContainer
                || child.classList.contains("catalog-container-tabs"));
        });
        container.insertBefore(this.element, reference || null);
    }

    // ################################################################### //
    // ######################## état ##################################### //
    // ################################################################### //

    /**
     * @param {Boolean} active - activation demandée
     * @param {String} trigger - "user" | "api"
     * @private
     */
    _setRequestedActive (active, trigger) {
        if (active === this._requestedActive) {
            this._refreshAllowedLayersId();
            return;
        }
        this._requestedActive = active;
        this._announceDeactivation = !active;
        this._refreshAllowedLayersId();
        this._notify({ type : active ? "activate" : "deactivate", trigger : trigger });
    }

    /**
     * Point d'entrée unique de l'actualisation : détermine l'état du contrôle,
     * applique ou retire le filtre, puis met l'interface en accord avec cet état.
     * La première actualisation réussie après l'ajout à la carte émet `catalog:extentfilter:ready`.
     * @private
     */
    _refreshAllowedLayersId () {
        const unavailable = this._unavailableStatus();
        if (unavailable) {
            this._clearFilter();
            this._setStatus(unavailable);
            return;
        }

        const firstTime = !this._initialized;
        let status;
        try {
            this._prepareData();
            if (firstTime) {
                this._observe();
                this._initialized = true;
                this._needsRender = true;
            }
            status = this._applyFilter();
        } catch (e) {
            this._fail(e);
            return;
        }
        this._setStatus(status);

        if (firstTime) {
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
                applied : status === "applied"
            });
        }
    }

    /**
     * @returns {String|null} état qui empêche le filtrage
     *   ("detached" | "incompatible" | "mismatch" | "waiting"), ou null si le catalogue est exploitable
     * @private
     */
    _unavailableStatus () {
        if (!this._attached) {
            return "detached";
        }
        if (this._checkCompatibility()) {
            return "incompatible";
        }
        if (this._catalog.getMap() !== this.getMap()) {
            return "mismatch";
        }
        if (!this._isCatalogLoaded()) {
            return "waiting";
        }
        return null;
    }

    /**
     * Vérifie que le mode et les structures internes du catalogue sont pris en charge.
     *
     * @returns {String|null} message d'incompatibilité, ou null
     * @private
     */
    _checkCompatibility () {
        const catalog = this._catalog;
        const options = catalog.options || {};
        const mode = options.optimisation === undefined ? "none" : options.optimisation;
        if (!SUPPORTED_MODES.includes(mode)) {
            return `Filtre par zone indisponible : l'optimisation « ${mode} » du catalogue n'est pas prise en charge.`;
        }
        const structureOk = isElement(this._catalog.getContentContainer())
            && (catalog.layersList === undefined || (catalog.layersList !== null && typeof catalog.layersList === "object"))
            && (mode !== "on-demand" || (catalog.dataOnDemand !== null && typeof catalog.dataOnDemand === "object"));
        if (!structureOk) {
            return "Filtre par zone indisponible : la structure de ce catalogue n'est pas prise en charge.";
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
     * Mémorise l'état, puis met l'interface en accord avec lui.
     *
     * @param {String} status - nouvel état (voir `_status`)
     * @private
     */
    _setStatus (status) {
        if (status !== this._status) {
            if (status === "incompatible") {
                logger.warn("CatalogExtentFilter: " + this._checkCompatibility());
            } else if (status === "mismatch") {
                logger.warn("CatalogExtentFilter: le catalogue n'est pas associé à la carte du contrôle, filtrage suspendu.");
            }
        }
        this._status = status;
        this._updateInterface();
    }

    /**
     * Seul endroit qui modifie l'interface du contrôle, à partir de l'état demandé et de `_status` :
     * - le toggle reflète l'état demandé, sauf en mode incompatible (décoché et désactivé) ;
     * - les écouteurs de carte ne sont présents que si le filtre est demandé et peut s'appliquer ;
     * - la zone de statut annonce l'état ou le résultat.
     * @private
     */
    _updateInterface () {
        const incompatible = this._status === "incompatible";
        this._input.disabled = incompatible;
        this._input.checked = this._requestedActive && !incompatible;

        if (this._attached && this._requestedActive && !incompatible) {
            this._listenMap();
        } else {
            this._unlistenMap();
        }

        const [text, type] = this._statusMessage();
        this._setMessage(text, type);
    }

    /**
     * Erreur inattendue : signalée, contribution retirée, état "error".
     *
     * @param {Error} error - erreur
     * @private
     */
    _fail (error) {
        logger.error("CatalogExtentFilter: filtrage par zone indisponible", error);
        this._clearFilter();
        this._setStatus("error");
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
     * Écoute la vue et les couches de la carte (idempotent).
     * @private
     */
    _listenMap () {
        const map = this.getMap();
        if (!map || this._mapListenerKeys.length) {
            return;
        }
        const refresh = () => this._refreshAllowedLayersId();
        this._mapListenerKeys = [
            map.on("moveend", refresh),
            map.on("change:size", refresh),
            map.on("change:view", refresh),
            map.on("change:layergroup", () => {
                this._listenLayers();
                this._refreshAfterLayersChange();
            })
        ];
        this._listenLayers();
    }

    /**
     * Écoute les ajouts et retraits de couches sur la carte (sélection du catalogue).
     * @private
     */
    _listenLayers () {
        unByKey(this._layersListenerKeys);
        this._layersListenerKeys = [];
        // FIXME pourquoi ne pas écouter directement les événements 
        // sur le catalogue plutôt que sur la liste de couches ?
        const layers = this.getMap() && this.getMap().getLayers();
        if (layers && typeof layers.on === "function") {
            this._layersListenerKeys = [
                layers.on("add", () => this._refreshAfterLayersChange()),
                layers.on("remove", () => this._refreshAfterLayersChange())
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
     * Actualise le filtre après l'ajout ou le retrait de couches sur la carte (sélection).
     *
     * L'actualisation est différée (`setTimeout` 0) : le catalogue met d'abord à jour
     * ses cases dans ses propres écouteurs, et plusieurs ajouts ou retraits rapprochés
     * ne déclenchent qu'une seule actualisation.
     * @private
     */
    _refreshAfterLayersChange () {
        if (!this._attached || this._layersChangeTimer !== null) {
            return;
        }
        this._layersChangeTimer = setTimeout(() => {
            this._layersChangeTimer = null;
            this._refreshAllowedLayersId();
        }, 0);
    }

    // ################################################################### //
    // ######################## calcul du filtre ######################### //
    // ################################################################### //

    /**
     * Prépare les couches du catalogue et leurs couvertures, une fois par jeu de données.
     * @private
     */
    _prepareData () {
        const list = this._catalog.layersList;
        // si la liste des couches n'a pas changé, on ne fait rien
        if (list === this._catalogLayersSource) {
            return;
        }
        // obtention des couches du catalogue sous forme de tableau d'objets { id, layer }
        // id : identifiant de la couche dans le catalogue ex. "name:service"
        // layer : objet représentant la couche
        this._catalogLayers = Object.entries(list)
            .filter(([, layer]) => layer && typeof layer === "object")
            .map(([id, layer]) => ({ id, layer }));
        
        // regroupement des couches par clé unique (keyOf(layer)) 
        // pour faciliter la recherche ultérieure
        this._layersByKey = new Map();
        for (const entry of this._catalogLayers) {
            const key = keyOf(entry.layer);
            if (!this._layersByKey.has(key)) {
                this._layersByKey.set(key, []);
            }
            this._layersByKey.get(key).push(entry);
        }

        // préparation des couvertures pour chaque couche
        // retourne un objet Map avec les couvertures par identifiant de couche
        this._coveragesByLayerId = prepareCoverages(this._catalogLayers, (id, code, message) => {
            const warning = `${id}|${code}`;
            if (!this._warnings.has(warning)) {
                this._warnings.add(warning);
                logger.warn(`CatalogExtentFilter: couverture inconnue pour la couche ${id} (${code}) : ${message}`);
            }
        });

        this._catalogLayersSource = list;
        this._needsRender = true;
    }

    /**
     * Calcule et affiche le résultat du filtre sur la vue courante (catalogue exploitable).
     *
     * @returns {String} état atteint : "inactive" | "suspended" | "applied"
     * @private
     */
    _applyFilter () {
        const viewExtent = this._requestedActive ? this._readViewExtent() : null;
        if (!viewExtent) {
            // filtre non demandé, ou vue inexploitable : aucun résultat obsolète n'est conservé
            this._allowedLayersId = null;
            this._scores = null;
            this._renderIfChanged(new Set(), new Set());
            this._applyOrder();
            return this._requestedActive ? "suspended" : "inactive";
        }

        const selectedLayersId = this._readSelectedLayersId();
        const allowedLayersId = collectAllowedLayersId(
            this._catalogLayers, viewExtent, this._coveragesByLayerId, selectedLayersId
        );
        const outsideLayersId = collectSelectedOutsideExtentLayersId(
            this._catalogLayers, viewExtent, this._coveragesByLayerId, selectedLayersId
        );
        const hiddenLayersId = new Set(
            this._catalogLayers.map(({ id }) => id).filter((id) => !allowedLayersId.has(id))
        );
        this._renderIfChanged(hiddenLayersId, outsideLayersId);
        this._scores = this._computeScores(viewExtent, allowedLayersId, outsideLayersId);
        this._applyOrder();
        // mémorisation seulement après application réussie
        this._allowedLayersId = allowedLayersId;
        return "applied";
    }

    /**
     * Scores d'adéquation à la vue, par clé "name:service" des lignes : une ligne prend
     * le meilleur score de ses couches. Couverture inconnue, couche masquée ou sélectionnée
     * hors emprise : 0 (en fin de liste).
     *
     * @param {Array<Number>} viewExtent - emprise de la vue (EPSG:4326)
     * @param {Set<String>} allowedLayersId - couches autorisées par le filtre
     * @param {Set<String>} outsideLayersId - couches sélectionnées hors emprise
     * @returns {Map<String, Number>} score par clé "name:service"
     * @private
     */
    _computeScores (viewExtent, allowedLayersId, outsideLayersId) {
        const scores = new Map();
        for (const [key, entries] of this._layersByKey) {
            let best = 0;
            for (const { id } of entries) {
                const coverage = this._coveragesByLayerId.get(id);
                if (allowedLayersId.has(id) && !outsideLayersId.has(id) && coverage.status === "known") {
                    best = Math.max(best, extentScore(viewExtent, coverage));
                }
            }
            scores.set(key, best);
        }
        return scores;
    }

    /**
     * Ordonne les lignes du catalogue selon `_scores`, ou rétablit l'ordre initial
     * (`_scores` null), en réutilisant le tri du catalogue. Une recherche saisie garde
     * son propre ordre. Les lignes ne sont déplacées que si les scores ont changé.
     *
     * @param {Boolean} [force=false] - trier même si les scores sont inchangés (nouvelles lignes)
     * @private
     */
    _applyOrder (force) {
        const catalog = this._catalog;
        if (typeof catalog._sortSearchElements !== "function" || typeof catalog._indexSearchElements !== "function") {
            return;
        }
        if (this._isSearchActive()) {
            // l'ordre est celui de la recherche
            this._orderedScores = null;
            return;
        }
        const scores = this.options.sortByExtent === false ? null : this._scores;
        if (!force && sameScores(scores, this._orderedScores)) {
            return;
        }
        if (!scores && !this._orderedScores) {
            // ordre initial déjà en place
            return;
        }
        catalog._sortSearchElements(catalog._indexSearchElements(), scores);
        this._orderedScores = scores;
        this._discardOwnMutations();
    }

    /**
     * @returns {Boolean} une recherche est appliquée dans le catalogue (`layer.hidden`)
     * @private
     */
    _isSearchActive () {
        return this._catalogLayers.some(({ layer }) => layer.hidden === true);
    }

    /**
     * Emprise de la vue normalisée en EPSG:4326.
     *
     * @returns {Array<Number>|null} emprise de la vue, ou null si la vue est inexploitable
     * @private
     */
    _readViewExtent () {
        const map = this.getMap();
        const view = map.getView();
        const size = map.getSize();
        if (!view || !view.isDef() || !Array.isArray(size) || !(size[0] > 0 && size[1] > 0)) {
            return null;
        }
        try {
            return normalizeViewExtent(view.calculateExtent(size), view.getProjection());
        } catch (e) {
            if (e instanceof CoverageError) {
                logger.warn("CatalogExtentFilter: vue de la carte inexploitable", e.message);
                return null;
            }
            throw e;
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
        this.getMap().getLayers().forEach((layer) => {
            if (!layer || !layer.name || !layer.service) {
                return;
            }
            for (const { id } of this._layersByKey.get(keyOf(layer)) || []) {
                selected.add(id);
            }
        });
        return selected;
    }

    /**
     * Mémorise les couches à masquer et à griser, puis redessine les lignes du catalogue
     * seulement si ces ensembles ont changé (ou si `_needsRender` l'exige).
     *
     * @param {Set<String>} hiddenLayersId - couches à masquer
     * @param {Set<String>} outsideLayersId - couches sélectionnées hors emprise à griser
     * @private
     */
    _renderIfChanged (hiddenLayersId, outsideLayersId) {
        if (!this._needsRender
            && sameSet(hiddenLayersId, this._hiddenLayersId)
            && sameSet(outsideLayersId, this._selectedOutsideExtentLayersId)) {
            return;
        }
        this._hiddenLayersId = hiddenLayersId;
        this._selectedOutsideExtentLayersId = outsideLayersId;
        this._needsRender = true;
        this._render();
        this._needsRender = false;
    }

    /**
     * Annule l'effet du filtre sur le catalogue : plus aucune ligne masquée ni grisée,
     * et plus de résultat mémorisé. Utilisé quand le filtre ne peut pas s'appliquer
     * (catalogue indisponible, erreur). Une erreur de rendu est signalée sans être propagée.
     * @private
     */
    _clearFilter () {
        this._allowedLayersId = null;
        this._scores = null;
        if (!this._initialized) {
            return;
        }
        try {
            this._renderIfChanged(new Set(), new Set());
            this._applyOrder();
        } catch (e) {
            logger.error("CatalogExtentFilter: échec du retrait du filtrage", e);
        }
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
        const roots = [this._catalog.getContentContainer()];
        if ((catalog.options || {}).optimisation === "on-demand" && catalog.dataOnDemand) {
            for (const data of Object.values(catalog.dataOnDemand)) {
                if (!data) {
                    continue;
                }
                // fragment d'une catégorie, ou objet de fragments par section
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
     * Applique aux lignes du catalogue (DOM affiché et fragments) le masquage par emprise,
     * le grisé des couches sélectionnées hors emprise et la synchronisation de la recherche,
     * puis recalcule les sections et compteurs. Les classes de la recherche et `layer.hidden`
     * ne sont jamais modifiés par le contrôle.
     *
     * Une ligne correspond à une clé "name:service" : elle est masquée si toutes ses couches
     * le sont, grisée si l'une d'elles est hors emprise.
     *
     * @param {Object} [options] - options
     * @param {Boolean} [options.restore=false] - retrait complet (détachement) : les lignes
     *   synchronisées reçoivent d'abord les classes de recherche du catalogue
     * @private
     */
    _render (options) {
        const restore = !!(options && options.restore);
        const syncedKeys = new Set();
        const syncedRows = [];

        for (const root of this._renderRoots()) {
            for (const row of root.querySelectorAll("[data-layeritem]")) {
                const input = row.querySelector("input[data-layer]");
                const key = input && input.getAttribute("data-layer");
                if (!key) {
                    continue;
                }
                const entries = this._layersByKey.get(key) || [];
                const hidden = entries.length > 0 && entries.every(({ id }) => this._hiddenLayersId.has(id));
                const outside = entries.some(({ id }) => this._selectedOutsideExtentLayersId.has(id));
                toggleClass(row, CLASSNAMES.hidden, hidden);
                this._updateExtentFilterOutsideRow(row, input, outside, this._uid);

                if (restore) {
                    if (row.classList.contains(CLASSNAMES.searchSync)) {
                        syncedKeys.add(key);
                        syncedRows.push(row);
                    }
                } else {
                    // ligne créée sans l'état de recherche déjà enregistré dans `layer.hidden`
                    const searchHidden = entries.length > 0 && entries[0].layer.hidden === true;
                    toggleClass(row, CLASSNAMES.searchSync, searchHidden && !row.classList.contains(SEARCH_HIDDEN_CLASSES[0]));
                }
            }
        }

        if (syncedRows.length) {
            this._restoreSearchSync(syncedKeys, syncedRows);
        }
        this._updateSectionCounters();
        this._discardOwnMutations();
    }

    /**
     * Retrait de la classe de synchronisation : le catalogue applique d'abord ses propres
     * classes de recherche aux lignes concernées (sans modification de `layer.hidden`).
     *
     * @param {Set<String>} keys - clés "name:service" des lignes synchronisées
     * @param {Array<HTMLElement>} rows - lignes synchronisées
     * @private
     */
    _restoreSearchSync (keys, rows) {
        const catalog = this._catalog;
        if (typeof catalog.updateVisibilityFilteredLayers === "function") {
            const elements = typeof catalog._indexSearchElements === "function" ? catalog._indexSearchElements() : undefined;
            for (const key of keys) {
                const entries = this._layersByKey.get(key);
                if (entries) {
                    const layer = entries[0].layer;
                    catalog.updateVisibilityFilteredLayers(layer.name, layer.service, layer.hidden === true, elements);
                }
            }
        }
        rows.forEach((row) => toggleClass(row, CLASSNAMES.searchSync, false));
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
        const sections = Array.from(this._catalog.getContentContainer().querySelectorAll("section[data-category][data-id]"));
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

    // ################################################################### //
    // ##################### observation du catalogue #################### //
    // ################################################################### //

    /**
     * Observe les lignes créées ou remplacées et les changements des classes de recherche.
     * @private
     */
    _observe () {
        if (this._observer || typeof MutationObserver === "undefined") {
            return;
        }
        this._observer = new MutationObserver((records) => this._onMutations(records));
        this._observer.observe(this._catalog.getContentContainer(), {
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
     * Réapplique le résultat courant après une modification du catalogue (nouvelles lignes,
     * recherche, sections), même si l'ensemble autorisé n'a pas changé.
     *
     * @param {Array<MutationRecord>} records - mutations
     * @private
     */
    _onMutations (records) {
        if (!this._initialized) {
            return;
        }
        const change = this._catalogChange(records);
        if (!change) {
            return;
        }
        try {
            this._render();
            if (change === "rows") {
                this._resortSearch();
                this._discardOwnMutations();
            }
            // nouvelles lignes ou recherche effacée : l'ordre par emprise est réappliqué
            this._applyOrder(change === "rows");
        } catch (e) {
            this._fail(e);
            return;
        }
        // le résultat annoncé dépend aussi de la recherche
        this._updateInterface();
    }

    /**
     * @param {Array<MutationRecord>} records - mutations
     * @returns {String|null} "rows" si des lignes ont été ajoutées, "search" si la recherche,
     *   les sections ou les compteurs ont changé, null si rien ne concerne le filtre
     * @private
     */
    _catalogChange (records) {
        const searchClass = SEARCH_HIDDEN_CLASSES[0];
        let change = null;
        for (const record of records) {
            const target = record.target;
            if (this.element.contains(target)) {
                continue;
            }
            if (record.type === "attributes") {
                const searchChanged = isRow(target)
                    && ` ${record.oldValue || ""} `.includes(` ${searchClass} `) !== target.classList.contains(searchClass);
                // classe de recherche d'une ligne, ou visibilité d'une section recalculée par le catalogue
                if (searchChanged || isSection(target)) {
                    change = "search";
                }
            } else if (target.classList && target.classList.contains("catalog-section-count")) {
                // compteur réécrit par le catalogue sans tenir compte du filtre
                change = "search";
            } else if (Array.from(record.addedNodes).some(containsRow)) {
                return "rows";
            }
        }
        return change;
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
        if (!this._isSearchActive()) {
            return;
        }
        const container = this._catalog.getContentContainer();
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
                    scores.set(keyOf(layer), matches.get(layer.key));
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
     * @returns {Array<String>} [texte, type] de la zone de statut pour l'état courant
     * @private
     */
    _statusMessage () {
        const status = this._status;
        if (status === "detached") {
            return [""];
        }
        if (status === "incompatible") {
            return [this._checkCompatibility(), "warning"];
        }
        if (!this._requestedActive) {
            return [this._announceDeactivation ? "Filtre par zone désactivé." : ""];
        }
        if (status === "applied") {
            return [this._resultMessage()];
        }
        return STATUS_MESSAGES[status] || [""];
    }

    /**
     * Résultat utile : nombre de couches distinctes proposées, couverture inconnue
     * et couches actives hors zone.
     *
     * @returns {String} message
     * @private
     */
    _resultMessage () {
        const searchActive = this._isSearchActive();
        let visible = 0;
        let unknown = 0;
        for (const { id, layer } of this._catalogLayers) {
            if (!this._allowedLayersId.has(id) || layer.hidden === true) {
                continue;
            }
            visible++;
            if (this._coveragesByLayerId.get(id).status === "unknown") {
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
     * Met à jour la zone de statut ; un message identique n'est pas réannoncé.
     *
     * @param {String} text - message (vide pour effacer)
     * @param {String} [type="info"] - "info" | "warning" | "error"
     * @private
     */
    _setMessage (text, type) {
        if (text === this._message.textContent) {
            return;
        }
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
