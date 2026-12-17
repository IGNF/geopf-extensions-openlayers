// import CSS
import "../../CSS/Controls/Catalog/GPFcatalog.css";

// import OpenLayers
import Widget from "../Widget";
import Control from "../Control";
import olMap from "ol/Map";

// import local
import Utils from "../../Utils/Helper";
import SelectorID from "../../Utils/SelectorID";
import Logger from "../../Utils/LoggerByDefault";
import Draggable from "../../Utils/Draggable";
import Config from "../../Utils/Config";
import LayerConfig from "../../Utils/LayerConfigUtils";
import { sanitizeHtml } from "../../Utils/Sanitize";

// import local des layers
import GeoportalWFS from "../../Layers/LayerWFS";
import GeoportalWMS from "../../Layers/LayerWMS";
import GeoportalWMTS from "../../Layers/LayerWMTS";
import GeoportalMapBox from "../../Layers/LayerMapBox";

// DOM
import CatalogDOM from "./CatalogDOM";
import { sortLayersByPriority, getPriorityRank, getPriorityBoost, compareSearchResults } from "./CatalogPriority";
import PanelDOM from "../PanelDOM";

// Gestion des topics en local : themes et services et producteurs
import Topics from "./topics.json";

// import externe
import { marked as Marked } from "marked";

import Clusterize from "clusterize.js";
import MiniSearch from "minisearch";
const Test = Clusterize.default;

var logger = Logger.getLogger("widget");

/**
 * Convertit une valeur de configuration (chaîne, tableau, objet) en texte.
 * @param {*} value - Valeur à convertir.
 * @returns {String} Texte indexable.
 * @private
 */
const toSearchText = (value) => {
    if (value == null) {
        return "";
    }
    if (Array.isArray(value)) {
        return value.flat(Infinity).map(toSearchText).filter(Boolean).join(" ");
    }
    if (typeof value === "object") {
        // ex. producer_urls : [{ name, url }]
        return toSearchText(value.name ?? value.title ?? "");
    }
    return String(value);
};

/**
 * Extrait le texte d'un fragment HTML sans charger de ressources (document inerte).
 * @param {String} html - HTML à convertir.
 * @returns {String} Texte brut.
 * @private
 */
const htmlToText = (html) => {
    return new DOMParser().parseFromString(html, "text/html").body.textContent || "";
};

/**
 * Trie les lettres d'une chaîne pour obtenir une signature indépendante de leur ordre.
 * Exemple : "paris" => "aiprs", "prais" => "aiprs", etc.
 * @param {String} value - Chaîne à convertir en signature.
 * @returns {String} Lettres triées de la chaîne.
 * @private
 */
const letterSignature = (value) => [...value].sort().join("");

/**
 * Vérifie si le mot contient une séquence de lettres consécutives
 * composées exactement des mêmes lettres que la requête, quel que soit leur ordre.
 * Les requêtes de moins de quatre lettres ne sont pas considérées.
 * @param {String} query - Terme recherché.
 * @param {String} word - Mot dans lequel chercher.
 * @returns {Boolean} Vrai si une séquence de lettres consécutives correspond à la signature du terme.
 * @private
 */
const matchesAnagramSequence = (query, word) => {
    if (query.length < 4 || query.length > word.length) {
        return false;
    }
    const signature = letterSignature(query);
    for (let start = 0; start <= word.length - query.length; start++) {
        if (letterSignature(word.slice(start, start + query.length)) === signature) {
            return true;
        }
    }
    return false;
};

/**
 * @typedef {Object} CatalogOptions - Liste des options du widget Catalog
 * @property {boolean} [collapsed=true] - Définit si le widget est replié au chargement.
 * @property {boolean} [draggable=false] - Permet de déplacer le panneau du catalogue.
 * @property {boolean} [auto=true] - Active l’ajout automatique des événements sur la carte.
 * @property {string} [titlePrimary="Gérer vos couches de données"] - Titre principal du panneau.
 * @property {string} [titleSecondary=""] - Titre secondaire du panneau.
 * @property {string} [layerLabel="title"] - Propriété utilisée comme label pour les couches.
 * @property {Boolean} [layerThumbnail=false] - Affiche les miniatures des couches si disponibles.
 * @property {string} [size="md"] - Taille de la fenêtre : sm, md, lg ou xl.
 * @property {Boolean} [tabHeightAuto=false] - Gestion dynamique ou fixe de la taille des onglets en fonction du contenu.
 * @property {Object} [search] - Options de recherche.
 * @property {boolean} [search.display=true] - Affiche le champ de recherche.
 * @property {string} [search.label="Rechercher une donnée"] - Label du champ de recherche.
 * @property {Array<string>} [search.criteria=["name","title","description"]] - Critères de recherche (champs des couches, notation pointée acceptée : "serviceParams.id").
 * @property {Array<string>} [search.fuzzyFields=["name","title"]] - Champs où les fautes de frappe et permutations de lettres sont tolérées. Les champs doivent aussi figurer dans search.criteria.
 * @property {Object<string, number>} [search.boost={title:3,name:2}] - Poids de chaque champ dans le classement des résultats.
 * @property {number} [search.priorityBoost=0.5] - Poids de l'importance des couches (propriété "priority") dans le classement des résultats : la pertinence est multipliée par 1 + priorityBoost / priority. 0 désactive la pondération.
 * @property {boolean} [addToMap=true] - Ajoute automatiquement la couche à la carte lors de la sélection.
 * @property {Array<Categories>} [categories] - Liste des catégories et sous-catégories.
 * @property {Object} [configuration] - Configuration des sources de données.
 * @property {string} [configuration.type="json"] - Type de configuration ("json" ou "service").
 * @property {Array<string>} [configuration.urls] - URLs des fichiers de configuration JSON.
 * @property {Object} [configuration.data] - Données de configuration déjà chargées.
 * @property {string} [id] - Identifiant unique du widget.
 * @property {string} [position] - Position CSS du widget sur la carte.
 * @property {boolean} [gutter] - Ajoute ou retire l’espace autour du panneau.
 * @property {string} [optimisation="none"] - Type d'optimisation pour l'affichage des listes de couches : "none", "clusterize" (experimental) ou "on-demand".
 */

/**
 * @typedef {Object} Categories - Catégories principales du catalogue sous forme d'onglets
 * @property {string} title - Titre de la catégorie.
 * @property {string} id - Identifiant unique de la catégorie.
 * @property {boolean} [producer=true] - Affiche le producteur sous le titre des couches.
 * @property {boolean} [default=false] - Indique si c'est la catégorie par défaut.
 * @property {boolean} [order=false] - Ordre des couches : true, alphabétique sur le titre ; false, par importance (propriété "priority" : 1, 2, 3..., puis 0 ou absente) puis ordre du fichier de configuration.
 * @property {boolean} [featured=false] - Indique si les données mises en avant doivent être affichées en premier.
 * @property {boolean} [cluster=false] - **Experimental** Clusterisation de la liste des couches.
 * @property {Object|null} clusterOptions - Options de la librairie Clusterize.
 * @property {boolean} [search=false] - Affiche une barre de recherche spécifique à la catégorie.
 * @property {Array<SubCategories>} [items] - Liste des sous-catégories.
 * @property {Object|null} filter - Filtre appliqué à la catégorie.
 * @property {string} filter.field - Champ utilisé pour le filtre.
 * @property {string|Array<string>} filter.value - Valeur ou liste de valeurs pour le filtre.
 */

/**
 * @typedef {Object} SubCategories - Sous-catégories du catalogue sous forme de boutons radio 
 * avec ou sans sections. Une section, c'est un regroupement thématique des couches.
 * ex. : regrouper les couches par "thématique" (voir propriété "thematic" dans la conf. des couches)
 * @property {string} title - Titre de la sous-catégorie.
 * @property {string} id - Identifiant unique de la sous-catégorie.
 * @property {boolean} [producer=true] - Affiche le producteur sous le titre des couches.
 * @property {boolean} [section] - Indique si la sous-catégorie utilise des sections.
 * @property {Array<string>} sections - Liste des sections (remplie ultérieurement).
 * @property {boolean} [sectionsOpen=false] - Affiche initialement toutes les sections ouvertes si elles sont repliables.
 * @property {boolean} [sectionsCollapsible=true] - Si false, les sections sont toujours ouvertes et ne peuvent pas être repliées.
 * @property {boolean} [icon] - Indique que l'on souhaite un icone de type dsfr classe pour les sections de la sous-catégorie.
 * @property {Array<Object>} [iconJson] - Liste d'icones (json) pour les sections de la sous-catégorie.
 * @property {boolean} [default=false] - Indique si c'est la sous-catégorie par défaut.
 * @property {boolean} [order=false] - Ordre des couches : true, alphabétique sur le titre ; false, par importance (propriété "priority" : 1, 2, 3..., puis 0 ou absente) puis ordre du fichier de configuration.
 * @property {boolean} [featured=false] - Indique si les données mises en avant doivent être affichées en premier.
 * @property {boolean} [cluster=false] - **Experimental** Clusterisation de la liste des couches.
 * @property {Object|null} clusterOptions - Options de la librairie Clusterize.
 * @property {Object|null} [filter] - Filtre appliqué à la sous-catégorie.
 * @property {string} filter.field - Champ utilisé pour le filtre.
 * @property {string|Array<string>} filter.value - Valeur ou liste de valeurs pour le filtre.
 */

/**
 * @typedef {Object} Config - Configuration des sources de données
 * * {@link schema | https://raw.githubusercontent.com/IGNF/geoportal-configuration/main/doc/schema.json}
 * * {@link jsdoc | https://raw.githubusercontent.com/IGNF/geoportal-configuration/main/doc/schema.jsdoc}
 */

/**
 * @typedef {Object} ConfigLayer - Configuration d'une couche
 * * {@link schema | https://raw.githubusercontent.com/IGNF/geoportal-configuration/main/doc/schema.json}
 * * {@link jsdoc | https://raw.githubusercontent.com/IGNF/geoportal-configuration/main/doc/schema.jsdoc}
 * @description
 * Un objet de type ConfigLayer est un objet qui contient la configuration d'une couche.
 * Il est issu de la configuration globale (Config) et enrichi de propriétés supplémentaires
 * pour le bon fonctionnement du catalogue.
 * ex. : service, categories, producer_urls, thematic_urls, etc.
 * Les types de services supportés sont : WMTS, WMS, WFS, TMS.
 */

/**
 * @classdesc
 *
 * Catalog Data
 *
 * @alias ol.control.Catalog
 * @module Catalog
*/
class Catalog extends Control {
    
