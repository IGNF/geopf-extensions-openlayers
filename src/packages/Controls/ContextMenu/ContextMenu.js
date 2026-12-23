// https://jsfiddle.net/ignfgeoportail/uy8Ls1m2/
// https://www.npmjs.com/package/ol-contextmenu

// import CSS
import "../../CSS/Controls/ContextMenu/GPFcontextMenu.css";

// import OpenLayers
import Control from "../Control";
import Overlay from "ol/Overlay";
import {
    transform as olTransformProj,
    fromLonLat as olFromLonLat
} from "ol/proj";

// import geoportal library access
import Gp from "geoportal-access-lib";

// import local
import Utils from "../../Utils/Helper";
import Markers from "../Utils/Markers";
import OGCRequest from "../Utils/OGCRequest";
import SelectorID from "../../Utils/SelectorID";
import Logger from "../../Utils/LoggerByDefault";

// DOM
import ContextMenuDOM from "./ContextMenuDOM";
import PanelDOM from "../PanelDOM";
import checkDsfr from "../Utils/CheckDsfr";
import olContextMenu from "ol-contextmenu";
import Widget from "../Widget";

var logger = Logger.getLogger("contextMenu");

/**
 * @typedef {Object} ContextMenuOptions
 * @property {boolean} [collapsed=true] - Définit si le widget est replié au chargement.
 * @property {boolean} [draggable=false] - Permet de déplacer le panneau du widget.
 * @property {boolean} [auto=true] - Active l’ajout automatique des événements sur la carte.
 * @property {boolean} [panel=true] - Affiche un en-tête (header) dans le panneau.
 * @property {Array<Object>} [contextMenuItemsOptions=[]] - Tableau d’items personnalisés pour le menu contextuel (format ol-contextmenu).
 * @property {HTMLElement} [element] - Élément DOM à utiliser comme conteneur principal.
 * @property {string} [target] - Sélecteur ou identifiant du conteneur cible.
 * @property {Function} [render] - Fonction de rendu personnalisée.
 * @property {string} [position] - Position CSS du widget sur la carte.
 * @property {boolean} [gutter] - Ajoute ou retire l’espace autour du panneau.
 * @property {string|number} [id] - Identifiant unique du widget.
 * @property {string} [altiServerUrl] - URL vers le service d'altimétrie utilisé (data.geopf.fr par défaut)
 * @property {string} [reverseGeocodeServerUrl] - URL vers le service de géocodage inverse utilisé (data.geopf.fr par défaut)
 * @property {number} [minElevation=-1000] - Seuil minimal d'altitude. Toute valeur inférieure à ce seuil sera affichée comme "---".
 */
/**
 * @classdesc
 *
 * ContextMenu button
 *
 * @alias ol.control.ContextMenu
 * @module ContextMenu
*/
class ContextMenu extends Control {

