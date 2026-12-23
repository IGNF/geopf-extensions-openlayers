// import CSS
import "../../CSS/Controls/Territories/GPFterritories.css";

// import OpenLayers
import Control from "../Control";
import Widget from "../Widget";
import Map from "ol/Map";
import { 
    transformExtent as olTransformExtentProj,
    transform as olTransformProj
} from "ol/proj";

// import local
import Utils from "../../Utils/Helper";
import SelectorID from "../../Utils/SelectorID";
import Logger from "../../Utils/LoggerByDefault";
import Draggable from "../../Utils/Draggable";
import { sanitizeHtml } from "../../Utils/Sanitize";
import checkDsfr from "../Utils/CheckDsfr";

import TerritoriesJson from "./Territories.json";

// DOM
import TerritoriesDOM from "./TerritoriesDOM";
import PanelDOM from "../PanelDOM";

let logger = Logger.getLogger("territories");

/**
 * @typedef {Object} TerritoriesOptions
 * @property {boolean} [collapsed=true] - Définit si le widget est replié au chargement.
 * @property {boolean} [draggable=false] - Permet de déplacer le panneau du widget.
 * @property {boolean} [panel=true] - Affiche un en-tête (header) dans le panneau.
 * @property {boolean} [auto=false] - Charge automatiquement la liste par défaut des territoires.
 * @property {boolean} [thumbnail=false] - Affiche une imagette pour chaque territoire.
 * @property {boolean} [reduce=false] - Affiche les tuiles en mode réduit (nom uniquement).
 * @property {number} [tiles=3] - Nombre de tuiles affichées (0 = toutes).
 * @property {Array<Territory>} [territories=[]] - Liste personnalisée des territoires à afficher.
 * @property {Object} [upload] - Options pour l’import de configuration.
 * @property {boolean} [upload.active=false] - Active le menu d’import de fichier.
 * @property {string} [upload.title="Ajouter un fichier de configuration"] - Titre du menu d’import.
 * @property {string} [upload.description=""] - Description du menu d’import.
 * @property {Object} [view] - Options pour la configuration des vues.
 * @property {boolean} [view.active=false] - Active le menu de gestion des vues.
 * @property {string} [view.title="Modifier les territoires"] - Titre du menu de gestion des vues.
 * @property {string} [view.description=""] - Description du menu de gestion des vues.
 * @property {string} [title="Sélectionner un territoire"] - Titre affiché dans le panneau.
 * @property {string} [position] - Position CSS du widget sur la carte.
 * @property {boolean} [gutter] - Ajoute ou retire l’espace autour du panneau.
 * @property {string|number} [id] - Identifiant unique du widget.
 */

/**
 * @typedef {Object} Territory
 * @property {string} id - IdenObjecttifiant unique du territoire (ex: FRA, MTQ, GLP, ...).
 * @property {string} title - Titre du territoire.
 * @property {string} description - Description du territoire.
 * @property {Array<number>} bbox - Bbox du territoire au format [minx, miny, maxx, maxy] en EPSG:4326.
 * @property {Array<number>} [point] - Point central du territoire au format [lon, lat] en EPSG:4326.
 * @property {number} [zoom] - Niveau de zoom à appliquer lors de la sélection du territoire.
 * @property {string} [thumbnail] - URL ou data URI de la vignette du territoire (format image tel que PNG, JPEG, SVG).
 * @property {string} [icon] - URL, data URI ou classe CSS DSFR de l’icône du territoire (format vectoriel SVG).
 */

/**Object
 * @classdesc
 *
 * Territories map widget
 *
 * @alias ol.control.Territories
 * @module Territories
*/
class Territories extends Control {
    