    /**
     * @constructor
     * @param {CatalogOptions} options - options for function call.
     *
     * @fires catalog:loaded
     * @fires catalog:layer:add
     * @fires catalog:layer:remove
     * * {@link schema | https://raw.githubusercontent.com/IGNF/geoportal-configuration/main/doc/schema.json}
     * * {@link jsdoc | https://raw.githubusercontent.com/IGNF/geoportal-configuration/main/doc/schema.jsdoc}
     * @example
     * var widget = new ol.control.Catalog({
     *           collapsed : true,
     *           draggable : false,
     *           titlePrimary : "",
     *           titleSecondary : "Gérer vos couches de données",
     *           layerLabel : "title",
     *           layerThumbnail : true,
     *           search : {
     *               display : true,
     *               label : "Rechercher une donnée",
     *               criteria : [
     *                   "name",
     *                   "title",
     *                   "description"
     *               ]
     *           },
     *           addToMap : true,
     *           categories : [
     *               {
     *                   title : "Données",
     *                   id : "data",
     *                   default : true,
     *                   search : false,
     *                   filter : null
     *                   // sous categories
     *                   // items : [
     *                   //     {
     *                   //         title : "",
     *                   //         default : true,
     *                   //         section : true, // avec section (ex. regroupement par themes)
     *                   //         icon : true, // icone pour les sections (svg ou lien http ou dsfr classe)
     *                   //         filter : {
     *                   //             field : "",
     *                   //             value : ""
     *                   //         }
     *                   //     }
     *                   // ]
     *               }
     *           ],
     *           configuration : {
     *               type : "json",
     *               urls : [ // data:{}
     *                   "https://raw.githubusercontent.com/IGNF/cartes.gouv.fr-entree-carto/main/public/data/layers.json",
     *                   "https://raw.githubusercontent.com/IGNF/cartes.gouv.fr-entree-carto/main/public/data/edito.json"
     *               ]
     *           }
     * });
     * widget.on("catalog:loaded", (e) => { console.log(e.data); });
     * widget.on("catalog:layer:add", (e) => { console.log(e); });
     * widget.on("catalog:layer:remove", (e) => { console.log(e); });
     * map.addControl(widget);
     *
     * @todo validation du schema
     */
    constructor (options) {
        options = options || {};

        // call ol.control.Control constructor
        super(options);

        if (!(this instanceof Catalog)) {
            throw new TypeError("ERROR CLASS_CONSTRUCTOR");
        }

        /**
         * Nom de la classe (heritage)
         * @private
         */
        this.CLASSNAME = "Catalog";

        // initialisation du composant
        this.initialize(options);

        // Widget main DOM container
        this.container = this.initContainer();

        // ajout du container
        (this.element) ? this.element.appendChild(this.container) : this.element = this.container;

        // INFO
        // le DOM est mis en place sans la liste des couches du catalogue
        // car l'opération peut être async si un download est demandé.
        // une patience permet d'attendre que la liste soit récupérée.
        this.showWaiting();
        this.initConfigData()
            .then((data) => {
                logger.trace(this, data);
                this.hideWaiting();
                // sauvegarde de la configuration
                this.configData = data;
                /**
                 * event triggered when data is loaded
                 */
                this.dispatchEvent({
                    type : this.LOADED_CATALOG_EVENT,
                    data : data
                });
            })
            .catch((e) => {
                this.hideWaiting();
                // TODO gestion des erreurs
                logger.error(e);
            });

        return this;
    }

    /**
     * Overwrite OpenLayers setMap method
     * This method sets the map for the Catalog control.
     * It initializes event listeners for the map and sets up the control's draggable and collapsed states.
     * It also checks for existing layers on the map and updates the control accordingly.
     * 
     * @param {olMap} map - Map instance to set for the control.
     */
    setMap (map) {
        if (map) {
            // INFO
            // on verifie les couches déjà présentes sur la cartes
            this.on("catalog:loaded", this.checkLayersOnMap);

            // mode "draggable"
            if (this.draggable) {
                Draggable.dragElement(
                    this.panelCatalogContainer,
                    this.panelCatalogHeaderContainer,
                    map.getTargetElement()
                );
            }

            // mode "collapsed"
            if (!this.collapsed) {
                this.buttonCatalogShow.setAttribute("aria-pressed", true);
            }

            // ajout des evenements sur la carte
            if (this.auto) {
                this.addEventsListeners(map);
            }
        } else {
            this.un("catalog:loaded", this.checkLayersOnMap);
            // suppression des evenements sur la carte
            // pour les futurs suppressions de couche
            if (this.auto) {
                this.removeEventsListeners();
            }
        }

        // on appelle la méthode setMap originale d'OpenLayers
        super.setMap(map);

        // position
        if (this.options.position) {
            this.setPosition(this.options.position);
        }

        // reunion du bouton avec le précédent
        if (this.options.gutter === false) {
            this.getContainer().classList.add("gpf-button-no-gutter");
        }
    }

    /**
     * Returns true if widget is collapsed (minimized), false otherwise
     *
     * @returns {Boolean} collapsed - true if widget is collapsed
     */
    getCollapsed () {
        return this.collapsed;
    }

    /**
     * Collapse or display widget main container
     *
     * @param {Boolean} collapsed - True to collapse widget, False to display it
     */
    setCollapsed (collapsed) {
        if (collapsed === undefined) {
            logger.error("[ERROR] Catalog:setCollapsed - missing collapsed parameter");
            return;
        }
        if ((collapsed && this.collapsed) || (!collapsed && !this.collapsed)) {
            return;
        }
        if (collapsed) {
            this.buttonCatalogClose.click();
        } else {
            this.buttonCatalogShow.click();
        }
        this.collapsed = collapsed;
    }

    // ################################################################### //
    // ##################### public methods ############################## //
    // ################################################################### //

    /**
     * Add a layer config
     * This method processes a configuration object containing layer definitions.
     * 
     * @param {Config} conf conf
     */
    addLayerConfig (conf) {
        for (const key in conf) {
            if (Object.prototype.hasOwnProperty.call(conf, key)) {
                const layer = conf[key];
                if (layer.serviceParams) {
                    // si la couche a bien une configuration valide liée au service
                    var service = layer.serviceParams.id.split(":").slice(-1)[0]; // beurk!
                    layer.service = service; // new proprerty !
                    layer.categories = []; // new property ! vide pour le moment
                    layer.producer_urls = this.createCatalogLinks("producer", layer.producer); // plus d'info
                    layer.thematic_urls = this.createCatalogLinks("thematic", layer.thematic); // plus d'info
                    this.layersList[key] = layer;
                }
            }
        }
        // clean container
        var element = document.getElementById("GPcatalogContainerTabs");
        if (element) {
            element.remove();
        }
        // on reordonne la liste
        this.layersList.sort((a, b) => a.title.localeCompare(b.title, "fr", { sensitivity : "base" }));
        // on va recréer le container
        this.createCatalogContentEntries(this.layersList);
    }

    /**
     * Activate a layer by its ID
     * This method activates a layer based on its ID, which is expected to be in the format "name$service".
     * It splits the ID to extract the layer name and service, then calls the `activeLayer` method.
     * 
     * @param {*} id - Layer ID in the format "name$service".
     * @example
     * activeLayerByID("GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2$WMTS");
     * activeLayerByID("PLAN.IGN$GEOPORTAIL:TMS");
     */
    activeLayerByID (id) {
        var name = id.split("$")[0];
        var service = id.split(":").slice(-1)[0];
        this.activeLayer(name, service);
    }

    /**
     * Disable a layer by its ID
     * This method disables a layer based on its ID, which is expected to be in the format "name$service".
     * It splits the ID to extract the layer name and service, then calls the `disableLayer` method.
     * @param {*} id - Layer ID in the format "name$service".
     * @example
     * disableLayerByID("GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2$WMTS");
     * disableLayerByID("PLAN.IGN$GEOPORTAIL:TMS");
     * @todo
     * - ajouter un test pour vérifier si l'ID est valide
     * - ajouter un test pour vérifier si la couche est déjà active
     * - ajouter un test pour vérifier si la couche est déjà désactivée
     */
    disableLayerByID (id) {
        var name = id.split("$")[0];
        var service = id.split(":").slice(-1)[0];
        this.disableLayer(name, service);
    }

    /**
     * Activate a layer
     * This method activates a layer by its name and service.
     * It checks if the layer exists in the `layersList` and if it does, it adds the layer to the map if `addToMap` is true.
     * It then dispatches an event indicating that the layer has been added to the catalog.
     * @param {String} name - Layer name.
     * @param {String} service - Layer service.
     * @example
     * activeLayer("GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2", "WMTS");
     * activeLayer("PLAN.IGN", "GEOPORTAIL:TMS");
     */
    activeLayer (name, service) {
        // cf. this.onSelectCatalogEntryClick
        var id = this.getLayerId(name, service);
        if (id) {
            var layer = {}; // conf tech
            if (this.options.addToMap) {
                layer = this.addLayer(name, service);
            }
            this.dispatchEvent({
                type : this.ADD_CATALOG_LAYER_EVENT,
                name : name,
                service : service,
                layer : layer
            });
        }
    }

    /**
     * Disable a layer
     * This method disables a layer by its name and service.
     * It checks if the layer exists in the `layersList` and if it does, it removes the layer from the map if `addToMap` is true.
     * It then dispatches an event indicating that the layer has been removed from the catalog.
     * @param {String} name - Layer name.
     * @param {String} service - Layer service.
     * @example
     * disableLayer("GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2", "WMTS");
     * disableLayer("PLAN.IGN", "GEOPORTAIL:TMS");
     */
    disableLayer (name, service) {
        var id = this.getLayerId(name, service);
        if (id) {
            var layer = {}; // conf tech
            if (this.options.addToMap) {
                layer = this.removeLayer(name, service);
            }
            this.dispatchEvent({
                type : this.REMOVE_CATALOG_LAYER_EVENT,
                name : name,
                service : service,
                layer : layer
            });
        }
    }

    /**
     * Get long layer ID
     * 
     * @param {*} name - nom de la couche
     * @param {*} service - service de la couche
     * @return {String|null} - long layer ID or null if not found
     * @description
     * This method retrieves the long layer ID based on the provided name and service.
     * It searches through the `layersList` object for a key that matches the pattern of "name.*service".
     * If a match is found, it returns the key; otherwise, it returns null.
     * @example
     * getLayerId("GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2", "WMTS");
     * getLayerId("PLAN.IGN", "GEOPORTAIL:TMS");
     */
    getLayerId (name, service) {
        if (!this.layersList || typeof this.layersList !== "object") {
            return null;
        }

        var regex = new RegExp(name + ".*" + service);
        for (const key in this.layersList) {
            if (Object.prototype.hasOwnProperty.call(this.layersList, key)) {
                if (regex.test(key)) {
                    return key;
                }
            }
        }

        return null;
    }

    /**
     * Get the catalog entry for a layer.
     * @param {String} name - Layer name.
     * @param {String} service - Layer service.
     * @returns {Object|undefined} Catalog entry, or undefined if not found.
     */
    getLayer (name, service) {
        const id = this.getLayerId(name, service);
        return id ? this.layersList[id] : undefined;
    }