    /**
     * @constructor
     * @param {ContextMenuOptions} options - options for function call.
     *    la clé contextMenuItemsOptions permet de paramétrer 
     *    un tableau d'item dont le format est hérité de la librairie
     *    {@link https://www.npmjs.com/package/ol-contextmenu}
     * 
     *    ex : { contextMenuItemsOptions : itemsOpt }
     * 
     * @example
     * var contextMenu = new ol.control.ContextMenu();
     * map.addControl(contextMenu);
     */
    constructor (options) {
        options = options || {};

        // call ol.control.Control constructor
        super({
            element : options.element,
            target : options.target,
            render : options.render
        });

        if (!(this instanceof ContextMenu)) {
            throw new TypeError("ERROR CLASS_CONSTRUCTOR");
        }

        /**
        * Nom de la classe (heritage)
        * @private
        */
        this.CLASSNAME = "ContextMenu";

        // initialisation du composant
        this.initialize(options);

        // ContextMenu main DOM container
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
     * @param {Map} map - Map
     */
    setMap (map) {
        if (map) {
            // some stuff
            map.addControl(this.contextmenu);
            map.addOverlay(this._marker);

            // ajout des evenements sur la carte
            if (this.auto) {
                this.addEventsListeners();
            }
        } else {
            if (!this.isDSFR && this.getMap()) {
                this.contextmenu.closeMenu();
                this.getMap().removeControl(this.contextmenu);
                this.getMap().removeOverlay(this._marker);
            }
            // suppression des evenements sur la carte
            // pour les futurs suppressions de couche
            if (this.auto) {
                this.removeEventsListeners();
            }
        }

        // on appelle la méthode setMap originale d'OpenLayers
        super.setMap(map);
        if (map && !this.isDSFR && this.options.position && !this.options.target) {
            this.setPosition(this.options.position);
        }
    }

    /**
     * Mise à jour des items lors de l'exécution
     * Les items sont ajoutés après les items détectés par défaut
     * @param {Array<Object>} items - Tableau d'items ol
     * @public
     */
    updateContextMenuItems (items) {
        if (!(items instanceof Array)) { return; }
        this.contextMenuItemsOptions = items.map((item) => ({
            ...item,
            classname : item.classname ?? "ol-context-menu-custom fr-text--md"
        }));
    }

    // ################################################################### //
    // ################### getters / setters ############################# //
    // ################################################################### //


    // ################################################################### //
    // #################### privates methods ############################# //
    // ################################################################### //

    /**
     * Initialize ContextMenu control (called by ContextMenu constructor)
     *
     * @param {Object} options - constructor options
     * @private
     */
    initialize (options) {
        this.uid = SelectorID.generate();
        this.isDSFR = checkDsfr();

        // set default options
        this.options = {
            collapsed : true,
            draggable : false,
            auto : true,
            panel : true,
            contextMenuItemsOptions : [],
            minElevation : -1000
        };

        // merge with user options
        Utils.assign(this.options, options);

        /** 
         * @type {Boolean} 
         * specify if control is collapsed (true) or not (false) */
        this.collapsed = this.options.collapsed;

        /** 
         * @type {Boolean} 
         * specify if control is draggable (true) or not (false) */
        this.draggable = this.options.draggable;

        /** 
         * @type {Boolean} 
         * specify if control add some stuff auto */
        this.auto = this.options.auto;

        /** @private */
        this.buttonContextMenuShow = null;
        /** @private */
        this.panelContextMenuContainer = null;
        /** @private */
        this.panelContextMenuHeaderContainer = null; // usefull for the dragNdrop
        /** @private */
        this.buttonContextMenuClose = null;

        /** @private */
        this.panelContextMenuEntriesContainer = null;

        /** {Array} specify some events listeners */
        /** @private */
        this.eventsListeners = [];
        /** @private */
        this.controlList = [];

        /** @private */
        this._listenersAdded = false;
        /** @private */
        this._onContextBeforeOpen = null;
        /** @private */
        this._onContextOpen = null;
        /** @private */
        this._onContextClose = null;
        /** @private */
        this._onDocumentClick = null;

        // Point pour le calcul d'itinéraire
        /** @private */
        this.itiPoints = new Array(7);

        /** @private */
        this._marker = new Overlay({
            element : this._createPinDOMOverlay(Markers["lightOrange"]),
            stopEvent : false,
            offset : Markers.defaultOffset
        });;

        var contextMenuItems = this.getAvailableContextMenuControls.call(this);
        /** @private */
        this.contextMenuItemsOptions = [];
        if (options.contextMenuItemsOptions instanceof Array
            && options.contextMenuItemsOptions
            && options.contextMenuItemsOptions.length > 0) {
            this.contextMenuItemsOptions = options.contextMenuItemsOptions.map((item) => ({ ...item, classname : item.classname ?? "ol-context-menu-custom fr-text--md" }));
        }
        /** @type {olContextMenu} */
        this.contextmenu = new olContextMenu(
            {
                defaultItems : false, // defaultItems are (for now) Zoom In/Zoom Out
                width : 250,
                items : contextMenuItems
            }
        );
        if (!this.isDSFR) {
            const menu = this.contextmenu.element;
            menu.id = this._addUID("GPcontextMenu");
            menu.classList.add("gpf-context-menu", "gpf-widget");
            menu.addEventListener("pointerdown", (event) => event.stopPropagation());
            menu.addEventListener("keydown", (event) => {
                if (event.key === "Escape") {
                    event.stopPropagation();
                    this.contextmenu.closeMenu();
                }
            });
        }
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

        var picto = this.buttonPointInfoShow = this._createShowPointInfoPictoElement();
        container.appendChild(picto);

        // panel
        var pointInfoPanel = this.panelPointInfoContainer = this._createPointInfoPanelElement();

        // header
        var pointInfoPanelHeader = this.panelPointInfoHeaderContainer = this._createPanelHeaderElement({
            title : "Adresse et coordonnées",
            btnClassForClose : "GPshowPointInfoPicto",
        });
        pointInfoPanel.appendChild(pointInfoPanelHeader);


        var pointInfoPanelDiv = this._createPointInfoPanelDivElement();
        pointInfoPanel.appendChild(pointInfoPanelDiv);

        // container for the custom code
        var pointInfoEntriesDiv = this.panelPointInfoEntriesContainer = this._createEntriesElement();
        pointInfoPanelDiv.appendChild(pointInfoEntriesDiv);

        container.appendChild(pointInfoPanel);

        if (!this.isDSFR) {
            container.classList.add("gpf-point-info-classic");
            pointInfoPanelHeader._title.id = this._addUID("GPpointInfoTitle");
            pointInfoPanel.setAttribute("aria-labelledby", pointInfoPanelHeader._title.id);
            pointInfoPanel.addEventListener("keydown", (event) => {
                if (event.key === "Escape") {
                    event.stopPropagation();
                    pointInfoPanelHeader._closeBtn.click();
                }
            });
            if (this.auto) {
                this.buttonClassicContextMenu = this._createClassicContextMenuButton();
                container.appendChild(this.buttonClassicContextMenu);
            }
        }

        logger.log(container);

        return container;
    }

    /**
     * Add events listeners on map
     * 
     * @private
     */
    addEventsListeners () {
        if (this._listenersAdded) {
            return;
        }

        this._onContextBeforeOpen = (evt) => {
            evt.this = this;
            this.onBeforeOpenContextMenu(evt);
        };
        this._onContextOpen = (evt) => {
            evt.this = this;
            this.onOpenContextMenu(evt);
        };
        this._onContextClose = (evt) => {
            evt.this = this;
            this.onCloseContextMenu(evt);
        };
        this._onDocumentClick = (event) => {
            if (!this.container.contains(event.target) &&
                (this.isDSFR || !this.contextmenu.element.contains(event.target))) {
                this.contextmenu.closeMenu();
            }
        };

        this.contextmenu.on("beforeopen", this._onContextBeforeOpen);
        this.contextmenu.on("open", this._onContextOpen);
        this.contextmenu.on("close", this._onContextClose);
        document.addEventListener("click", this._onDocumentClick);
        this._listenersAdded = true;
    }

    /**
     * Remove events listeners on map
     * @private
     */
    removeEventsListeners () {
        if (!this._listenersAdded) {
            return;
        }

        if (this._onContextBeforeOpen) {
            this.contextmenu.un("beforeopen", this._onContextBeforeOpen);
        }
        if (this._onContextOpen) {
            this.contextmenu.un("open", this._onContextOpen);
        }
        if (this._onContextClose) {
            this.contextmenu.un("close", this._onContextClose);
        }
        if (this._onDocumentClick) {
            document.removeEventListener("click", this._onDocumentClick);
        }

        this._onContextBeforeOpen = null;
        this._onContextOpen = null;
        this._onContextClose = null;
        this._onDocumentClick = null;
        this._listenersAdded = false;
    }

    /**
     * Add tools if added to the map Controls list
     * @private
     * @returns { Object } liste d'items par défaut du menu contextuel si control actif sur la carte
     */
    getAvailableContextMenuControls () {
        var allItems = [
            {
                text : "Adresse / Coordonnées",
                classname : "ol-context-menu-custom fr-text--md",
                callback : this.displayAdressAndCoordinate.bind(this),
                control_CLASSNAME : "ContextMenu"
            },
            {
                text : "Itinéraire depuis ce lieu",
                classname : "ol-context-menu-custom fr-text--md",
                callback : this.defineStartPoint.bind(this),
                control_CLASSNAME : "Route"
            },
            {
                text : "Itinéraire vers ce lieu",
                classname : "ol-context-menu-custom fr-text--md",
                callback : this.defineEndPoint.bind(this),
                control_CLASSNAME : "Route"
            },
            {
                text : "Zone selon temps de trajet",
                classname : "ol-context-menu-custom fr-text--md",
                callback : this.computeIsochrone.bind(this),
                control_CLASSNAME : "Isocurve"
            }
        ];
        var map = this.getMap();
        var controls = [];
        if (map) {
            controls = map.getControls().getArray();
        }
        var items = allItems.filter((item) => {
            let control = controls.filter((control) => control.CLASSNAME && control.CLASSNAME == item.control_CLASSNAME);
            if (control.length > 0 || item == "separator") {
                return item;
            }
        });
        Array.prototype.push.apply(items, this.contextMenuItemsOptions);
        return items;
    }

    // ################################################################### //
    // ######################## Contextmenu specific code ################################ //
    // ################################################################### //
    /**
     * 
     * ---- Ajouter un point sur la carte 
     * 
     * Fonction utilisée lors d'un clique droit sur la carte 
     * Il s'agit d'afficher un marqueur et de stocker les coordonnées de ce point
     * Et tout cela en intéragissant avec le formulaire des paramètres de l'itinéraire 
     * @param {*} evt event
     * @private
     * 
     */
    defineStartPoint (evt) {
        // on récupère les coordonnées du point cliqué
        let clickedCoordinate = this.to4326(evt.coordinate);
        var route = this.getMap().getControls().getArray().filter(control => control.CLASSNAME == "Route")[0];
        route._showRouteButton.click();
        route._showRouteButton.setAttribute("aria-pressed", true);
        this.itiPoints[0] = clickedCoordinate;
        route.setData({ points : this.itiPoints });
    }

    /**
     * ---- Ajouter un point sur la carte 
     * 
     * Fonction utilisée lors d'un clique droit sur la carte 
     * Il s'agit d'afficher un marqueur et de stocker les coordonnées de ce point
     * Et tout cela en intéragissant avec le formulaire des paramètres de l'itinéraire 
     * 
     * @param {*} evt event
     * @private
     */
    defineEndPoint (evt) {
        // on récupère les coordonnées du point cliqué
        let clickedCoordinate = this.to4326(evt.coordinate);
        var route = this.getMap().getControls().getArray().filter(control => control.CLASSNAME == "Route")[0];
        route._showRouteButton.click();
        route._showRouteButton.setAttribute("aria-pressed", true);
        this.itiPoints[6] = clickedCoordinate;
        route.setData({ points : this.itiPoints });
    }

    /**
     * Convertit les coordonnées en EPSG:4326
     *  
     * @param { Array } coord Coordonnées en 3857
     * @returns { Array } tableau de coordonnées en 4326
     * @private
     */
    to4326 (coord) {
        return olTransformProj([
            parseFloat(coord[0]), parseFloat(coord[1])
        ], "EPSG:3857", "EPSG:4326");
    }

    /**
     * Fonction qui lance le calcul d'isochrone 
     * pour les coordonnées sous le clic
     * 
     * @param {*} evt event
     * @private
     */
    computeIsochrone (evt) {
        var isocurve = this.getMap().getControls().getArray().filter(control => control.CLASSNAME == "Isocurve")[0];
        isocurve._pictoIsoButton.click();
        isocurve._pictoIsoButton.setAttribute("aria-pressed", true);
        let clickedCoordinate = this.to4326(evt.coordinate);
        var data = isocurve.getData();
        data.point = clickedCoordinate;
        isocurve.setData(data);
    }

    /**
     * Fonction qui lance le GFI 
     * pour les coordonnées sous le clic
     * 
     * @param {*} evt event
     * @private
     */
    getFeatureInfo (evt) {
        var gfi = this.getMap().getControls().getArray().filter(control => control.CLASSNAME == "GetFeatureInfo")[0];
        // Enregistrement de l'état actif ou non du GFI
        var activatedGFI = gfi.getActive();
        gfi.setActive(true);
        let pixel = this.getMap().getPixelFromCoordinate(evt.coordinate);
        let fakeEvent = {
            pixel : pixel,
            map : this.getMap(),
            coordinate : evt.coordinate
        };
        this.getMap().dispatchEvent({ type : "singleclick", ...fakeEvent });
        // on re-désactive le bouton GFI s'il était désactivé
        if (!activatedGFI) {
            gfi.setActive(false);
        }
    }

    /**
     * Fonction qui ouvre le widget des légendes
     * 
     * @param {*} evt event
     * @private
     */
    displayLegend (evt) {
        var legend = this.getMap().getControls().getArray().filter(control => control.CLASSNAME == "Legends")[0];
        legend.buttonLegendsShow.click();
        legend.buttonLegendsShow.setAttribute("aria-pressed", true);
    }

    /**
     * Fonction qui ouvre le widget Catalogue
     * 
     * @param {*} evt event
     * @private
     */
    openCatalogue (evt) {
        var catalog = this.getMap().getControls().getArray().filter(control => control.CLASSNAME == "Catalog")[0];
        catalog.buttonCatalogShow.click();
        catalog.buttonCatalogShow.setAttribute("aria-pressed", true);
    }

    /**
     * Fonction qui ouvre un panel qui affiche les coordonnées et l'adresse sous le clic
     * 
     * @param {*} evt event
     * @private
     */
    displayAdressAndCoordinate (evt) {
        let clickedCoordinate = this.to4326(evt.coordinate);
        this.panelPointInfoEntriesContainer.innerHTML = "";

        this._marker.setPosition(olFromLonLat(clickedCoordinate));

        var isPointInfoOpen = this.buttonPointInfoShow.getAttribute("aria-pressed") === "true";
        if (!isPointInfoOpen) {
            this.buttonPointInfoShow.click();
        }
        var coordinate = this._createCoordinatesElement(clickedCoordinate);
        var address = document.createElement("div");
        var parcel = document.createElement("div");
        var altitude = document.createElement("div");
        this.panelPointInfoEntriesContainer.appendChild(coordinate);
        this.panelPointInfoEntriesContainer.appendChild(address);
        this.panelPointInfoEntriesContainer.appendChild(parcel);
        this.panelPointInfoEntriesContainer.appendChild(altitude);

        const classic = !this.isDSFR;
        const labels = new Map([
            [address, "Adresse"],
            [parcel, "Parcelle"],
            [altitude, "Altitude"]
        ]);
        if (classic) {
            for (const [row, label] of labels) {
                row.setAttribute("role", "status");
                row.textContent = label + " : recherche en cours…";
            }
        }
        const setStatus = (row, message) => {
            row.textContent = labels.get(row) + " : " + message;
        };

        var altiOptions = {
            rawResponse : false, // true|false
            scope : null, // this
            onSuccess : function (json) {
                if (json.elevations.length > 0 && json.elevations[0].z !== undefined) {
                    const z = json.elevations[0].z;

                    if (typeof z === "number") {
                        const value = (z < this.options.minElevation ? "---" : z) + " m";
                        if (classic) {
                            setStatus(altitude, value);
                        } else {
                            altitude.innerHTML = "Altitude : " + value;
                        }
                        return;
                    }
                }
                if (classic) {
                    setStatus(altitude, "aucun résultat");
                }
            }.bind(this),
            onFailure : function () {
                if (classic) {
                    setStatus(altitude, "service indisponible");
                }
            },
            // spécifique au service
            positions : [{ lon : clickedCoordinate[0], lat : clickedCoordinate[1] }],
            outputFormat : "json", // json|xml
            serverUrl : this.options.altiServerUrl,
            resource : this.options.altiResource
        };
        Gp.Services.getAltitude(altiOptions);

        var geocodageParcelOptions = {
            onSuccess : function (json) {
                if (json.locations.length > 0) {
                    const attributes = json.locations[0].placeAttributes;
                    const value = attributes.districtcode + " / " + attributes.section + " / " + attributes.number;
                    if (classic) {
                        setStatus(parcel, value);
                    } else {
                        parcel.innerHTML = "Parcelle : " + value;
                    }
                } else if (classic) {
                    setStatus(parcel, "aucun résultat");
                }
            },
            onFailure : function () {
                if (classic) {
                    setStatus(parcel, "service indisponible");
                }
            },
            // spécifique au service
            position : { lon : clickedCoordinate[0], lat : clickedCoordinate[1] },
            searchGeometry : { type : "Circle", coordinates : [clickedCoordinate[0], clickedCoordinate[1]], radius : 100 },
            index : "CadastralParcel",
            maximumResponses : 1,
            serverUrl : this.options.reverseGeocodeServerUrl
        };
        Gp.Services.reverseGeocode(geocodageParcelOptions);

        var getCommuneName = async function (addressFailed) {
            let config = {
                id : "LIMITES_ADMINISTRATIVES_EXPRESS.LATEST:commune",
                layer : "LIMITES_ADMINISTRATIVES_EXPRESS.LATEST:commune",
                attributes : ["code_postal", "nom_officiel"]
            };
            const result = await OGCRequest.computeGenericGPFWFS(
                config.layer,
                config.attributes,
                config.around || 0,
                config.geom_name || "geometrie",
                config.additional_cql || "",
                config.epsg || 4326,
                config.get_geom || false,
                clickedCoordinate[0],
                clickedCoordinate[1]
            );
            if (result.length) {
                if (classic) {
                    setStatus(address, result[0].join(", "));
                } else {
                    address.innerHTML = result[0].join(", ");
                }
            } else if (classic) {
                setStatus(address, addressFailed ? "service indisponible" : "aucun résultat");
            }
        };

        const fallbackAddress = (addressFailed) => {
            const request = getCommuneName(addressFailed);
            if (classic) {
                request.catch(() => setStatus(address, "service indisponible"));
            }
        };
        var geocodageAdressOptions = {
            onSuccess : function (json) {
                if (json.locations.length > 0) {
                    const label = json.locations[0].placeAttributes.label;
                    if (classic) {
                        setStatus(address, label);
                    } else {
                        address.innerHTML = label;
                    }
                }
                else {
                    fallbackAddress(false);
                }
            },
            onFailure : function (error) {
                fallbackAddress(true);
            },
            // spécifique au service
            position : { lon : clickedCoordinate[0], lat : clickedCoordinate[1] },
            searchGeometry : { type : "Circle", coordinates : [clickedCoordinate[0], clickedCoordinate[1]], radius : 100 },
            index : "StreetAddress",
            maximumResponses : 1,
            serverUrl : this.options.reverseGeocodeServerUrl
        };
        Gp.Services.reverseGeocode(geocodageAdressOptions);
    }


    // ################################################################### //
    // ######################## event dom ################################ //
    // ################################################################### //

    /**
     * ...
     * @param {Event} e - ...
     * @private
     */
    onShowPointInfoClick (e) {
        if (e.target.ariaPressed === "true") {
            this.onPanelOpen();
        }
        logger.trace(e);
        var opened = this.buttonPointInfoShow.ariaPressed;
        this.collapsed = !(opened === "true");
        const panel = this.panelPointInfoContainer;
        const restoreFocus = !this.isDSFR && this.collapsed && panel.contains(document.activeElement);
        if (!this.isDSFR) {
            panel.toggleAttribute("open", !this.collapsed);
            const map = this.getMap();
            if (!this.collapsed && map?.getViewport().contains(panel)) {
                const [width, height] = map.getSize();
                panel.style.setProperty("--point-info-max-width", Math.max(0, width - 56) + "px");
                panel.style.setProperty("--point-info-max-height", Math.max(0, height - 56) + "px");
            }
        }
        if (this.collapsed) {
            this._marker.setPosition(undefined);
        }
        this.dispatchEvent("change:collapsed");
        // on recalcule la position
        if (this.options.position && !this.collapsed) {
            this.updatePosition(this.options.position);
        }
        if (!this.isDSFR) {
            if (!this.collapsed) {
                this.panelPointInfoHeaderContainer._closeBtn.focus({ preventScroll : true });
            } else if (restoreFocus) {
                this.buttonClassicContextMenu?.focus({ preventScroll : true });
            }
        }
    }

    /**
     * ...
     * @param {Event} e - ...
     * @private
     */
    onClosePointInfoClick (e) {
        logger.trace(e);
        this._marker.setPosition(undefined);
    }

    /**
     * ...
     * @param {Event} e - ...
     * @private
     */
    onCloseContextMenu (e) {
        const restoreFocus = !this.isDSFR && e.target.element.contains(document.activeElement);
        e.target.clear();
        if (!this.isDSFR) {
            this.buttonClassicContextMenu.setAttribute("aria-expanded", "false");
            if (restoreFocus) {
                this.buttonClassicContextMenu.focus({ preventScroll : true });
            }
        }
    }

    /**
     * Déclenché avant l'ouverture du menu contextuel (avant l'appel à preventDefault()
     * par la librairie ol-contextmenu) : active ou désactive le menu personnalisé
     * selon la cible du clic droit, afin de laisser le menu contextuel système
     * s'afficher sur les éléments des widgets (boutons, panneaux, ...)
     * @param {Event} e - ...
     * @private
     */
    onBeforeOpenContextMenu (e) {
        const mapInstance = this.getMap();
        if (!mapInstance) {
            return;
        }

        const mapViewport = mapInstance.getViewport();
        const target = e?.originalEvent?.target;

        var isOutsideViewport = !mapViewport || (target && !mapViewport.contains(target));
        var isOnWidgetOrControl = target && target.closest(".GPwidget, .gpf-widget, .ol-control");

        if (isOutsideViewport || isOnWidgetOrControl) {
            // désactive le menu contextuel personnalisé pour laisser
            // le navigateur afficher son propre menu contextuel
            this.contextmenu.disable();
        } else {
            this.contextmenu.enable();
        }
    }

    /**
     * ...
     * @param {Event} e - ...
     * @private
     */
    onOpenContextMenu (e) {
        const mapInstance = this.getMap();
        if (!mapInstance) {
            return;
        }

        // Récupère le viewport de la carte
        const mapViewport = mapInstance.getViewport();
        const target = e?.originalEvent?.target;

        // Vérifie que le clic droit est bien dans le viewport de la carte
        if (!mapViewport || (target && !mapViewport.contains(target))) {
            // On ne fait rien si ce n’est pas sur la carte
            this.contextmenu.clear();
            this.contextmenu.closeMenu();
            return;
        }
        if (target && target.closest(".GPwidget, .gpf-widget, .ol-control")) {
            // On ignore les éléments de la carte générés par geopf extensions
            // Pas de contextMenu sur le searchEngine par exemple
            this.contextmenu.clear();
            this.contextmenu.closeMenu();
            return;
        }
        var addMenuToolsEventListeners = () => {
            e.this.controlList = [];
            var controlArray = e.this.getMap().getControls().getArray().filter(control => control.CLASSNAME == "Route");
            if (controlArray.length > 0) {
                controlArray[0].on("route:newresults", () => {
                    e.this.itiPoints = new Array(7);
                });
            }
        };
        var contextMenuItems = e.this.getAvailableContextMenuControls();
        e.target.clear();
        e.target.extend(contextMenuItems);
        if (!this.isDSFR) {
            this._prepareClassicContextMenu(e.pixel);
        }
        addMenuToolsEventListeners();
    }

};

// on récupère les méthodes de la classe DOM
Object.assign(ContextMenu.prototype, ContextMenuDOM);
Object.assign(ContextMenu.prototype, PanelDOM);
// on récupère les méthodes d'une classe applicable à tous les contextMenus'
Object.assign(ContextMenu.prototype, ContextMenu);
Object.assign(ContextMenu.prototype, Widget);

export default ContextMenu;

// Expose Export as ol.control.ContextMenu (for a build bundle)
if (window.ol && window.ol.control) {
    window.ol.control.ContextMenu = ContextMenu;
}