    /**
     * @constructor
     * @param {TerritoriesOptions} options - options for function call.
     *
     * @fires territories:loaded
     * @fires territories:change
     * @fires territories:add
     * @fires territories:remove
     * @fires territories:reset
     * @fires territories:order
     * @public
     * @example
     * var territories = new ol.control.Territories({
     *   collapsed: true,
     *   panel: true,
     *   auto: true
     * });
     * map.addControl(territories);
     *
     * or/and
     *
     * var territories = new ol.control.Territories({});
     * territories.setTerritory({id: "MTQ", title: "Martinique", description: "", bbox: [], thumbnail: "data:image/png;base64,..."});
     * territories.setTerritory({id: "GLP", title: "Guadeloupe", description: "", bbox: [], thumbnail: "http://..."});
     * map.addControl(territories);
     * territories.on("territories:loaded", (e) => { console.log(e.data); });
     * territories.on("territories:add", (e) => { console.log(e); });
     * territories.on("territories:remove", (e) => { console.log(e); });
     * territories.on("territories:reset", (e) => { console.log(e); });
     * territories.on("territories:order", (e) => { console.log(e); });
     */
    constructor (options) {
        options = options || {};

        // call ol.control.Control constructor
        super(options);

        if (!(this instanceof Territories)) {
            throw new TypeError("ERROR CLASS_CONSTRUCTOR");
        }
        /**
         * Nom de la classe (heritage)
         * @private
         */
        this.CLASSNAME = "Territories";
        // initialisation du composant
        this.initialize(options);

        // Territories main DOM container
        this.container = this.initContainer();

        // ajout du container
        (this.element) ? this.element.appendChild(this.container) : this.element = this.container;

        return this;
    }

    // ################################################################### //
    // ##################### public methods ############################## //
    // ################################################################### //