    /**
     * Get layers by category
     * This method filters the layers based on the provided category and sort order if specified.
     * It checks if the category has a filter defined and applies it to the layers.
     * If the filter matches, the layer is added to the `layersCategorised` array.
     * It also updates the `categories` property of each layer to include the category ID.
     * 
     * @param {*} category - Category object containing the filter.
     * @param {*} layers - Object containing all layers.
     * @param {Object|null} [parentFilter] - Filter inherited from the parent category.
     * @return {Array} - Filtered layers categorized by the provided category.
     */
    getLayersByCategory (category, layers, parentFilter) {
        // INFO
        // comment gerer les listes de layers filtrées pour chaque categorie ?
        // on doit les stocker si l'on souhaite faire des requêtes
        // avec l'outil de recherche par la suite

        // gestion du tri des couches
        var layersCategorised = Object.values(layers).map(layer => layer); // object -> array
        if (category.order) {
            // on ordonne les couches selon l'ordre alphabétique du titre
            layersCategorised = Object.values(layers).sort((a, b) => a.title.localeCompare(b.title, "fr", { sensitivity : "base" })); // object -> array
        } else {
            // on ordonne les couches par importance (priority), puis selon l'ordre du fichier de configuration
            layersCategorised = sortLayersByPriority(layersCategorised);
        }
    
        // gestion du filtre des couches
        // le tri se fait avant le filtre si demandé 
        var filters = [parentFilter, category.filter].filter(Boolean);
        if (filters.length) {
            var layersSelected = [];
            for (let i = 0; i < layersCategorised.length; i++) {
                const layer = layersCategorised[i];
                var condition = filters.every((filter) => {
                    if (!layer[filter.field]) {
                        return false;
                    }
                    var value = layer[filter.field].toString();
                    return Array.isArray(filter.value) ? filter.value.includes(value) : (filter.value === "*" || value === filter.value);
                });
                if (condition) {
                    layersSelected.push(layer);
                    // on ajoute l'appartenance de la couche à une categorie
                    this.layersList[layer.key].categories.push(category.id);
                }
            }
            // on remplace la liste
            layersCategorised = layersSelected;
        }

        // gestion du featured : mise en avant de certaines couches
        if (category.featured && this.featuredLayersList && this.featuredLayersList.length > 0) {
            // Liste ordonnée des couches à mettre en avant
            const featuredKeys = this.featuredLayersList;

            // Séparer les layers par nom pour accès direct
            const layersByName = Object.fromEntries(
                layersCategorised.map(layer => [layer.name, layer])
            );
        
            // Construire la liste featured dans l'ordre de featuredKeys
            const featured = featuredKeys
                .map(key => layersByName[key])
                .filter(Boolean);  // pour ignorer les clés absentes
        
            // Construire la liste des autres layers (non contenues dans featuredKeys)
            const others = layersCategorised
                .filter(layer => !featuredKeys.includes(layer.name));
        
            // Fusionner
            layersCategorised = [...featured, ...others];
        }

        return layersCategorised;
    }

    // ################################################################### //
    // ################### getters / setters ############################# //
    // ################################################################### //

    /**
     * Get container
     *
     * @returns {HTMLElement} container
     */
    getContainer () {
        return this.container;
    }

    // ################################################################### //
    // #################### privates methods ############################# //
    // ################################################################### //

    /**
     * Initialize Catalog control (called by Catalog constructor)
     *
     * @param {Object} options - constructor options
     * @private
     */
    initialize (options) {
        /** @private */
        this.uid = options.id || SelectorID.generate();

        // set default options
        this.clusterOptions = {
            rows_in_block : 50,
            blocks_in_cluster : 4
        };
        this.options = {
            collapsed : true,
            draggable : false,
            auto : true,
            titlePrimary : "Gérer vos couches de données",
            titleSecondary : "",
            layerLabel : "title",
            layerThumbnail : false,
            tabHeightAuto : false,
            optimisation : "none", // none | clusterize | on-demand
            size : "md",
            search : {
                display : true, // barre de recherche globale
                label : "Rechercher une donnée",
                criteria : [
                    "name",
                    "title",
                    "description"
                ],
                fuzzyFields : [
                    "name",
                    "title"
                ],
                boost : {
                    title : 3,
                    name : 2
                },
                priorityBoost : 0.5
            },
            addToMap : true,
            categories : [
                {
                    // INFO
                    // categories : sous forme d'un onglet par categorie
                    title : "Données",
                    id : "data",
                    order : false,
                    featured : false,
                    cluster : true,
                    clusterOptions : this.clusterOptions,
                    default : true,
                    filter : null
                    // INFO
                    // subcategories : sous forme d'un bouton radio par sous categoris
                    // items : [
                    //     {
                    //         title : "",
                    //         default : true,
                    //         order : false,
                    //         cluster : false,
                    //         section : true, // avec section (ex. regroupement par themes)
                    //         icon : true, // icone pour les sections (svg ou lien http ou dsfr classe)  
                    //         filter : {
                    //             field : "thematic",
                    //             value : ""
                    //         }
                    //     }
                    //     {
                    //         title : "Toutes les données",
                    //         default : false,
                    //         section : false, // sans section
                    //         order : true,
                    //         cluster : false,
                    //         filter : null // sans filtre, on prend toutes les données
                    //     }
                    // ]
                }
            ],
            configuration : {
                type : "json", // TODO type:"service"
                urls : [ // data:{}
                    // ex.
                    // "https://raw.githubusercontent.com/IGNF/cartes.gouv.fr-entree-carto/main/public/data/layers.json",
                    // "https://raw.githubusercontent.com/IGNF/cartes.gouv.fr-entree-carto/main/public/data/edito.json",
                    "https://raw.githubusercontent.com/IGNF/geoportal-configuration/dist/dist/entreeCarto.json"
                ]
            }
        };

        // merge with user optionssearch
        var searchOptions = Utils.assign(this.options.search, options.search);
        Utils.assign(this.options, options);
        Utils.assign(this.options.search, searchOptions);

        /**
         * specify if control is collapsed (true) or not (false)
         * @type {Boolean}
         */
        this.collapsed = this.options.collapsed;

        /**
         * specify if control is draggable (true) or not (false)
         * @type {Boolean}
         */
        this.draggable = this.options.draggable;

        /**
         * specify if control add some stuff auto
         * @type {Boolean}
         */
        this.auto = this.options.auto;

        /**
         * specify some events listeners
         * @type {Array}
         */
        this.eventsListeners = [];

        // DOM
        /** @private */
        this.buttonCatalogShow = null;
        /** @private */
        this.panelCatalogContainer = null;
        /** @private */
        this.panelCatalogHeaderContainer = null; // usefull for the dragNdrop
        /** @private */
        this.buttonCatalogClose = null;
        /** @private */
        this.contentCatalogContainer = null;
        /** @private */
        this.waitingContainer = null;

        /**
         * specify configuration data (configuration service)
         */
        this.configData = {};

        /**
         * specify all list of layers (configuration service)
         * @type {Array<Object>}
         */
        this.layersList = {};

        /**
         * specify all featured layers id
         * @type {Array}
         */
        this.featuredLayersList = [];

        /**
         * specify clusterize instances for each category/subcategory/section
         * @type {Object}
         * @example
         * {
         *    "data" : Clusterize, // category id + instance
         *    "454587412" : Clusterize, // subcategory id + instance
         *    "457121205" : Clusterize, // subcategory id + instance
         * }
         */
        this.clusterizeRef = {};

        /**
         * specify clusterize sections for each category/subcategory
         * @type {Object}
         * @example
         * {
         *    548487533 : { // subcategory id
         *       "section-accordion-548487533-72432" : [rows], // section id + rows
         *       "section-accordion-548487533-78155" : [rows]  // section id + rows
         *    }
         * }
         */
        this.clusterizeSections = {};

        /**
         * specify data on demand instances for each category/subcategory/section
         * @type {Object}
         * @example
         * {
         *    base : fragmentDocument, // category id + fragmentDocument
         *    457121205 : fragmentDocument, // subcategory id + fragmentDocument
         *    548487533 : {
         *      "section-accordion-548487533-72432" : fragmentDocument, // section id + fragmentDocument
         *      "section-accordion-548487533-78155" : fragmentDocument  // section id + fragmentDocument
         * }
         */
        this.dataOnDemand = {};

        /**
         * specify all categories
         * @type {Array<Categories}
         * @example
         * [
         *     {
         *        title : "Données",   // title of the category
         *        id : "data",         // id of the category
         *        default : true,      // if true, this category is selected by default
         *        order : false,       // if true, the items are ordered alphabetically, otherwise by priority
         *        featured : false,    // if true, featured items are displayed first
         *        search : false,      // if true, a search bar is displayed for this category
         *        cluster : false,     // if true, clustering is activated for this category
         *        filter : null,       // filter to apply on the category
         *        items : [            // list of subcategories
         *            {
         *               title : "Toutes les données", // title of the subcategory
         *               id : "all",                   // id of the subcategory
         *               default : true,               // if true, this subcategory is selected by default
         *               order : false,                // if true, the items are ordered alphabetically, otherwise by priority
         *               featured : false,             // if true, featured items are displayed first
         *               icon : true,                  // icon for the subcategory (svg or http link or dsfr class)
         *               iconJson : [],                // list of icons (json) for the sections
         *               cluster : false,              // if true, clustering is activated for this subcategory
         *               section : false,              // if true, this subcategory has a section
         *               sections : [],                // list of sections (filled later)
         *               filter : null,                // filter to apply on the subcategory
         *            }
         *        ]
         *     }
         * ]
         */
        this.categories = this.options.categories.map((cat) => {
            // INFO
            // on reecrit correctement les categories
            // ex. properties mal renseignées tels que id ou default
            var items = cat.items;
            if (cat.items) {
                items = cat.items.map((i) => {
                    return {
                        title : i.title,
                        id : i.id || this.generateID(i.title),
                        producer : i.hasOwnProperty("producer") ? i.producer : true,
                        default : cat.items.length === 1 || (i.hasOwnProperty("default") ? i.default : false),
                        order : i.hasOwnProperty("order") ? i.order : false,
                        featured : i.hasOwnProperty("featured") ? i.featured : false,
                        section : i.hasOwnProperty("section") ? i.section : false,
                        sectionsOpen : i.sectionsCollapsible === false || (i.hasOwnProperty("sectionsOpen") ? i.sectionsOpen : false),
                        sectionsCollapsible : i.hasOwnProperty("sectionsCollapsible") ? i.sectionsCollapsible : true,
                        sections : [], // liste des valeurs des sections remplie ulterieurement !
                        subcategory : true, // new property !
                        icon : i.hasOwnProperty("icon") ? i.icon : false,
                        iconJson : i.iconJson || [], // liste des icones (json) pour les sections
                        cluster : i.hasOwnProperty("cluster") ? i.cluster : false,
                        clusterOptions : i.hasOwnProperty("clusterOptions") ? i.clusterOptions : this.clusterOptions,
                        filter : i.filter || null,
                    };
                });
            }
            return {
                title : cat.title,
                id : cat.id || this.generateID(cat.title),
                producer : cat.hasOwnProperty("producer") ? cat.producer : true,
                default : cat.hasOwnProperty("default") ? cat.default : false,
                order : cat.hasOwnProperty("order") ? cat.order : false,
                featured : cat.hasOwnProperty("featured") ? cat.featured : false,
                search : cat.hasOwnProperty("search") ? cat.search : false,
                cluster : cat.hasOwnProperty("cluster") ? cat.cluster : false,
                clusterOptions : cat.hasOwnProperty("clusterOptions") ? cat.clusterOptions : this.clusterOptions,
                filter : cat.filter || null,
                items : items || null
            };
        });

        /**
         * specify the current category selected
         * @type {String}
         */
        this.categoryId = (() => {
            // INFO
            // par défaut, la categorie affichée sera la 1ere
            // sauf si on a specifié une categorie avec l'attribut 'default:true'
            var index = this.categories.findIndex((category) => category.default);
            if (index === -1) {
                index = 0;
                this.categories[index].default = true;
            }
            const category = this.categories[index];
            return category.items && category.items.length === 1 ? category.items[0].id : category.id;
        })();

        /**
         * list of layers added on map by key pair : name/service
         * @type {Object}
         * @example
         * {
         *    "GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2:WMTS" : ol/layer/Tile,
         *    "PLAN.IGN$GEOPORTAIL:TMS" : ol/layer/VectorTile
         * }
         */
        this.layersListOnMap = {};

        /** @private */
        this._searchTimeout = null; // timeout for search input

        /**
         * event triggered when layer is added
         *
         * @event catalog:layer:add
         * @defaultValue "catalog:layer:add"
         * @group Events
         * @property {Object} type - event
         * @property {String} name - layer name
         * @property {String} service - service name
         * @property {Object} layer - layer conf
         * @property {Object} target - instance Catalog
         * @example
         * Catalog.on("catalog:layer:add", function (e) {
         *   console.log(e.layer);
         * })
         */
        this.ADD_CATALOG_LAYER_EVENT = "catalog:layer:add";
        /**
         * event triggered when layer is removed
         *
         * @event catalog:layer:remove
         * @defaultValue "catalog:layer:remove"
         * @group Events
         * @property {Object} type - event
         * @property {String} name - layer name
         * @property {String} service - service name
         * @property {Object} layer - layer conf
         * @property {Object} target - instance Catalog
         * @example
         * Catalog.on("catalog:layer:remove", function (e) {
         *   console.log(e.layer);
         * })
         */
        this.REMOVE_CATALOG_LAYER_EVENT = "catalog:layer:remove";
        /**
         * event triggered when data is loaded
         *
         * @event catalog:loaded
         * @defaultValue "catalog:loaded"
         * @group Events
         * @property {Object} type - event
         * @property {Object} data - data
         * @property {Object} target - instance Catalog
         * @example
         * Catalog.on("catalog:loaded", function (e) {
         *   console.log(e.data);
         * })
         */
        this.LOADED_CATALOG_EVENT = "catalog:loaded";
    }

