// import CSS
import "../../CSS/Controls/Widget/GPFwidget.css";

// import OpenLayers
import Control from "../Control";

// import local
import Utils from "../../Utils/Helper";
import SelectorID from "../../Utils/SelectorID";
import Logger from "../../Utils/LoggerByDefault";
import Draggable from "../../Utils/Draggable";

// Mixins communs à tous les widgets : gestion des panneaux ouverts (PanelManager)
// et en-tête de panneau commun.
// ATTENTION : lors de la copie du modèle, ne pas renommer le chemin "../Widget" (NE PAS RENOMMER).
import PanelManagerMixin from "../Widget"; // NE PAS RENOMMER
import PanelDOM from "../PanelDOM";

// DOM
import WidgetDOM from "./WidgetDOM";

var logger = Logger.getLogger("widget");

/**
 * @typedef {Object} WidgetOptions
 * @property {boolean} [collapsed=true] - Définit si le widget est replié au chargement.
 * @property {boolean} [draggable=false] - Permet de déplacer le panneau du widget.
 * @property {boolean} [auto=true] - Active l’ajout automatique des événements sur la carte.
 * @property {boolean} [panel=true] - Affiche un en-tête (header) dans le panneau.
 * @property {string} [id] - Identifiant unique du widget (numérique, cf. PanelManager).
 * @property {string} [position] - Position du widget sur la carte ("top-left", "top-right", "bottom-left", "bottom-right").
 * @property {boolean} [gutter] - Ajoute ou retire l’espace autour du bouton.
 * @property {boolean} [listable] - Le widget peut apparaître dans le contrôle ControlList.
 * @property {string} [description] - Description du widget (ControlList).
 */

/**
 * @classdesc
 *
 * Widget avec un formulaire de saisie.
 *
 * @alias ol.control.Widget
 * @module Widget
 */
var Widget = class Widget extends Control {

    /**
     * @constructor
     * @param {WidgetOptions} options - options for function call.
     *
     * @fires change:collapsed
     * @example
     * var widget = new ol.control.Widget({
     *   position : "top-left"
     * });
     * map.addControl(widget);
     */
    constructor (options) {
        options = options || {};

        // call ol.control.Control constructor
        // (element, target, render, et listable / description pour ControlList)
        super(options);

        if (!(this instanceof Widget)) {
            throw new TypeError("ERROR CLASS_CONSTRUCTOR");
        }

        /**
         * @private
         * Nom de la classe (heritage) */
        this.CLASSNAME = "Widget";

        // initialisation du composant
        this.initialize(options);

        /**
         * @private
         * Widget main DOM container */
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
                    this.panelWidgetContainer,
                    this.panelWidgetHeaderContainer,
                    this.options.position ? null : map.getTargetElement()
                );
            }
            // mode "collapsed"
            if (!this.collapsed) {
                this.buttonWidgetShow.setAttribute("aria-pressed", true);
            }

            // ajout des evenements sur la carte
            if (this.auto) {
                this.addEventsListeners(map);
            }
        } else {
            // suppression des evenements sur la carte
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

    /**
     * Returns true if widget is collapsed (minimized), false otherwise
     *
     * @returns {Boolean} collapsed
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
        if (collapsed === undefined || collapsed === this.collapsed) {
            return;
        }
        // le clic met à jour aria-pressed, puis appelle onShowWidgetClick
        this.buttonWidgetShow.click();
    }

    // ################################################################### //
    // #################### privates methods ############################# //
    // ################################################################### //

    /**
     * Initialize Widget control (called by Widget constructor)
     *
     * @param {WidgetOptions} options - constructor options
     * @private
     */
    initialize (options) {
        this.uid = options.id || SelectorID.generate();

        // set default options
        this.options = {
            collapsed : true,
            draggable : false,
            auto : true,
            panel : true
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
        this.buttonWidgetShow = null;
        /** @private */
        this.panelWidgetContainer = null;
        /** @private */
        this.panelWidgetHeaderContainer = null; // usefull for the dragNdrop
        /** @private */
        this.buttonWidgetClose = null;
        /** @private */
        this.formWidgetContainer = null;

        /**
         * @private
         * specify some events listeners */
        this.eventsListeners = {};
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

        var picto = this.buttonWidgetShow = this._createShowWidgetPictoElement();
        container.appendChild(picto);

        // panel
        var widgetPanel = this.panelWidgetContainer = this._createWidgetPanelElement();

        // header (commun à tous les widgets : PanelDOM)
        if (this.options.panel) {
            var widgetPanelHeader = this.panelWidgetHeaderContainer = this._createPanelHeaderElement({
                icon : "widget", // classe DSFR fr-icon-<icon>
                title : this._getWidgetTitle(),
                btnClassForClose : "GPshowWidgetPicto" // le bouton de fermeture replie le widget
            });
            widgetPanel.appendChild(widgetPanelHeader);
            this.buttonWidgetClose = widgetPanelHeader._closeBtn;
        }

        // container for the custom code
        var form = this.formWidgetContainer = this._createWidgetPanelFormElement();
        widgetPanel.appendChild(form);

        container.appendChild(widgetPanel);

        logger.log(container);

        return container;
    }

    /**
     * Add events listeners on map (called by setMap)
     *
     * @param {Map} map - map
     * @private
     */
    addEventsListeners (map) {
        this.eventsListeners["custom:action"] = function (e) {
            logger.trace(e);
        };
        // the event custom:action is associate with an openlayers event
        map.getLayers().on("some:event", this.eventsListeners["custom:action"]);
    }

    /**
     * Remove events listeners on map (called by setMap)
     * @private
     */
    removeEventsListeners () {
        var map = this.getMap();
        map.getLayers().un("some:event", this.eventsListeners["custom:action"]);
        delete this.eventsListeners["custom:action"];
    }

    // ################################################################### //
    // ######################## event dom ################################ //
    // ################################################################### //

    /**
     * Ouverture ou fermeture du panneau (bouton du widget ou bouton de fermeture)
     *
     * @param {Event} e - click
     * @private
     */
    onShowWidgetClick (e) {
        logger.trace(e);
        var opened = this.buttonWidgetShow.getAttribute("aria-pressed") === "true";
        // un seul panneau ouvert à la fois (PanelManager)
        if (opened) {
            this.onPanelOpen();
        } else {
            this.onPanelClose();
        }
        this.collapsed = !opened;
        this.dispatchEvent("change:collapsed");
        // on recalcule la position
        if (this.options.position && !this.collapsed) {
            this.updatePosition(this.options.position);
        }
    }

    /**
     * Soumission du formulaire
     *
     * @param {Event} e - submit
     * @private
     */
    onWidgetComputationSubmit (e) {
        logger.trace(e);
    }

};

// on récupère les méthodes de la classe DOM
Object.assign(Widget.prototype, PanelDOM);
Object.assign(Widget.prototype, WidgetDOM);
// on récupère les méthodes communes à tous les widgets
Object.assign(Widget.prototype, PanelManagerMixin);

export default Widget;

// Expose Export as ol.control.Widget (for a build bundle)
if (window.ol && window.ol.control) {
    window.ol.control.Widget = Widget;
}