    /**
     * Overwrite OpenLayers setMap method
     *
     * @param {Map} map - Map.
     */
    setMap (map) {
        if (map) {
            // mode "draggable"
            if (this.draggable) {
                Draggable.dragElement(
                    this.panelTerritoriesContainer,
                    this.panelTerritoriesHeaderContainer,
                    map.getTargetElement()
                );
            }
            // mode "collapsed"
            if (!this.collapsed) {
                this.buttonTerritoriesShow.setAttribute("aria-pressed", true);
            }

            // Ajout des territoires par defaut ou customisés
            var territories = (this.auto) ? TerritoriesJson : this.options.territories;
            for (const territory of territories) {
                this.setTerritory(territory);
            }
        } else {
            // some stuff when remove widget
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

        // draggable des vues
        var self = this;
        this.createDraggableElement(
            self.element.querySelector("#gpf-territories-views-listview-entries-id"),
            self
        );

        /**
         * event triggered when a territory is loaded
         *
         * @event territories:loaded
         * @defaultValue "territories:loaded"
         * @group Events
         * @property {Object} type - event
         * @property {Object} target - instance Territories
         * @example
         * Territories.on("territories:loaded", function (e) {
         *   console.log(e);
         * })
         */
        this.dispatchEvent({
            type : "territories:loaded"
        });
    }

    // ################################################################### //
    // ################### getters / setters ############################# //
    // ################################################################### //

    /**
     * Get all territories
     * @returns {Array<Territory>} - list of territories
     */
    getTerritories () {
        return this.territories.map(t => t.data);
    }
    
    /**
     * Find a territory by its ID
     * @param {String} id - territory ID
     * @returns {Territory|null} - territory or null if not found
     */
    findTerritoryById (id) {
        var found = this.territories.find(e => e.data.id === id);
        return found ? found.data : null;
    }

    /**
     * Validate a territory object
     * @param {Territory} territory - territory to validate
     * @returns {Territory|null} - validated territory or null if invalid
     */
    validateTerritory (territory) {
        if (!territory || territory.id === undefined || territory.id === null || territory.id === "") {
            logger.error("Invalid territory object. Must have a non-empty id.");
            return null;
        }

        const title = String(territory.title ?? "");
        const hasBbox = territory.bbox !== undefined && territory.bbox !== null;
        const hasPoint = territory.point !== undefined && territory.point !== null;

        if (!title || (!hasBbox && !hasPoint)) {
            logger.error("Invalid territory object. Must have title and bbox or point.");
            return null;
        }

        if (hasBbox) {
            const bbox = territory.bbox;
            if (!Array.isArray(bbox) || bbox.length !== 4 || bbox.some(n => typeof n !== "number" || Number.isNaN(n))) {
                logger.error("Invalid territory bbox. Must be an array of 4 numbers in EPSG:4326.");
                return null;
            }
        }

        if (hasPoint) {
            const point = territory.point;
            if (!Array.isArray(point) || point.length !== 2 || point.some(n => typeof n !== "number" || Number.isNaN(n))) {
                logger.error("Invalid territory point. Must be an array of 2 numbers in EPSG:4326.");
                return null;
            }
        }

        // on valide chaque entrée
        var validatedTerritory = {};
        // options obligatoires
        validatedTerritory.id = String(territory.id);
        validatedTerritory.title = sanitizeHtml(title, { strict : true });
        // options facultatives
        validatedTerritory.description = sanitizeHtml(String(territory.description ?? ""), { strict : true });
        validatedTerritory.bbox = hasBbox ? territory.bbox : null;
        validatedTerritory.point = hasPoint ? territory.point : null;
        validatedTerritory.zoom = (typeof territory.zoom === "number" && !Number.isNaN(territory.zoom)) ? territory.zoom : null;
        validatedTerritory.thumbnail = sanitizeHtml(String(territory.thumbnail ?? ""), { strict : true });
        validatedTerritory.icon = sanitizeHtml(String(territory.icon ?? ""), { strict : true });

        return validatedTerritory;
    }

    /**
     * Add a territory
     *
     * @param {Territory} territory  - territory
     * @param {Boolean} [isAdded=false] - specify if territory is added manually with "Add view" button
     * @returns {Boolean} - true|false
     * @public
     * @example
     * territories.setTerritory ({
     *  id: "MTQ",
     *  title: "Martinique",
     *  description: "",
     *  bbox: [minx, miny, maxx, maxy],
     *  thumbnail: "data:image/png;base64,..."
     * });
     */
    setTerritory (territory, isAdded = false) {
        territory = this.validateTerritory(territory);
        if (!territory) {
            return false;
        }
        // Test if a territory already exist
        var founded = this.territories.some(e => e.data.id === territory.id);
        if (!founded) {
            var entry = this._createTerritoryEntry(territory);
            var view = this._createTerritoryView(territory);
            if (entry && view) {
                this.panelTerritoriesEntriesContainer.appendChild(entry);
                this.panelTerritoriesViewsContainer.appendChild(view);
                var count = this.element.querySelector("#gpf-territories-views-count-id");
                if (count) {
                    var nb = this.territories.filter(t => !t.isRemoved).length + 1;
                    count.innerText = nb;
                }
                this.territories.push({
                    isRemoved : false,
                    isAdded : isAdded,
                    data : territory,
                    initialIndex : this.territories.length,
                    domEntry : entry,
                    domView : view
                });
                return true;
            }
        }
        return false;
    }

    /**
     * Load a new configuration
     * 
     * @param {Array<Territory>} territories - file config
     */
    setTerritories (territories) {
        territories.forEach((territory) => {
            this.setTerritory(territory);
        });
    }

    /**
     * Remove a territory
     *
     * @param {String} territory - territory id (FRA, MTQ, ...)
     * @param {Boolean} [force=false] - force removal
     * @returns {Boolean} - true|false
     * @public
     * @example
     * territories.removeTerritory("MTQ"); // id du territoire
     */
    removeTerritory (territory, force = false) {
        var found = false;
        if (territory) {
            for (let i = 0; i < this.territories.length; i++) {
                const o = this.territories[i];
                if (o.data.id === territory.data.id) {
                    if (!force) {
                        // on ne le supprime pas de la liste des territoires
                        // mais on le masque uniquement
                        o.isRemoved = true;
                        o.domEntry.classList.add("gpf-hidden");
                        o.domView.style.display = "none";
                    } else {
                        // on le supprime de la liste des territoires
                        o.domEntry.remove();
                        o.domView.remove();
                        this.territories.splice(i, 1);
                    }
                    found = true;
                    var count = this.element.querySelector("#gpf-territories-views-count-id");
                    if (count) {
                        var nb = this.territories.filter(t => !t.isRemoved).length;
                        count.innerText = nb;
                    }
                    break;
                }
            }
        }
        return found;
    }

    /**
     * Remove all territories
     */
    removeTerritories () {
        for (const territory of this.territories) {
            territory.domEntry.remove();
            territory.domView.remove();
        }
        this.territories = [];
    }

    /**
     * Set collapse
     *
     * @param {Boolean} collapsed - true|false
     * @todo ...
     * @public
     */
    setCollapse (collapsed) {
        if (collapsed === undefined) {
            logger.log("[ERROR] Territory:setCollapsed - missing collapsed parameter");
            return;
        }
        if ((collapsed && this.collapsed) || (!collapsed && !this.collapsed)) {
            return;
        }
        if (collapsed) {
            this._panelBtnClose.click();
        } else {
            this.buttonTerritoriesShow.click();
        }
        this.collapsed = collapsed;
    }

    /**
     * Mode reduit des tuiles (uniquement le nom du territoire)
     *
     * @param {*} reduce - true|false
     * @public
     */
    setReduce (reduce) {
        if (reduce) {
            this.panelTerritoriesEntriesContainer.classList.add("tiles-reduce");
        } else {
            this.panelTerritoriesEntriesContainer.classList.remove("tiles-reduce");
        }
    }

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
     * Initialize Territories control (called by Territories constructor)
     *
     * @param {Object} options - constructor options
     * @private
     */
    initialize (options) {
        this.uid = options.id || SelectorID.generate();

        // set default options
        this.options = {
            collapsed : true,
            draggable : false,
            panel : true, // titre
            upload : {
                active : false,
                title : "Ajouter un fichier de configuration",
                description : ""
            }, // menu du upload
            view : {
                active : false,
                title : "Modifier les territoires",
                description : ""
            }, // menu du vues
            title : "Sélectionner un territoire",
            auto : false, // chargement auto des territoires par defaut
            thumbnail : false, // imagette des territoires
            reduce : false, // tuiles reduites par defaut
            tiles : 3, // nombre de tuiles affichables, 0 = toutes !
            territories : []
        };

        // merge with user options
        var uploadOpts = Utils.assign(this.options.upload, options.upload);
        Utils.assign(this.options, options);
        Utils.assign(this.options.upload, uploadOpts);

        /** 
         * @type {Boolean} 
         * specify if control is collapsed (true) or not (false) */
        this.collapsed = this.options.collapsed;

        /** 
         * @type {Boolean} 
         * specify if control is draggable (true) or not (false) 
         * */
        this.draggable = this.options.draggable;

        /** 
         * specify if we load the list of territories by default
         * @type {Boolean} */
        this.auto = this.options.auto;
        /**
         * list of object territories
         * @type {Array} 
         * @example
         * {
         *   isRemoved : { Boolean },
         *   isAdded : { Boolean },
         *   domView : { HTMLelment },
         *   domEntry : { HTMLelment },
         *   initialIndex : { Number }, // index d’origine
         *   data : {
         *     id: "MTQ",
         *     title: "Martinique",
         *     description: "", 
         *     bbox: [minx, miny, maxx, maxy], 
         *     thumbnail: "data:image/png;base64,..."
         *   }
         * }
         */
        this.territories = [];
        /** 
         * @type {Object} 
         * upload configuration */
        this.uploadConfig = null;

        /** 
         * @type {Boolean} 
         * specify if a list of object territories must be appended or replaced */
        this.append = false;

        /** @private */
        this.buttonTerritoriesShow = null;
        /** @private */
        this._panelBtnClose = null;
        /** @private */
        this.panelTerritoriesContainer = null;
        /** @private */
        this.panelTerritoriesHeaderContainer = null; // usefull for the dragNdrop
        /** @private */
        this.containerTerritoriesOptions = null;
        /** @private */
        this.panelTerritoriesEntriesContainer = null;
        /** @private */
        this.panelTerritoriesViewsContainer = null;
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

        var picto = this.buttonTerritoriesShow = this._createShowTerritoriesPictoElement();
        container.appendChild(picto);

        // panel
        var territoriesPanel = this.panelTerritoriesContainer = this._createTerritoriesPanelElement();
        territoriesPanel.classList.add("tiles-direction");
        territoriesPanel.classList.add("tiles-" + this.options.tiles);

        // header ?
        if (this.options.panel) {
            var territoriesPanelHeader = this.panelTerritoriesHeaderContainer = this._createPanelHeaderElement({
                icon : "ign-territories",
                title : "Sélecteur de territoires",
                btnClassForClose : "GPshowTerritoriesPicto",
            });
            // options
            if (this.options.upload && this.options.upload.active) {
                var territoriesPanelOptions = this.containerTerritoriesOptions = this._createTerritoriesPanelOptionsElement(this.options.upload.title, this.options.upload.description);
                territoriesPanelHeader.insertBefore(territoriesPanelOptions, territoriesPanelHeader._closeBtn);
                territoriesPanelHeader._closeBtn.classList.remove("fr-ml-auto");
            }
            territoriesPanel.appendChild(territoriesPanelHeader);
            this._panelBtnClose = territoriesPanelHeader._closeBtn;
        }
        
        var territoriesPanelDiv = this._createTerritoriesPanelDivElement();
        territoriesPanel.appendChild(territoriesPanelDiv);
        
        // menu views button
        var territoriesPanelMenuViewsDiv = this._createTerritoriesPanelMenuViewsDivElement(this.options.view.title, this.options.view.description);
        territoriesPanel.appendChild(territoriesPanelMenuViewsDiv);
        this.panelTerritoriesViewsContainer = territoriesPanelMenuViewsDiv.querySelector("#gpf-territories-views-listview-entries-id");
        if (this.options.view && !this.options.view.active) {
            // on masque le bouton
            territoriesPanelMenuViewsDiv.style.display = "none";
        }

        // INFO
        // Les territoires seront ajoutés dans ce conteneur
        // au moment de l'appel de la méthode setTerritory()
        // ou setTerritories() dans SetMap()

        // container for the custom code
        var territoriesEntriesDiv = this.panelTerritoriesEntriesContainer = this._createTerritoriesElement();
        territoriesEntriesDiv.classList.add("tiles-direction");
        territoriesEntriesDiv.classList.add("tiles-" + this.options.tiles);
        if (this.options.reduce) {
            territoriesEntriesDiv.classList.add("tiles-reduce");
        }
        if (this.options.thumbnail) {
            territoriesEntriesDiv.classList.add("tiles-thumbnail");
        } else {
            territoriesEntriesDiv.classList.add("tiles-icon");
        }
        territoriesPanel.appendChild(territoriesEntriesDiv);

        container.appendChild(territoriesPanel);

        logger.log(container);

        return container;
    }

    /**
     * Close panel option
     * @private
     */
    closePanelUpLoad () {
        // document.getElementById("gpf-territories-upload-container-id")
        if (!this.containerTerritoriesOptions) {
            return;
        }
        var button = this.containerTerritoriesOptions.children[0];
        if (button) {
            button.setAttribute("aria-expanded", "false");
        }
        var dialog = this.containerTerritoriesOptions.children[1];
        if (dialog) {
            dialog.classList.add("gpf-hidden");
            dialog.classList.remove("gpf-visible");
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
    onShowTerritoriesClick (e) {
        if (e.target.ariaPressed === "true") {
            this.onPanelOpen();
        }
        logger.trace(e);
        this.collapsed = !this.collapsed;
    }

    /**
     * ...
     * @param {Event} e - ...
     * @private
     */
    onCloseTerritoriesClick (e) {
        logger.trace(e);
    }

    /**
     * ...
     * @param {Event} e - ...
     * @param {*} id - ...
     * @private
     */
    onImageTerritoriesClick (e, id) {
        logger.trace(e, id);
        var territory = this.territories.find(e => e.data.id === id);
        if (territory) {
            var zoom = territory.data.zoom;
            var bbox = territory.data.bbox; // [left, bottom, right, top]
            var point = territory.data.point;
            if (bbox && !bbox.length) {
                return;
            }
            if (!point && !bbox) {
                return;
            }

            var map = this.getMap();
            var proj = map.getView().getProjection().getCode();
            if (bbox) {
                var extent = olTransformExtentProj(bbox, "EPSG:4326", proj);
                map.getView().fit(extent, {
                    size : map.getSize()
                });
            }
            if (point) {
                var coord = olTransformProj(point, "EPSG:4326", proj);
                map.getView().setCenter(coord);
            }
            if (zoom) {
                map.getView().setZoom(zoom);
            }
            // Classic : la tuile choisie au clavier disparaît avec le panneau,
            // le focus revient sur le bouton d'ouverture
            var focusInPanel = !checkDsfr() && this.panelTerritoriesContainer.contains(document.activeElement);
            this.setCollapse(true);
            if (focusInPanel) {
                this.buttonTerritoriesShow.focus();
            }
            /**
             * event triggered when a territory is clicked
             *
             * @event territories:change
             * @defaultValue "territories:change"
             * @group Events
             * @property {Object} type - event
             * @property {Object} target - instance Territories
             * @property {Object} territory - territory
             * @example
             * Territories.on("territories:change", function (e) {
             *   console.log(e.target.getData());
             * })
             */
            this.dispatchEvent({
                type : "territories:change",
                territory : territory.data
            });
        }
    }

    /**
     * ...
     * @param {Event} e - ...
     * @private
     */
    onUploadFileClick (e) {
        var file = e.target.files[0];
        var target = e.target;
        if (!file) {
            logger.warn("Missing file to upload !");
            return;
        }
        var fReader = new FileReader();
         
        // Définition des fonctions de callbacks associées au reader
        var self = this;
        /** 
         * on readAsText error 
         * @param {*} e  - ...
         * @private
         */
        fReader.onerror = (e) => {
            logger.log("onerror");
        };
        /** on readAsText progress 
         * @param {*} e  - ...
         * @private
         */
        fReader.onprogress = (e) => {
            logger.log("onprogress");
        };
        /** on load start 
         * @param {*} e  - ...
         * @private
         */
        fReader.onloadstart = (e) => {
            logger.log("onloadstart");
        };
        /** on readAsText abort 
         * @param {*} e  - ...
         * @private
         */
        fReader.onabort = (e) => {
            logger.log("onabort");
        };
        /** on readAsText loadend 
         * @param {*} e  - ...
         * @private
         */
        fReader.onloadend = (e) => {
            logger.log("onloadend : ", e);
        };
        /** on readAsText load 
         * @param {*} e  - ...
         * @private
         */
        fReader.onload = (e) => {
            logger.log("file content : ", e.target.result);

            try {
                // on convertie string -> json
                self.uploadConfig = JSON.parse(e.target.result);
                if (!self.uploadConfig) {
                    console.error("Invalid configuration file !");
                    return;
                }
            } catch (err) {
                console.error("Error parsing configuration file : ", err);
                return;
            }
        };

        // Lecture du fichier chargé à l'aide de fileReader
        fReader.readAsText(file);
    }

    /**
     * ...
     * @param {Event} e - ...
     * @private
     */
    onUploadToggleClick (e) {
        // INFO
        // la configuration des territoires doit elle être ajoutée
        // à la liste courrante ou remplacée ?
        this.append = e.target.checked;
    }

    /**
     * ...
     * @param {Event} e - ...
     * @private
     */
    onApplyTerritoriesClick (e) {
        logger.trace(e);
        // on ferme le panneau
        this.closePanelUpLoad();
        if (!this.uploadConfig) {
            logger.error("No configuration to apply !");
            return;
        }
        if (!this.append) {
            // on nettoie l'ancienne configuration
            this.removeTerritories();
        }
        // et, on en ajoute une autre
        this.setTerritories(this.uploadConfig);
    }

    /**
     * ...
     * @param {Event} e - ...
     * @private
     */
    onShowTerritoriesViewsClick (e) {
        logger.trace(e);
    }

    /**
     * ...
     * @param {Event} e - ...
     * @private
     */
    onCloseTerritoriesViewsClick (e) {
        logger.trace(e);
        // on ferme le panneau des options
        this.closePanelUpLoad();
    }

    /**
     * ...
     * @param {Event} e - ...
     * @param {String} viewName - ...
     * @private
     */
    onAddTerritoriesViewClick (e, viewName) {
        logger.trace(e, viewName);
        var name = sanitizeHtml(viewName, { strict : true });
        if (!name || !name.length) {
            logger.error("Invalid view name !");
            return;
        }
        var id = Math.abs(Array.from(name).reduce((s, c) => Math.imul(31, s) + c.charCodeAt(0) | 0, 0));
        var view = this.getMap().getView();
        var proj = view.getProjection().getCode();
        var coord = olTransformProj(view.getCenter(), proj, "EPSG:4326");
        var zoom = view.getZoom();
        var territory = {
            "id" : id.toString(),
            "title" : name,
            "description" : "Vue personnalisée",
            "point" : coord,
            "zoom" : zoom,
            "thumbnail" : "",
            "icon" : "fr-icon-map-pin-2-line" // icone DSFR ou svg
        };
        this.setTerritory(territory, true);
        /**
         * event triggered when a territory is added
         *
         * @event territories:add
         * @defaultValue "territories:add"
         * @group Events
         * @property {Object} type - event
         * @property {Object} target - instance Territories
         * @property {Object} territory - territory
         * @example
         * Territories.on("territories:add", function (e) {
         *   console.log(e.territory);
         * })
         */
        this.dispatchEvent({
            type : "territories:add",
            territory : territory
        });
    }

    /**
     * ...
     * @param {Event} e - ...
     * @private
     */
    onResetTerritoriesViewClick (e) {
        logger.trace(e);
        // On supprime tous les territoires ajoutées manuellement via le bouton "Ajouter une vue"
        // et on recharge la liste initiale
        for (const territory of this.territories.slice()) {
            if (territory.isAdded) {
                // on supprime les territoires ajoutés manuellement
                this.removeTerritory(territory, true);
            } else {
                // on ré-affiche les territoires non supprimés
                if (territory.isRemoved) {
                    territory.domEntry.classList.remove("gpf-hidden");
                    territory.domView.style.display = "";
                    territory.isRemoved = false;
                }
            }
        }
        // reordonne la liste des territoires selon l'index initial
        this.territories.sort((a, b) => a.initialIndex - b.initialIndex);
        // mise à jour le DOM principal
        this.panelTerritoriesEntriesContainer.innerHTML = "";
        this.territories.forEach(territory => {
            this.panelTerritoriesEntriesContainer.appendChild(territory.domEntry);
        });
        this.panelTerritoriesViewsContainer.innerHTML = "";
        this.territories.forEach(territory => {
            this.panelTerritoriesViewsContainer.appendChild(territory.domView);
        });
        // mise à jour du compteur des vues
        var count = this.element.querySelector("#gpf-territories-views-count-id");
        if (count) {
            var nb = this.territories.filter(t => !t.isRemoved).length;
            count.innerText = nb;
        }
        /**
         * event triggered when a territory is reset
         *
         * @event territories:reset
         * @defaultValue "territories:reset"
         * @group Events
         * @property {Object} type - event
         * @property {Object} target - instance Territories
         * @property {Object} territories - territories
         * @example
         * Territories.on("territories:reset", function (e) {
         *   console.log(e.territories);
         * })
         */
        this.dispatchEvent({
            type : "territories:reset",
            territories : this.getTerritories()
        });
    }

    /**
     * ...
     * @param {Event} e - ...
     * @param {*} id - ...
     * @private
     */
    onViewTerritoryClick (e, id) {
        logger.trace(e, id);
    }

    /**
     * ...
     * @param {Event} e - ...
     * @param {*} id - ...
     * @private
     */
    onViewTerritoryRemoveClick (e, id) {
        logger.trace(e, id);
        var territory = this.territories.find(e => e.data.id === id);
        if (territory) {
            // on le supprime définitivement pour les vues personnalisées
            // mais on masque uniquement pour les territoires par défaut
            this.removeTerritory(territory, territory.isAdded);
            /**
             * event triggered when a territory is removed
             *
             * @event territories:remove
             * @defaultValue "territories:remove"
             * @group Events
             * @property {Object} type - event
             * @property {Object} target - instance Territories
             * @property {Object} territory - territory
             * @example
             * Territories.on("territories:remove", function (e) {
             *   console.log(e.territory);
             * })
             */
            this.dispatchEvent({
                type : "territories:remove",
                territory : territory.data
            });
        }
    }

    /**
     * ...
     * @param {Event} e - ...
     * @private
     */
    onReorderTerritoriesViews (e) {
        logger.trace(e);
    
        // on récupère l’ordre des vues dans le conteneur
        const domViews = Array.from(this.panelTerritoriesViewsContainer.children);
        // on recrée l’ordre des territoires selon les vues
        const newOrderTerritories = [];
        domViews.forEach(domView => {
            const found = this.territories.find(territory => territory.domView === domView);
            if (found) {
                newOrderTerritories.push(found);
            }
        });
        this.territories = newOrderTerritories;
        // mise à jour l’ordre des territoires dans le DOM principal
        this.panelTerritoriesEntriesContainer.innerHTML = "";
        this.territories.forEach(territory => {
            this.panelTerritoriesEntriesContainer.appendChild(territory.domEntry);
        });
        /**
         * event triggered when a territory is reordered
         *
         * @event territories:order
         * @defaultValue "territories:order"
         * @group Events
         * @property {Object} type - event
         * @property {Object} target - instance Territories
         * @property {Object} territories - territories
         * @example
         * Territories.on("territories:order", function (e) {
         *   console.log(e.territories);
         * })
         */
        this.dispatchEvent({
            type : "territories:order",
            territories : this.getTerritories()
        });
    }

};

// on récupère les méthodes de la classe DOM
Object.assign(Territories.prototype, PanelDOM);
Object.assign(Territories.prototype, TerritoriesDOM);
Object.assign(Territories.prototype, Widget);

export default Territories;

// Expose Export as ol.control.Territories (for a build bundle)
if (window.ol && window.ol.control) {
    window.ol.control.Territories = Territories;
}