    /**
     * Create control main container (DOM initialize)
     *
     * @returns {HTMLElement} DOM element
     * @private
     */
    initContainer () {
        // create main container
        var container = this._createMainContainerElement();

        var picto = this.buttonCatalogShow = this._createShowCatalogPictoElement();
        container.appendChild(picto);

        // panel
        var widgetPanel = this.panelCatalogContainer = this._createCatalogPanelElement();

        // header
        var widgetPanelHeader = this.panelCatalogHeaderContainer = this._createPanelHeaderElement({
            icon : "ign-catalog",
            title : this.options.titlePrimary,
            btnClassForClose : "GPshowCatalogPicto",
        });
        widgetPanel.appendChild(widgetPanelHeader);
        // close picto
        this.buttonCatalogClose = widgetPanelHeader._closeBtn;

        var widgetPanelBody = this._createCatalogPanelBodyElement();
        widgetPanel.appendChild(widgetPanelBody);
        var widgetContentDiv = this._createCatalogPanelContentDivElement();

        // container for the custom dynamic code (cf. initConfigData())
        var widgetContentElementDiv = this.contentCatalogContainer = this._createCatalogContentDivElement();
        widgetContentElementDiv.appendChild(this._createCatalogContentTitleElement(this.options.titleSecondary));
        // search bar (global)
        if (this.options.search.display) {
            widgetContentElementDiv.appendChild(this._createCatalogContentSearchGlobalElement(this.options.search.label));
        }
        // waiting
        var waiting = this.waitingContainer = this._createCatalogWaitingElement();
        widgetContentElementDiv.appendChild(waiting);

        widgetContentDiv.appendChild(widgetContentElementDiv);
        widgetPanelBody.appendChild(widgetContentDiv);

        container.appendChild(widgetPanel);


        return container;
    }

    /**
     * Check layers already present on the map
     * This method checks the layers already present on the map
     * and marks them as checked in the catalog.
     * @private
     */
    checkLayersOnMap () {
        var map = this.getMap();
        if (!map) {
            return;
        }
        var layers = map.getLayers();
        layers.forEach((layer) => {
            if (layer.name && layer.service) {
                // sauvegarde
                this.layersListOnMap[layer.name + ":" + layer.service] = layer;
                // cocher la case dans le catalogue
                var inputs = document.querySelectorAll(`input[data-layer="${layer.name}:${layer.service}"]`);
                if (inputs) {
                    inputs.forEach((input) => {
                        input.checked = true;
                    });
                }
            }
        });
    }

    /**
     * Initialize layers list and other properties
     * This method initializes the layers list from the configuration data.
     * It can load data from a local object or fetch it from URLs.
     * It processes the layers to add additional properties such as `service`, `categories`, and URLs for producers and thematics.
     * It also creates the catalog content entries based on the layers.
     *
     * @returns {Promise} - promise
     * @private
     */
    async initConfigData () {
        var data = null; // reponse brute du service

        if (this.options.configuration.data) {
            data = this.options.configuration.data || {};

            if (Config.isConfigLoaded()) {
                Utils.mergeParams(data, Config.configuration);
            }

            // contrôle des couches
            this.checkConfigLayers(data.layers);

            // sauvegarde des couches de données
            this.layersList = data.layers;
            this.featuredLayersList = data.featured;

            this.createCatalogContentEntries(data);
            return new Promise((resolve, reject) => {
                resolve(data);
            });
        }

        if (this.options.configuration.urls) {
            var fetchUrls = [];
            for (let i = 0; i < this.options.configuration.urls.length; i++) {
                const url = this.options.configuration.urls[i];
                const fetchUrl = function () {
                    return fetch(url, {})
                        .then(function (response) {
                            if (response.ok) {
                                return response.json()
                                    .then(function (json) {
                                        return json;
                                    })
                                    .catch(error => {
                                        logger.warn("fetch json exception :", error);
                                    });
                            } else {
                                var err = new Error("HTTP status code: " + response.status);
                                throw err;
                            }
                        })
                        .catch(error => {
                            return new Promise((resolve, reject) => {
                                logger.error("fetch json exception :", error);
                                reject(error);
                            });
                        });
                };
                fetchUrls.push(fetchUrl());
            }

            try {
                const values = await Promise.all(fetchUrls);

                data = values[0];
                for (let i = 1; i < values.length; i++) {
                    const value = values[i];
                    Utils.mergeParams(data, value);
                }

                if (Config.isConfigLoaded()) {
                    Utils.mergeParams(data, Config.configuration);
                }

                // contrôle des couches
                this.checkConfigLayers(data.layers);

                // sauvegarde de la liste des couches
                this.layersList = data.layers;
                this.featuredLayersList = data.featured;

                this.createCatalogContentEntries(data);
                return await new Promise((resolve, reject) => {
                    resolve(data);
                });
            } catch (e) {
                return await new Promise((resolve, reject) => {
                    reject(e);
                });
            }
        }
    }

    /**
     * Check configuration layers
     * This method checks the configuration of layers to ensure they have valid service parameters.
     * It also adds additional properties to each layer, such as `service`, `categories`, and URLs for producers and thematics.
     * It cleans the list of layers by removing those without valid configuration and adds a default thumbnail if enabled and not present.
     * 
     * @param {Object<String, ConfigLayer>} layers - layers indexed by configuration key
     * @private
     */
    checkConfigLayers (layers) {
        // Vérification de la validité de l'objet layers
        if (!layers || typeof layers !== "object" || Array.isArray(layers)) {
            logger.error("Invalid configuration: layers must be an object.");
            return;
        }

        // Fonction utilitaire pour normaliser une liste de valeurs en tableau de chaînes de caractères
        const normalizeList = (value) => {
            const entries = Array.isArray(value) ? value : [value];
            return entries
                .filter(entry => typeof entry === "string")
                .map(entry => entry.trim())
                .filter(Boolean);
        };

        // Fonction utilitaire pour vérifier si une chaîne de caractères contient du HTML
        const isHTML = (str) => {
            if (typeof str !== "string" || !str.trim()) {
                return false;
            }
            const element = document.createElement("div");
            element.innerHTML = str.trim();
            return element.querySelector("*") !== null;
        };

        // INFO
        // on en profite pour ajouter des properties :
        // - service : utile pour identifier la couche
        // de manière unique : name + service
        // - categories : utile pour definir l'appartenance d'une couche
        // à une ou plusieurs categories
        // on en profite aussi pour nettoyer la liste
        // des couches qui n'ont pas de configuration valide
        // cf. serviceParams obligatoire
        // on en profite aussi pour ajouter une vignette par défaut
        // si la couche n'en a pas et que l'option est activée
        for (const key of Object.keys(layers)) {
            try {
                const layer = layers[key];

                // Vérifications générales
                // couche valide
                if (!layer || typeof layer !== "object" || Array.isArray(layer)) {
                    throw new Error("Layer must be an object.");
                }
                // id de service (serviceParams.id)
                const serviceId = layer.serviceParams?.id;
                if (typeof serviceId !== "string" || !serviceId.trim()) {
                    throw new Error("Missing or invalid serviceParams.id.");
                }
                // nom de la couche (name)
                if (typeof layer.name !== "string" || !layer.name.trim()) {
                    throw new Error("Missing or invalid name.");
                }
                // type de service (WMTS, WMS, WFS, TMS)
                const service = serviceId.split(":").pop().trim();
                if (!["WMTS", "WMS", "WFS", "TMS"].includes(service)) {
                    throw new Error(`Unsupported service: ${service}`);
                }

                // Nettoyage et normalisation
                layer.name = layer.name.trim();
                layer.title = typeof layer.title === "string" && layer.title.trim()
                    ? layer.title.trim()
                    : layer.name;
                layer.producer = normalizeList(layer.producer);
                layer.thematic = normalizeList(layer.thematic);
                layer.service = service; // new proprerty !
                layer.categories = []; // new property ! vide pour le moment
                layer.key = key; // new property ! clef de la couche dans la config
                layer.producer_urls = this.createCatalogProducerLinks(layer.producer); // plus d'info
                layer.thematic_urls = this.createCatalogThematicLinks(layer.thematic); // plus d'info
                layer.label = this.options.layerLabel && (this.options.layerLabel !== "description" || typeof layer.description === "string")
                    ? (layer[this.options.layerLabel] || layer.title)
                    : layer.title;
                // description
                // - remplace les <br>
                // - interdit le HTML
                // - transforme le markdown en HTML avec https://marked.js.org/
                layer.description = typeof layer.description === "string" ? layer.description : "";
                layer.description = layer.description.replaceAll(/<\/?\s*br\s*\/?>/gi, "  \n"); // double espace devant \n = saut de ligne explicite en md
                if (isHTML(layer.description)) {
                    throw new Error(`Layer description contains HTML code, which is not allowed. Please use Markdown syntax instead.`);
                }
                layer.description = sanitizeHtml(Marked.parse(layer.description));

                // les vignettes !
                if (this.options.layerThumbnail) {
                    // si on souhaite afficher une vignette
                    // et que la couche n'en a pas
                    // on met une vignette par défaut
                    if (!layer.thumbnail) {
                        layer.thumbnail = "default";
                    }
                } else {
                    // sinon pas de vignette
                    if (layer.thumbnail) {
                        // FIXME 
                        // suppression !?
                        delete layer.thumbnail;
                    }
                }
            } catch (error) {
                logger.warn(`Layer ignored (${key}): ${error.message}`);
                delete layers[key];
            }
        }
    }

    /**
     * Create DOM content categories and entries
     * @param {Config} data - data
     * @private
     */
    createCatalogContentEntries (data) {
        var container = this.contentCatalogContainer;
        this._searchFragmentIndex = new WeakMap();

        var widgetContentEntryTabs = this._createCatalogContentCategoriesTabs(this.categories, this.options.tabHeightAuto);
        container.appendChild(widgetContentEntryTabs);

        // INFO 
        // Remise à plat des catégories / sous-categories sur le même niveau
        // pour simplifier la gestion des couches
        // et la création des onglets de contenu
        // on a autant de catégories / sous-catégories que de containers
        // dans le DOM, on ne peut pas faire autrement
        // on va donc créer un tableau de catégories / sous-catégories
        // qui contiendra toutes les couches
        // et on va créer le contenu de chaque catégorie / sous-catégorie
        // dans le DOM, dans l'ordre des catégories / sous-catégories
        var categories = [];
        var parentFilters = [];
        this.categories.forEach((category) => {
            if (category.items) {
                for (let i = 0; i < category.items.length; i++) {
                    const element = category.items[i];
                    // INFO
                    // on recherche la liste des icones pour les sections
                    // si l'élément est une section et qu'il n'a pas d'icones
                    // on va chercher les icones dans les données
                    // en fonction du filtre de la section
                    // ex. filter.field = "thematic"
                    // on va chercher toutes les valeurs de "thematic"
                    // dans les couches
                    if (element.icon && element.iconJson.length === 0 && element.section && element.filter) {
                        const tag = element.filter.field;
                        // recherche si on a un mapping des topics
                        if (data.topics && data.topics[tag]) {
                            // dans la configuration avec un tag 'topics' (ex. edisto.json)
                            element.iconJson = data.topics[tag];
                        } else if (data[tag]) {
                            // dans la configuration avec directement la cléf
                            element.iconJson = data[tag];
                        } else if (Topics[tag]) {
                            // dans le fichier de mapping local
                            element.iconJson = Topics[tag];
                        } else {
                            // pas d'icones
                            element.iconJson = [];
                        }
                    }
                    element.subcategory = true; // new property !
                    categories.push(element);
                    parentFilters.push(category.filter);
                }
            } else {
                categories.push(category);
                parentFilters.push(null);
            }
        });
        // Crée uniquement le contenu de la catégorie active
        var activeIndex = categories.findIndex(cat => cat.id === this.categoryId);
        if (activeIndex === -1) {
            activeIndex = 0;
        }
        // INFO
        // les containers de contenu sont definis à partir
        // de l'ordre des catégories / sous-categories
        // il y'a autant de catégories / sous-categories que de containers
        var contents = container.querySelectorAll(".tabcontent");
        for (let i = 0; i < contents.length; i++) {
            const content = contents[i];
            if (i === activeIndex) {
                // TODO
                // on peut faire un lazy-load des autres catégories
                // pour ne pas charger toutes les couches d'un coup
                // on affiche le contenu de la catégorie active
                // et on charge les autres au fur et à mesure
            }
            var layersCategorised = this.getLayersByCategory(categories[i], data.layers, parentFilters[i]);
            // INFO
            // Avec ou sans données directement dans le DOM si 
            // - en mode cluster, on attend la création du cluster pour ajouter des données
            // - en mode on-demand, on attend la demande de chargement
            // - en mode none, on ajoute directement les données dans le DOM
            // Clusterize ne gère qu'une section déployée dans son conteneur de défilement.
            const useCluster = categories[i].cluster && !(categories[i].section && categories[i].sectionsOpen);
            const nodata = (useCluster && this.options.optimisation === "clusterize") || this.options.optimisation === "on-demand";
            this._createCatalogContentCategoryTabContent(categories[i], layersCategorised, nodata)
                .then((data) => {
                    // Utilisation d'un DocumentFragment pour optimiser l'insertion DOM
                    const fragment = document.createDocumentFragment();
                    if (data.dom) {
                        fragment.appendChild(data.dom);
                        content.appendChild(fragment);
                        console.log(`Content for category ${categories[i].title} created.`);
                        if (useCluster && this.options.optimisation === "clusterize") {
                            if (categories[i].section) {
                                // INFO
                                // on realise la clusterisation à la demande
                                // cad quand l'action d'ouvrir la section est déclenchée
                                console.warn(`No clustering at initialization for sections : ${categories[i].title} !`);
                                
                                // INFO
                                // enregistrement des informations utiles pour construire le clusterize plus tard
                                // lors de l'ouverture de la section
                                this.clusterizeSections[categories[i].id] = data.blocks.reduce((acc, item) => {
                                    acc[item.domid] = item.rows;
                                    return acc;
                                }, {});
                                this._updateListenersLayersDOM(content, categories[i].id);
                            } else if (data.blocks.length) {
                                this.clusterizeRef[categories[i].id] = new Clusterize({
                                    scrollId : content.parentElement.id,
                                    contentId : data.blocks[0].domid,
                                    rows : data.blocks[0].rows,
                                    rows_in_block : categories[i].clusterOptions.rows_in_block,
                                    blocks_in_cluster : categories[i].clusterOptions.blocks_in_cluster,
                                    callbacks : {
                                        clusterChanged : () => {
                                            logger.trace("cluster changed");
                                            this._updateListenersLayersDOM(content, categories[i].id);
                                            this.checkLayersOnMap();
                                        }
                                    }
                                });
                            }
                        } else if (this.options.optimisation === "on-demand") {
                            if (categories[i].section) {
                                this.dataOnDemand[categories[i].id] = data.blocks.reduce((acc, item) => {
                                    acc[item.domid] = item.fragment;
                                    return acc;
                                }, {});
                            } else if (data.blocks.length) {
                                this.dataOnDemand[categories[i].id] = data.blocks[0].fragment;
                                if (categories[i].default) {
                                    // fonction de clonage d'un DocumentFragment
                                    const cloneFragment = (fragment) => {
                                        const clone = document.createDocumentFragment();
                                        fragment.childNodes.forEach(node => {
                                            clone.appendChild(node.cloneNode(true));
                                        });
                                        return clone;
                                    };
                                    // chargement à la demande immédiat
                                    const fragmentDocument = cloneFragment(this.dataOnDemand[categories[i].id]);
                                    content.querySelector(`#checkboxes-${categories[i].id}`).appendChild(fragmentDocument);
                                }
                            }
                            this._updateListenersLayersDOM(content, categories[i].id);
                            this.checkLayersOnMap();
                        } else {
                            // pas d'optimisation, on ajoute directement les données dans le DOM
                            this._updateListenersLayersDOM(content, categories[i].id);
                            this.checkLayersOnMap();
                        }
                        if (categories[i].section && categories[i].sectionsOpen && nodata) {
                            content.querySelectorAll(".fr-accordion > .fr-collapse").forEach((section) => {
                                this._updateCatalogSectionContent(categories[i], section.id, true);
                            });
                        }
                    }
                });
        }
        // construction de l'index de recherche
        this._buildSearchIndex();
    }

    /**
     * Create links information to the catalog for thematic
     * @param {*} value - ...
     * @private
     * @returns {Array<Object>} fiche d'information
     * @todo récuperer l'url du service du catalogue selon l'environnement !
     * @example
     * // pour les thématiques
     * createCatalogThematicLinks(["Agriculture", "Transports", "Autres"]);
     * // OUTPUT
     * [
     *   {
     *     name : "Agriculture",
     *     url : "https://cartes.gouv.fr/catalogue/search?topic=farming"
     *   }
     * ]
     * @see [mapping - https://raw.githubusercontent.com/IGNF/cartes.gouv.fr-entree-carto/main/public/data/topics.json]
     */
    createCatalogThematicLinks (value) {
        if (!value) {
            return null;
        }
        var url = "https://cartes.gouv.fr/catalogue/search?";
        var data = [];
        // INFO
        // - comment recuperer la fiche si pas renseigné dans metadata_urls ?
        // ex. https://cartes.gouv.fr/catalogue/dataset/IGNF_PLAN-IGN
        // > la conf nous fournit une liste via le champ 'metada_urls'
        
        // - comment faire le lien entre les noms pour obtenir les données du theme ?
        // ex. pour Agriculture, l'url est https://cartes.gouv.fr/catalogue/search?topic=farming
        // pour les thématiques, un mapping est nécessaire entre le nom et l'id
        // > un fichier de mapping est disponible
        for (let j = 0; j < value.length; j++) {
            const element = value[j];
            if (element === "Autres") {
                continue;
            }
            var mapping = Topics.thematic.find((o) => o.name === element);
            if (mapping) {
                data.push({
                    name : element,
                    url : url + "topic=" + mapping.id
                });
            }
        }
        if (data.length === 0) {
            data = null;
        }
        return data;
    }

    /**
     * Create links information to the catalog for producer
     * @param {*} value - ...
     * @private
     * @returns {Array<Object>} fiche d'information
     * @todo récuperer l'url du service du catalogue selon l'environnement !
     * @example
     * // pour les producteurs
     * createCatalogProducerLinks(["IGN", "IGNF", "Autres"]);
     * 
     * // OUTPUT
     * [
     *   {
     *      name : "IGN",
     *      url : "https://cartes.gouv.fr/catalogue/search?organization=IGN"
     *   }
     * ]
     * @see [mapping - https://raw.githubusercontent.com/IGNF/cartes.gouv.fr-entree-carto/main/public/data/topics.json]
     */
    createCatalogProducerLinks (value) {
        if (!value) {
            return null;
        }
        var url = "https://cartes.gouv.fr/catalogue/search?";
        var data = [];
        // INFO
        // - comment recuperer la fiche si pas renseigné dans metadata_urls ?
        // ex. https://cartes.gouv.fr/catalogue/dataset/IGNF_PLAN-IGN
        // > la conf nous fournit une liste via le champ 'metada_urls'
        
        // - comment avoir l'info sur le producteur à partir de la liste des acronymes ?
        // ex. https://cartes.gouv.fr/catalogue/search?organization=IGN
        // > la conf nous fournit une liste via le champ 'producer'
        for (let i = 0; i < value.length; i++) {
            const element = value[i];
            if (element === "Autres") {
                continue;
            }
            data.push({
                name : element,
                url : url + "organization=" + element
            });
        }
        if (data.length === 0) {
            data = null;
        }
        return data;
    }

    // ################################################################### //
    // ######################## methods on listeners ##################### //
    // ################################################################### //

    /**
     * Add events listeners on map (called by setMap)
     *
     * @param {olMap} map - map
     * @private
     */
    addEventsListeners (map) {
        var self = this;
        this.eventsListeners["map:add"] = function (e) {
            logger.trace(e);
            var name = e.element.name;
            var service = e.element.service;
            // sauvegarde
            self.layersListOnMap[name + ":" + service] = e.element;
            // cocher la case dans le catalogue
            var inputs = document.querySelectorAll(`input[data-layer="${name}:${service}"]`);
            if (inputs) {
                inputs.forEach((input) => {
                    input.checked = true;
                });
            }
        };
        // the event custom:action is associate with an openlayers event
        map.getLayers().on("add", this.eventsListeners["map:add"]);

        this.eventsListeners["map:remove"] = function (e) {
            logger.trace(e);
            var name = e.element.name;
            var service = e.element.service;
            // sauvegarde
            delete self.layersListOnMap[name + ":" + service];
            // decocher la case dans le catalogue
            var inputs = document.querySelectorAll(`input[data-layer="${name}:${service}"]`);
            if (inputs) {
                inputs.forEach((input) => {
                    input.checked = false;
                });
            }
        };
        // the event custom:action is associate with an openlayers event
        map.getLayers().on("remove", this.eventsListeners["map:remove"]);
    }

    /**
     * Remove events listeners on map (called by setMap)
     * @private
     */
    removeEventsListeners () {
        var map = this.getMap();
        map.getLayers().un("add", this.eventsListeners["map:add"]);
        delete this.eventsListeners["map:add"];
        map.getLayers().un("remove", this.eventsListeners["map:remove"]);
        delete this.eventsListeners["map:remove"];
    }

    // ################################################################### //
    // ######################## methods on map ########################### //
    // ################################################################### //

    /**
     * Add layer on map
     *
     * @param {*} name - layer name
     * @param {*} service - layer service
     * @returns {Object} - layer config
     * @private
     */
    addLayer (name, service) {
        var layerConf = null;
        var layer = null;
        var id = this.getLayerId(name, service);
        if (!id) {
            return;
        }
        var c = (!Config.isConfigLoaded()) ? LayerConfig.getLayerConfig(this.layersList[id]) : null;
        switch (service) {
            case "WMS":
                layer = new GeoportalWMS({
                    layer : name,
                    configuration : c
                });
                break;
            case "WMTS":
                layer = new GeoportalWMTS({
                    layer : name,
                    configuration : c
                });
                break;
            case "TMS":
                layer = new GeoportalMapBox({
                    layer : name,
                    configuration : c
                },{
                    declutter : true
                });
                break;
            case "WFS":
                layer = new GeoportalWFS({
                    layer : name,
                    configuration : c
                });
                break;
            default:
                break;
        }

        if (layer) {
            var map = this.getMap();
            map.addLayer(layer);
            // sauvegarde
            this.layersListOnMap[name + ":" + service] = layer;
            // layer configuration
            layerConf = layer.getConfiguration();
        }

        return layerConf;
    }

    /**
     * Remove Layer on map
     *
     * @param {*} name - layer name
     * @param {*} service - layer service
     * @returns {Object} - layer config
     * @private
     */
    removeLayer (name, service) {
        var layerConf = null;
        var layer = this.layersListOnMap[name + ":" + service];
        if (layer) {
            // layer configuration
            layerConf = layer.getConfiguration();
            var map = this.getMap();
            map.removeLayer(layer);
            // sauvegarde
            delete this.layersListOnMap[name + ":" + service];
        }

        return layerConf;
    }

    // ################################################################### //
    // ######################## methods waiting ########################## //
    // ################################################################### //

    hideWaiting () {
        // /* GPwaitingContainer */
        // /* gpf-waiting */
        this.waitingContainer.className = "GPwaitingContainerHidden  gpf-waiting--hidden";
    }

    showWaiting () {
        this.waitingContainer.className = "GPwaitingContainerVisible gpf-waiting--visible";
    }

    // ################################################################### //
    // ######################## methods search ########################### //
    // ################################################################### //

    /**
     * Reset filtered layers
     * @private
     */
    resetFilteredLayersList () {
        // INFO
        // l'outil de recherche filtre les couches via un critère de recherche.
        // l'affichage des couches filtrées est realisé en cachant
        // les couches non conforme au critère.
        // le parametre pour masquer les couches : hidden
        clearTimeout(this._searchTimeout);
        const elements = this._indexSearchElements();
        for (const key in this.layersList) {
            if (Object.prototype.hasOwnProperty.call(this.layersList, key)) {
                const layer = this.layersList[key];
                layer.hidden = false;
                this.updateVisibilityFilteredLayers(layer.name, layer.service, layer.hidden, elements);
            }
        }
        // retour à l'ordre initial des couches
        this._sortSearchElements(elements, null);
    }

    /**
     * Normalise le texte pour la recherche : conversion en minuscules,
     * suppression des accents, remplacement des underscores et tirets par des espaces,
     * réduction des espaces consécutifs et suppression des espaces en début et fin.
     * @param {*} input - Texte à normaliser.
     * @returns {String} Texte normalisé.
     * @private
     */
    _normalizeSearchText (input) {
        return String(input || "")
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/[_-]+/g, " ")
            .replace(/\s+/g, " ")
            .trim();
    }

    /**
     * Extrait le texte indexable d'un champ de couche (notation pointée acceptée).
     * La description est du HTML (cf. checkConfigLayers) : seul son texte est indexé.
     * @param {Object} layer - Couche.
     * @param {String} field - Nom du champ.
     * @returns {String} Texte indexable.
     * @private
     */
    _extractSearchText (layer, field) {
        const value = field.split(".").reduce((obj, key) => (obj == null ? undefined : obj[key]), layer);
        if (field === "description" && typeof value === "string") {
            return htmlToText(value);
        }
        return toSearchText(value);
    }

    /**
     * Construit l'index de recherche (MiniSearch) selon les critères configurés.
     * Les champs tolérants (fautes de frappe et permutations de lettres) sont déclarés
     * dans `search.fuzzyFields` et doivent aussi figurer dans `search.criteria`.
     * @private
     */
    _buildSearchIndex () {
        const criteria = this.options.search.criteria || [];
        const layers = Object.values(this.layersList || {});

        // extraction du texte indexable de chaque critère, par clef de couche
        const texts = new Map();
        for (const layer of layers) {
            const entry = {};
            for (const field of criteria) {
                entry[field] = this._extractSearchText(layer, field);
            }
            texts.set(layer.key, entry);
        }
        const indexedLayers = layers.filter(layer => layer.key !== undefined);

        // champs tolérants, limités aux critères de recherche
        const fuzzyFields = Array.isArray(this.options.search.fuzzyFields)
            ? this.options.search.fuzzyFields.filter(field => criteria.includes(field))
            : [];

        // découpage en termes : découpage MiniSearch (espaces et ponctuation) puis normalisation,
        // partagé par l'indexation, la recherche et la construction du vocabulaire
        const tokenize = MiniSearch.getDefault("tokenize");
        const processTerm = (term) => this._normalizeSearchText(term).split(" ").filter(Boolean);

        // vocabulaire des champs tolérants : mots candidats pour la recherche par permutation de lettres
        const vocabulary = new Set();
        for (const layer of indexedLayers) {
            const entry = texts.get(layer.key);
            for (const field of fuzzyFields) {
                tokenize(entry[field]).flatMap(processTerm).forEach(term => vocabulary.add(term));
            }
        }

        // index MiniSearch de toutes les couches identifiées
        this._searchIndex = new MiniSearch({
            idField : "key",
            fields : criteria,
            extractField : (layer, field) => (field === "key") ? layer.key : texts.get(layer.key)[field],
            processTerm : processTerm
        });
        this._searchIndex.addAll(indexedLayers);

        // état utilisé par la recherche approchée (champs tolérants, vocabulaire et cache des permutations)
        this._searchFuzzyFields = fuzzyFields;
        this._searchVocabulary = vocabulary;
        this._searchFuzzyCache = new Map();

        // texte complet conservé pour la recherche par sous-chaîne (ex. "ign" dans "planignv2")
        this._searchTexts = new Map(Array.from(texts, ([key, entry]) => {
            return [key, this._normalizeSearchText(Object.values(entry).join(" "))];
        }));
    }

    /**
     * Retourne les mots contenant une séquence contiguë composée des mêmes lettres que le terme, quel que soit leur ordre.
     * Met le résultat en cache pour réutiliser cette liste lors des recherches suivantes avec le même terme.
     * @param {String} term - Mot saisi (normalisé).
     * @returns {Array<String>} Mots proches.
     * @private
     */
    _expandFuzzyTerm (term) {
        if (this._searchFuzzyCache.has(term)) {
            return this._searchFuzzyCache.get(term);
        }
        const words = [];
        for (const word of this._searchVocabulary) {
            if (matchesAnagramSequence(term, word)) {
                words.push(word);
            }
        }
        this._searchFuzzyCache.set(term, words);
        return words;
    }

    /**
     * Recherche les couches correspondant à la saisie.
     * - Chaque mot saisi doit être trouvé (ET entre les termes)
     * - Pour chaque terme, on recherche :
     *   - en début de mot, sur tous les critères,
     *   - ou avec une faute de frappe (termes de 5 lettres ou plus), sur les champs tolérants (fuzzy fields),
     *     ex. "marseile" ou "pariss",
     *   - ou avec les mêmes lettres réordonnées dans une séquence de lettres, sur les champs tolérants (fuzzy fields),
     *   - ou par sous-chaîne, sur tous les critères (ex. "ign" dans "planignv2", "photo" dans "orthophoto").
     * - Les nombres doivent correspondre exactement (ex. 25 ≠ 250).
     * @param {String} value - Saisie utilisateur.
     * @returns {Map<String, Number>} Score par clef de couche.
     * @private
     */
    _searchLayers (value) {
        const scores = new Map();
        const query = this._normalizeSearchText(value);
        if (!this._searchIndex || !query) {
            return scores;
        }
        const criteria = this.options.search.criteria;
        const fuzzyFields = this._searchFuzzyFields;

        // poids des champs pour correspondance exacte
        const boost = Object.fromEntries(Object.entries(this.options.search.boost || {})
            .filter(([field]) => criteria.includes(field)));
        // poids des champs pour correspondance approchée (fuzzy) = on divise par 2
        const fuzzyBoost = Object.fromEntries(fuzzyFields.map(field => [field, (boost[field] || 1) * 0.5]));

        // une requête par terme saisi, chacune combinant (OU) plusieurs façons de le trouver
        const queries = query.split(" ").map((term) => {
            const isNumber = /^\d+$/.test(term);

            // correspondance exacte, ou en début de mot (prefix activé explicitement, sauf pour les nombres)
            const subqueries = [{ queries : [term], fields : criteria, prefix : !isNumber }];

            // correspondances approchées, sur les champs tolérants uniquement :
            // - une faute de frappe (insertion, suppression ou substitution), à partir de 5 lettres,
            //   ex. "marseile" ou "pariss" (MiniSearch compte une inversion de lettres comme 2 fautes),
            // - les mêmes lettres dans un autre ordre, à partir de 4 lettres, ex. "prais"
            if (!isNumber && fuzzyFields.length) {
                const approximate = [
                    ...(term.length >= 5 ? [{ queries : [term], fuzzy : 1 }] : []),
                    ...(term.length >= 4 ? this._expandFuzzyTerm(term) : [])
                ];
                if (approximate.length) {
                    subqueries.push({ combineWith : "OR", queries : approximate, fields : fuzzyFields, boost : fuzzyBoost });
                }
            }
            return { combineWith : "OR", queries : subqueries };
        });

        // exécution de la recherche : chaque terme saisi doit être trouvé (ET)
        // pondération de la pertinence par l'importance de la couche (priority)
        const priorityBoost = this.options.search.priorityBoost;
        const boostDocument = (key) => getPriorityBoost(this.layersList[key], priorityBoost);
        const results = this._searchIndex.search({ combineWith : "AND", queries : queries }, { boost : boost, boostDocument : boostDocument });
        for (const result of results) {
            scores.set(result.id, result.score);
        }

        // la recherche par sous-chaîne d'origine reste valable (sans score)
        for (const [key, text] of this._searchTexts) {
            if (!scores.has(key) && text.includes(query)) {
                scores.set(key, 0);
            }
        }
        return scores;
    }

    /**
     * Regroupe toutes les représentations HTML d'une couche par clé "name:service".
     * Une couche peut apparaître dans plusieurs catégories et, en mode on-demand,
     * dans le fragment stocké ainsi que dans sa copie affichée.
     * Le filtrage doit mettre à jour toutes ces représentations pour conserver
     * un affichage cohérent, y compris lors de la réouverture d'une section.
     * L'index est reconstruit à chaque recherche pour intégrer les copies montées
     * ou supprimées ; les références des fragments sont mises en cache.
     * Cela évite de rechercher chaque couche dans chaque catégorie et fragment.
     * @returns {Map<String, Array<HTMLElement>>} Éléments regroupés par nom de couche et service.
     * @private
     */
    _indexSearchElements () {
        const elements = new Map();
        const readElements = (root) => Array.from(root.querySelectorAll("[data-layeritem] input[data-layer]"), (input) => {
            return [input.dataset.layer, input.closest("[data-layeritem]")];
        });
        const addElements = (entries) => {
            for (const [key, element] of entries) {
                if (!elements.has(key)) {
                    elements.set(key, []);
                }
                elements.get(key).push(element);
            }
        };
        addElements(readElements(this.contentCatalogContainer));
        if (this.options.optimisation === "on-demand") {
            this._searchFragmentIndex = this._searchFragmentIndex || new WeakMap();
            for (const data of Object.values(this.dataOnDemand)) {
                const fragments = typeof data.querySelectorAll === "function" ? [data] : Object.values(data);
                for (const fragment of fragments) {
                    if (!this._searchFragmentIndex.has(fragment)) {
                        this._searchFragmentIndex.set(fragment, readElements(fragment));
                    }
                    addElements(this._searchFragmentIndex.get(fragment));
                }
            }
        }
        return elements;
    }

    /**
     * Réordonne les couches de chaque liste (catégorie ou section) :
     * par pertinence pendant une recherche, puis par importance (priority) en cas d'égalité,
     * sinon dans l'ordre initial (attribut data-index).
     * Seules les couches sont déplacées : l'ordre des sections n'est pas modifié.
     * En mode on-demand, les fragments stockés sont aussi triés, pour qu'une section
     * ouverte après la recherche soit déjà ordonnée.
     * Le mode clusterize n'est pas trié.
     * @param {Map<String, Array<HTMLElement>>} elements - Éléments HTML des couches indexés par "name:service".
     * @param {Map<String, Number>|null} scores - Score par clé "name:service", ou null pour l'ordre initial.
     * @param {Map<String, Number>|null} [ranks] - Rang d'importance (priority) par clé "name:service".
     * @private
     */
    _sortSearchElements (elements, scores, ranks) {
        if (this.options.optimisation === "clusterize") {
            return;
        }

        // score de chaque élément et listes parentes concernées (DOM affiché ou fragment on-demand)
        const elementScores = new Map();
        const elementRanks = new Map();
        const parents = new Set();
        for (const [key, list] of elements) {
            const score = scores && scores.has(key) ? scores.get(key) : -1;
            const rank = scores && ranks && ranks.has(key) ? ranks.get(key) : Infinity;
            for (const element of list) {
                elementScores.set(element, score);
                elementRanks.set(element, rank);
                if (element.parentNode) {
                    parents.add(element.parentNode);
                }
            }
        }

        // tri par score décroissant, puis importance, puis ordre initial en cas d'égalité
        const initial = (element) => Number(element.dataset.index) || 0;
        const entry = (element) => ({ score : elementScores.get(element), rank : elementRanks.get(element), index : initial(element) });
        const compare = (a, b) => compareSearchResults(entry(a), entry(b));
        for (const parent of parents) {
            const items = Array.from(parent.children).filter(child => elementScores.has(child));
            const sorted = [...items].sort(compare);
            // si l'ordre est déjà correct, on ne fait rien
            if (!sorted.some((item, i) => item !== items[i])) {
                continue;
            }
            // Principe: on ne déplace que les éléments hors de la plus longue suite déjà bien ordonnée
            // (plus longue sous-séquence croissante des positions actuelles, dans l'ordre cible)
            // position actuelle de chaque élément dans le DOM
            const position = new Map(items.map((item, i) => [item, i]));
            const tails = []; // tails[k] = indice (dans sorted) de la fin de la meilleure suite de longueur k+1
            const previous = new Array(sorted.length); // indice du précédent élément dans la sous-séquence croissante optimale se terminant à i
            // recherche de la plus longue sous-séquence croissante des positions actuelles
            for (let i = 0; i < sorted.length; i++) {
                const current = position.get(sorted[i]);
                let low = 0;
                let high = tails.length;
                while (low < high) {
                    const mid = Math.floor((low + high) / 2);
                    if (position.get(sorted[tails[mid]]) < current) {
                        low = mid + 1;
                    } else {
                        high = mid;
                    }
                }
                previous[i] = low > 0 ? tails[low - 1] : -1;
                tails[low] = i;
            }
            // reconstruction de la plus longue sous-séquence croissante à partir des indices précédents
            const kept = new Set();
            for (let i = tails[tails.length - 1]; i !== undefined && i !== -1; i = previous[i]) {
                kept.add(sorted[i]);
            }
            // parcours inverse : chaque élément déplacé est inséré devant son successeur déjà en place
            let next = null;
            for (let i = sorted.length - 1; i >= 0; i--) {
                if (!kept.has(sorted[i])) {
                    parent.insertBefore(sorted[i], next);
                }
                next = sorted[i];
            }
        }
    }

    /**
     * Filtre les couches selon la saisie, puis les ordonne par pertinence
     * dans chaque liste (catégorie ou section).
     *
     * @param {*} value - value
     * @private
     */
    setFilteredLayersList (value) {
        // on rend invisible les couches qui ne respecte pas la valeur 
        // selon le critère de recherche
        
        const empty = this._normalizeSearchText(value) === "";
        const matches = empty ? null : this._searchLayers(value);
        const elements = this._indexSearchElements();
        // scores indexés par "name:service", la clé utilisée dans le DOM
        const scores = empty ? null : new Map();
        const ranks = empty ? null : new Map();
        for (const key in this.layersList) {
            if (Object.prototype.hasOwnProperty.call(this.layersList, key)) {
                const layer = this.layersList[key];
                layer.hidden = !empty && !matches.has(layer.key);
                if (!layer.hidden && scores) {
                    scores.set(`${layer.name}:${layer.service}`, matches.get(layer.key));
                    ranks.set(`${layer.name}:${layer.service}`, getPriorityRank(layer));
                }
                // on met à jour pour chaque couche la visibilité
                this.updateVisibilityFilteredLayers(layer.name, layer.service, layer.hidden, elements);
            }
        }
        // on ordonne les couches par pertinence (ordre initial si la saisie est vide)
        this._sortSearchElements(elements, scores, ranks);
        // on rend invisible les sections qui ne possède plus de couches visibles
        this.updateVisibilityFilteredSections();
    }

    /**
     * Update DOM layer visibility
     *
     * @param {*} name - ...
     * @param {*} service  - ...
     * @param {*} hidden  - ...
     * @param {Map<string, Array<HTMLElement>>} [elements] - Éléments HTML des couches indexés.
     * @private
     */
    updateVisibilityFilteredLayers (name, service, hidden, elements) {
        const index = elements || this._indexSearchElements();
        for (const container of index.get(`${name}:${service}`) || []) {
            for (const className of ["gpf-hidden", "GPelementHidden"]) {
                if (container.classList.contains(className) !== hidden) {
                    container.classList.toggle(className, hidden);
                }
            }
        }
    }

    /**
     * Update DOM sections visibility if no layers are visible
     *
     * @private
     */
    updateVisibilityFilteredSections () {
        // il faut savoir si les couches d'une section sont toutes à hidden
        // si oui, on cache la section
        // si non, on met à jour le compteur des couches visibles

        // ID d'une section : section-${categoryId}-${id}
        // avec id = this.generateID(title) où title est le titre de la section
        // le title d'une section est disponible pour une category qui possède des sections

        const countLayersInSection = (categoryId, sectionId) => {
            var count = 0;
            // en mode on-demand, on doit chercher dans le fragment
            if (this.options.optimisation === "on-demand") {
                var fragment = this.dataOnDemand[categoryId] && this.dataOnDemand[categoryId][sectionId];
                if (fragment) {
                    count = fragment.querySelectorAll(".fr-fieldset__element:not(.gpf-hidden):not(.GPelementHidden)").length;
                }
            } else {
                var container = document.getElementById(sectionId);
                if (container) {
                    count = container.querySelectorAll(".fr-fieldset__element:not(.gpf-hidden):not(.GPelementHidden)").length;
                }
            }
            return count;
        };

        for (let i = 0; i < this.categories.length; i++) {
            const category = this.categories[i];
            if (category.items) {
                for (let j = 0; j < category.items.length; j++) {
                    const subcategory = category.items[j];
                    // sous categorie ayant des sections
                    if (subcategory.section) {
                        for (let k = 0; k < subcategory.sections.length; k++) {
                            const section = subcategory.sections[k];
                            var container = document.getElementById(`section-${subcategory.id}-${this.generateID(section)}`);
                            if (container) {
                                var id = `section-accordion-${subcategory.id}-${this.generateID(section)}`;
                                var count = countLayersInSection(subcategory.id, id);
                                var countDom = document.getElementById(`section-count-${subcategory.id}-${this.generateID(section)}`);
                                if (count === 0) {
                                    container.classList.add("gpf-hidden");
                                    container.classList.add("GPelementHidden");
                                    // inutile ?
                                    if (countDom) {
                                        countDom.textContent = count;
                                    }
                                } else {
                                    if (countDom) {
                                        countDom.textContent = count;
                                    }
                                    container.classList.remove("gpf-hidden");
                                    container.classList.remove("GPelementHidden");
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    // ################################################################### //
    // ######################## event dom ################################ //
    // ################################################################### //

    /**
     * ...
     * @param {Event} e - ...
     * @private
     */
    onShowCatalogClick (e) {
        var opened = e.target.ariaPressed;
        if (opened === "true") {
            this.onPanelOpen();
        }
        this.collapsed = !(opened === "true");
        this.dispatchEvent("change:collapsed");
        
        logger.trace(e);
    }

    /**
     * ...
     * @param {Event} e - ...
     * @private
     */
    onCloseCatalogClick (e) {
        logger.trace(e);
    }

    /**
     * ...
     * @param {Event} e - ...
     * @param {String} categoryId - ...
     * @private
     */
    onSelectCatalogTabClick (e, categoryId) {
        logger.trace(e);
        
        var categories = []; // remise à plat des catégories / sous-categories
        this.categories.forEach((category) => {
            if (category.items) {
                for (let i = 0; i < category.items.length; i++) {
                    const element = category.items[i];
                    categories.push(element);
                }
            } else {
                categories.push(category);
            }
        });

        var prevcontainer = document.getElementById(`checkboxes-${this.categoryId}`);
        if (prevcontainer) {
            // on supprime le contenu du DOM de l'ancienne catégorie
            var oldCategory = categories.find(cat => cat.id == this.categoryId); // non strict !
            if (this.options.optimisation === "on-demand" && !oldCategory.section) {
                prevcontainer.innerHTML = "";
            }
        }
        // Une sous-catégorie unique est directement active dans son onglet.
        var selectedCategory = this.categories.find(cat => cat.id == categoryId); // non strict !
        var contentCategoryId = selectedCategory && selectedCategory.items && selectedCategory.items.length === 1
            ? selectedCategory.items[0].id : categoryId;
        // sauvegarde de la categorie courrante
        this.categoryId = contentCategoryId;

        var category = categories.find(cat => cat.id == contentCategoryId); // non strict !

        // fonction de clonage d'un DocumentFragment
        const cloneFragment = (fragment) => {
            const clone = document.createDocumentFragment();
            fragment.childNodes.forEach(node => {
                clone.appendChild(node.cloneNode(true));
            });
            return clone;
        };

        var selected = (e.target.ariaSelected === "true");
        var container = document.getElementById(`checkboxes-${contentCategoryId}`);

        // par defaut, sans optimisation, le contenu est déjà dans le DOM...
        if (container && container.children.length === 0) {
            // on charge le contenu à la demande
            if (this.options.optimisation === "on-demand") {
                if (selected) {
                    // on ajoute le fragment dans le DOM
                    var fragment = this.dataOnDemand[category.id];
                    if (fragment) {
                        container.appendChild(cloneFragment(fragment));
                        this._updateListenersLayersDOM(container, category.id);
                        this.checkLayersOnMap();
                    }
                }
            }
            // TODO 
            // on clusterise le contenu
            if (category.cluster && this.options.optimisation === "clusterize") {}
        }
        
        // INFO
        // on affiche la barre de recherche spécifique
        // si l'option search=true est activée pour la categorie courante
        // on recherche les couches dans la catégorie courante uniquement !
        var searchSpecific = document.getElementById("catalog-container-search-specific");
        if (searchSpecific) {
            var o = this.categories.find(c => c.id == categoryId); // non strict !
            if (o && o.search) {
                searchSpecific.classList.remove("gpf-hidden", "GPelementHidden");
                searchSpecific.classList.add("fr-tabs__panel--selected");
            } else {
                searchSpecific.classList.add("gpf-hidden", "GPelementHidden");
                searchSpecific.classList.remove("fr-tabs__panel--selected");
            }
        }
        // INFO
        // dés que l'on change de categorie,
        // on remet à zéro l'outil de recherche specifique
        // et la liste des couches pour afficher 
        // toutes les couches de la catégorie
        var inputSpecific = document.getElementById("catalog-input-search-specific");
        if (inputSpecific) {
            if (inputSpecific.value !== "") {
                inputSpecific.value = "";
                this.setFilteredLayersList("");
            }
        }

        // INFO
        // sur la recherche globale, on applique le filtre de recherche
        // sur le mode on-demand car les données sont chargées à la volée
        var inputGlobal = document.getElementById("catalog-input-search-global");
        if (inputGlobal) {
            if (this.options.optimisation === "on-demand") {
                if (inputGlobal.value !== "") {
                    this.setFilteredLayersList(inputGlobal.value);
                }
            }            
        }
    }

    /**
     * ...
     * @param {Event} e - ...
     * @private
     */
    onSelectCatalogEntryClick (e) {
        logger.trace(e);
        // appel gestionnaire d'evenement pour traitement :
        // - ajout ou pas de la couche à la carte
        // - envoi d'un evenement avec la conf tech

        var ds = e.target.dataset.layer;
        var name = ds.substring(0, ds.lastIndexOf(":"));
        var service = ds.substring(ds.lastIndexOf(":") + 1);
        var layer = {}; // TODO fournir la conf tech

        if (e.target.checked) {
            if (this.options.addToMap) {
                layer = this.addLayer(name, service);
            }
            /**
             * event triggered when layer is added
             */
            this.dispatchEvent({
                type : this.ADD_CATALOG_LAYER_EVENT,
                name : name,
                service : service,
                layer : layer
            });
        } else {
            if (this.options.addToMap) {
                layer = this.removeLayer(name, service);
            }
            /**
             * event triggered when layer is removed
             */
            this.dispatchEvent({
                type : this.REMOVE_CATALOG_LAYER_EVENT,
                name : name,
                service : service,
                layer : layer
            });
        }
    }

    /**
     * ...
     * @param {Event} e - ...
     * @private
     */
    onToggleCatalogMoreLearnClick (e) {
        logger.trace(e);
    }

    /**
     * ...
     * @param {Event} e - ...
     * @param {String} categoryId - ...
     * @param {String} sectionId - ...
     * @private
     */
    onToggleCatalogSectionClick (e, categoryId, sectionId) {
        logger.trace(e);

        var categories = []; // remise à plat des catégories / sous-categories
        this.categories.forEach((category) => {
            if (category.items) {
                for (let i = 0; i < category.items.length; i++) {
                    const element = category.items[i];
                    categories.push(element);
                }
            } else {
                categories.push(category);
            }
        });
        var category = categories.find(cat => cat.id == categoryId); // non strict !

        var opened = (e.target.ariaExpanded === "true");
        this._updateCatalogSectionContent(category, sectionId, opened);
    }

    /**
     * Charge ou libère le contenu d'une section dans les modes optimisés.
     * @param {SubCategories} category - Sous-catégorie de la section.
     * @param {String} sectionId - Identifiant du contenu de la section.
     * @param {Boolean} opened - État de la section.
     * @private
     */
    _updateCatalogSectionContent (category, sectionId, opened) {
        const cloneFragment = (fragment) => {
            const clone = document.createDocumentFragment();
            fragment.childNodes.forEach(node => {
                clone.appendChild(node.cloneNode(true));
            });
            return clone;
        };
        var container = document.getElementById(sectionId);
        // par defaut, sans optimisation, le contenu est déjà dans le DOM...
        if (container) {
            // on charge le contenu à la demande
            if (this.options.optimisation === "on-demand") {
                if (opened) {
                    // on ajoute le fragment dans le DOM
                    var fragment = this.dataOnDemand[category.id][sectionId];
                    if (fragment) {
                        container.appendChild(cloneFragment(fragment));
                        this._updateListenersLayersDOM(container, category.id);
                        this.checkLayersOnMap();
                    }
                } else {
                    // on supprime le contenu du DOM
                    container.innerHTML = "";
                }
            }
            // on clusterise le contenu
            if (category.cluster && !category.sectionsOpen && this.options.optimisation === "clusterize") {
                if (opened) {
                    // on crée une instance clusterize si besoin ou on réactive le clusterize existant
                    if (this.clusterizeRef[category.id] && this.clusterizeRef[category.id][sectionId] && this.clusterizeRef[category.id][sectionId].destroyed) {
                        this.clusterizeRef[category.id][sectionId].refresh(true);
                    } else {
                        // on crée le clusterize
                        var rows = this.clusterizeSections[category.id][sectionId];
                        if (!this.clusterizeRef[category.id]) {
                            this.clusterizeRef[category.id] = {};
                        }
                        this.clusterizeRef[category.id][sectionId] = new Clusterize({
                            scrollId : container.parentElement.id,
                            contentId : sectionId,
                            rows : rows,
                            rows_in_block : category.clusterOptions.rows_in_block,
                            blocks_in_cluster : category.clusterOptions.blocks_in_cluster,
                            callbacks : {
                                clusterChanged : () => {
                                    logger.trace("cluster changed");
                                    this._updateListenersLayersDOM(container, category.id);
                                    this.checkLayersOnMap();
                                }
                            }
                        });
                    }
                } else {
                    // on désactive le clusterize
                    if (this.clusterizeRef[category.id] && this.clusterizeRef[category.id][sectionId] && !this.clusterizeRef[category.id][sectionId].destroyed) {
                        this.clusterizeRef[category.id][sectionId].destroy(true);
                    }
                }
            }
        }
    }

    /**
     * ...
     * @param {Event} e - ...
     * @param {String} categoryId - ...
     * @private
     */
    onToggleCatalogRadioChange (e, categoryId) {
        logger.trace(e, categoryId);

        var categories = []; // remise à plat des catégories / sous-categories
        this.categories.forEach((category) => {
            if (category.items) {
                for (let i = 0; i < category.items.length; i++) {
                    const element = category.items[i];
                    categories.push(element);
                }
            } else {
                categories.push(category);
            }
        });
        var category = categories.find(cat => cat.id == categoryId); // non strict !

        var prevcontainer = document.getElementById(`checkboxes-${this.categoryId}`);
        if (prevcontainer && !category.section) {
            // on supprime le contenu du DOM de l'ancienne catégorie
            // sauf si la categorie contient des sections
            if (this.options.optimisation === "on-demand") {
                prevcontainer.innerHTML = "";
            }
        }

        // sauvegarde de la categorie courrante
        this.categoryId = categoryId;

        // fonction de clonage d'un DocumentFragment
        const cloneFragment = (fragment) => {
            const clone = document.createDocumentFragment();
            fragment.childNodes.forEach(node => {
                clone.appendChild(node.cloneNode(true));
            });
            return clone;
        };

        var container = document.getElementById(`checkboxes-${categoryId}`);

        // par defaut, sans optimisation, le contenu est déjà dans le DOM...
        if (container && container.children.length === 0) {
            // on charge le contenu à la demande
            if (this.options.optimisation === "on-demand") {
                if (e.target.checked) {
                    // on ajoute le fragment dans le DOM
                    var fragment = this.dataOnDemand[category.id];
                    if (fragment) {
                        container.appendChild(cloneFragment(fragment));
                        this._updateListenersLayersDOM(container, category.id);
                        this.checkLayersOnMap();
                    }
                }
            }
            // TODO 
            // on clusterise le contenu
            if (category.cluster && this.options.optimisation === "clusterize") {}
        }
    }

    /**
     * ...
     * @param {Event} e - ...
     * @private
     */
    onSearchGlobalCatalogButtonClick (e) {
        // INFO
        // la saisie du critère de recherche doit filtrer la liste des couches 
        // dans tous les onglets.
        // on masque les entrées non conforme
        // - en ajoutant la classe 'gpf-hidden' dans le DOM
        // - en sauvegardant l'état avec la property 'hidden:true'
        var value = e.target.value;
        this.setFilteredLayersList(value);
    }

    /**
     * ...
     * @param {Event} e - ...
     * @private
     */
    onSearchGlobalCatalogInputChange (e) {
        clearTimeout(this._searchTimeout);
        this._searchTimeout = setTimeout(() => {
            this.onSearchGlobalCatalogButtonClick(e);
        }, 200); // 200ms de délai
    }

    /**
     * ...
     * @param {Event} e - ...
     * @private
     */
    onSearchGlobalCatalogButtonResetClick (e) {
        this.resetFilteredLayersList();
        this.updateVisibilityFilteredSections();
    }

    /**
     * ...
     * @param {Event} e - ...
     * @private
     */
    onSearchSpecificCatalogButtonClick (e) {
        // INFO
        // la saisie du critère de recherche doit filtrer la liste des couches affichée
        // dans l'onglet courant.
        // on masque les entrées non conforme
        // - en ajoutant la classe 'gpf-hidden' dans le DOM
        // - en sauvegardant l'état avec la property 'hidden:true'
        var value = e.target.value;
        this.setFilteredLayersList(value);
    }

    /**
     * ...
     * @param {Event} e - ...
     * @private
     */
    onSearchSpecificCatalogInputChange (e) {
        clearTimeout(this._searchTimeout);
        this._searchTimeout = setTimeout(() => {
            this.onSearchSpecificCatalogButtonClick(e);
        }, 200); // 200ms de délai
    }

    onSearchSpecificCatalogButtonResetClick (e) {
        this.resetFilteredLayersList();
        this.updateVisibilityFilteredSections();
    }

};

// on récupère les méthodes de la classe DOM
Object.assign(Catalog.prototype, PanelDOM);
Object.assign(Catalog.prototype, CatalogDOM);
Object.assign(Catalog.prototype, Widget);

export default Catalog;

// Expose Export as ol.control.Catalog (for a build bundle)
if (window.ol && window.ol.control) {
    window.ol.control.Catalog = Catalog;
}
