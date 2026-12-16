// import CSS
import "../../CSS/Controls/LayerSwitcher/GPFlayerSwitcher.css";
// import "../../CSS/Controls/LayerSwitcher/GPFlayerSwitcherStyle.css";
// import OpenLayers
// import Control from "ol/control/Control";
import Widget from "../Widget";
import Control from "../Control";
import Map from "ol/Map";
import Layer from "ol/layer/Layer";
import WMTSSource from "ol/source/WMTS";
import TileWMSSource from "ol/source/TileWMS";
import ImageSource from "ol/source/Image";
import { unByKey as olObservableUnByKey } from "ol/Observable";
import { intersects as olIntersects } from "ol/extent";
import {
    transformExtent as olTransformExtentProj
} from "ol/proj";
import VectorLayer from "ol/layer/Vector";
import TileLayer from "ol/layer/Tile";
import VectorTileLayer from "ol/layer/VectorTile";
import VectorTileSource from "ol/source/VectorTile";
import { applyStyle } from "ol-mapbox-style";
// import local
import Utils from "../../Utils/Helper";
import SelectorID from "../../Utils/SelectorID";
import Logger from "../../Utils/LoggerByDefault";
import Config from "../../Utils/Config";
import ToolTips from "../../Utils/ToolTips";
// DOM
import LayerSwitcherDOM from "./LayerSwitcherDOM";
import PanelDOM from "../PanelDOM";

var logger = Logger.getLogger("layerswitcher");

/**
 * @typedef {Object} LayerSwitcherOptions
 * @property {string} [id] - Identifiant unique du widget.
 * @property {boolean} [collapsed=true] - Définit si le widget est replié au chargement.
 * @property {boolean} [draggable=false] - Permet de déplacer le panneau du LayerSwitcher.
 * @property {boolean} [counter=false] - Affiche un compteur du nombre de couches visibles.
 * @property {boolean} [panel=false] - Affiche un en-tête (header) dans le panneau du LayerSwitcher.
 * @property {boolean} [gutter=false] - Ajoute ou retire l’espace autour du panneau.
 * @property {boolean} [allowEdit=true] - Affiche le bouton d’édition pour les couches éditables (vecteur).
 * @property {boolean} [allowGrayScale=true] - Affiche le bouton N&B (niveaux de gris) pour les couches compatibles.
 * @property {boolean} [allowDraggable=true] - Permet de déplacer les couches.
 * @property {boolean} [allowDelete=true] - Affiche le bouton de suppression de la couche.
 * @property {boolean} [allowTooltips=false] - Active l’affichage des info-bulles (tooltips) sur les éléments du widget.
 * @property {string} [onHoverInfo="description"] - Information affichée au survol du nom d'une couche.
 * @property {string} [position] - Position CSS du widget sur la carte.
 * @property {Array<HeaderButton>} [headerButtons] - Liste d’outils personnalisés à afficher pour chaque couche.
 * @property {Array<AdvancedToolOption>} [advancedTools] - Liste d’outils personnalisés à afficher pour chaque couche.
 * Par défaut, les boutons d'info, de style, noir et blanc et recentrer sont ajoutés.
 */

/**
 * Option d'un outil personnalisé
 * @typedef {Object} AdvancedToolOption
 * @property {String} [label] - Optionnel. Label du bouton
 * @property {String} [key] - Optionnel. Mot clé indiquant qu'il s'agit d'une fonctionnalité native du layer switcher
 * @property {String} [icon] - Optionnel. Icône de l'outil. Peut être un lien html, svg ou une classe.
 * @property {String} [className] - Optionnel. Classes à appliquer en plus sur le bouton.
 * @property {Object} [attributes] - Optionnel. Attributs additionnels à ajouter au bouton.
 * Attributs ajoutés avec la méthode `setAttribute`.
 * @property {Array<import("ol/layer/Base").default|String>} [accepted] - Optionnel. Définit les types de couche pour lesquelles l'outil fonctionne.
 * Par défaut, ne filtre pas sur le type de couche.
 * Le constructeur ou le nom du constructeur peut être donné en argument.
 * Ne fonctionne pas pour les fonctionnalités déjà existantes.
 * @property {AdvancedToolCallback} [cb] - Optionnel. Callback au click sur l'outil.
 * @property {Object} [styles] - Optionnel. Styles à appliquer.
 */

/**
 * Callback au clic sur un outil personnalisé.
 * @callback AdvancedToolCallback
 * @param {PointerEvent} e Événement générique au clic sur l'outil
 * @param {LayerSwitcher} layerSwitcher instance du gestionnaire de couche
 * @param {import('ol/layer').Layer} layer Couche associée à l'outil
 * @param {Object} options Options de la couche associée
 */

/**
 * Bouton pour le gestionnaire de couche
 * @typedef {Object} HeaderButton
 * @property {String} label - Label du bouton.
 * @property {HeaderButtonCallback} cb - Callback au click sur l'outil.
 * @property {String} [id] - Id à ajouter sur le bouton.
 * @property {String} [className] - Optionnel. Classes à appliquer en plus sur le bouton.
 * @property {Object} [attributes] - Optionnel. Attributs additionnels à ajouter au bouton.
 * Attributs ajoutés avec la méthode `setAttribute`.
 * @property {String} [title] - Optionnel. Titre du bouton. Aucun par défaut.
 * @property {String} [icon] - Optionnel. Icône de l'outil. Classe à ajouter au bouton.
 */

/**
 * Callback au clic sur un bouton du header.
 * @callback HeaderButtonCallback
 * @param {PointerEvent} e Événement générique au clic sur l'outil
 * @param {LayerSwitcher} layerSwitcher instance du gestionnaire de couche
 */

/**
 * @typedef {Object} LayerSwitcherLayersConfig
 * @property {Layer} layer - Objet couche OpenLayers à gérer.
 * @property {Object} [config] - Métadonnées associées à la couche.
 * @property {string} [config.title] - Titre de la couche.
 * @property {string} [config.producer] - Producteur de la couche.
 * @property {string} [config.thumbnail] - Pictogramme de la couche.
 * @property {string} [config.description] - Description de la couche.
 * @property {string} [config.quicklookUrl] - URL d’aperçu rapide.
 * @property {Array<Object>} [config.legends] - Légendes associées à la couche.
 * @property {Array<Object>} [config.metadata] - Métadonnées associées à la couche.
 * @property {boolean} [config.locked] - Indique si la couche est verrouillée.
 * @property {boolean} [config.display] - Indique si la couche est affichée dans le gestionnaire de couche. Par défaut, une couche est affichée sauf si `layer.get("display") === false`.
 *
 * Les propriétés OpenLayers suivantes sont réactives par défaut dans le LayerSwitcher.
 * Lorsqu'elles sont modifiées via `layer.set(...)`, le gestionnaire met à jour son interface automatiquement.
 * @property {string} [layer.title] - Libellé affiché dans le gestionnaire.
 * @property {string} [layer.description] - Description utilisée dans les info-bulles et le panneau d'information.
 * @property {string} [layer.producer] - Producteur affiché sous le titre de la couche.
 * @property {boolean} [layer.display=true] - Visibilité de l'entrée dans le gestionnaire uniquement, sans impact sur le rendu cartographique.
 */

/**
 * @classdesc
 * OpenLayers Control to manage map layers : their order, visibility and opacity, and display their informations (title, description, legends, metadata...)
 *
 * @module LayerSwitcher
 * @alias ol.control.LayerSwitcher
 */
class LayerSwitcher extends Control {
    
    /*
    * @param {Layer} [options.layers.layer] - ol.layer.Layer layer to be configured (that has been added to map)
    * @param {Object} [options.layers.config] - custom configuration object for layer information (title, description, legends, metadata, quicklook url), with following properties :
    * @param {String} [options.layers.config.title] - layer alias, to be displayed in widget layer list. E.g. : "Cartes IGN"
    * @param {String} [options.layers.config.description] - layer description, to be displayed on title hover, or in layer information panel.
    * @param {String} [options.layers.config.quicklookUrl] - link to a quick look image for this layer.
    * @param {Array} [options.layers.config.legends] - array of layer legends. Each array element is an object, with following properties :
    *      - url (String, mandatory) : link to a legend
    *      - minScaleDenominator (Number, optional) : min scale denominator for legend validity.
    * @param {Array} [options.layers.config.metadata] - array of layer metadata. Each array element is an object, with property url (String, mandatory) : link to a metadata
    */

    /*
    * @param {Number} [options.options.id] - Ability to add an identifier on the widget (advanced option)
    * @param {Boolean} [options.options.collapsed = true] - Specify if widget has to be collapsed (true) or not (false) on map loading. Default is true.
    * @param {Boolean} [options.options.panel = false] - Specify if widget has to have a panel header. Default is false.
    * @param {Boolean} [options.options.counter = false] - Specify if widget has to have a counter. Default is false.
    * @param {Boolean} [options.options.allowEdit = true] - Specify if widget has to have an edit button (available only for vector layers). Default is true.
    * @param {Boolean} [options.options.allowGrayScale = true] - Specify if widget has to have an grayscale button (not available for vector layers). Default is true.
    * @param {Array} [options.options.advancedTools] - ...
    * @param {String} [options.options.advancedTools.label] - Specify the label name of the button
    * @param {String} [options.options.advancedTools.icon] - icon (optionnal)
    * @param {Function} [options.options.advancedTools.cb] - callback (optionnal)
    * @param {Object} [options.options.advancedTools.styles] - styles (optionnal)
    * @param {String} [options.options.onHoverInfo = "description"] - Information displayed on layer name hover : description (default), title or none
    */
    /**
    * @constructor
    * @param {Object} options - control options
    * @param {Array<LayerSwitcherLayersConfig>} [options.layers] - list of layers to be configured. Each array element is an object, with following properties :
    * @param {LayerSwitcherOptions} [options.options] - ol.control.Control options (see {@link http://openlayers.org/en/latest/apidoc/ol.control.Control.html ol.control.Control})
    * @fires layerswitcher:add
    * @fires layerswitcher:remove
    * @fires layerswitcher:lock
    * @fires layerswitcher:extent
    * @fires layerswitcher:edit
    * @fires layerswitcher:changeproperty
    * @fires layerswitcher:change:selected
    * @fires layerswitcher:change:opacity
    * @fires layerswitcher:change:visibility
    * @fires layerswitcher:change:position
    * @fires layerswitcher:change:grayscale
    * @fires layerswitcher:change:style
    * @fires layerswitcher:change:locked
    * @fires layerswitcher:custom
    * @fires layerswitcher:header:button
    * @example
    * map.addControl(new ol.control.LayerSwitcher(
    *  [
    *      {
    *          layer : wms1,
    *          config : {
    *              title : "test layer name 1",
    *              description : "test layer desc 1",
    *          }
    *      }
    *  ],
    *  {
    *      collapsed : true,
    *      panel : false,
    *      counter : false,
    *      position : "top-left",
    *      allowEdit : true,
    *      allowGrayScale : true,
    *      headerButtons : [
    *          {
    *              label: 'Ajouter',
    *              title: 'Ajouter une couche',
    *              icon: "svg | http",
    *              cb: (e, switcher) => {},
    *          },
    *      ],
    *      advancedTools : [
    *          {
    *              label = 'Bouton',
    *              icon = "svg | http",
    *              cb = (e, LayerSwitcher, layer, options) => {},
    *              styles = {},
    *          }
    *      ]
    *  }
    * ));
    *
    * LayerSwitcher.on("layerswitcher:add", function (e) {
    *    console.warn("layer", e.layer);
    * });
    * LayerSwitcher.on("layerswitcher:remove", function (e) {
    *    console.warn("layer", e.layer);
    * });
    * LayerSwitcher.on("layerswitcher:extent", function (e) {
    *    console.warn("layer", e.layer);
    * });
    * LayerSwitcher.on("layerswitcher:edit", function (e) {
    *    console.warn("layer", e.layer);
    * });
    * LayerSwitcher.on("layerswitcher:change:selected", function (e) {
    *    console.warn("layer", e.layer, e.previous);
    * });
    * LayerSwitcher.on("layerswitcher:change:opacity", function (e) {
    *    console.warn("layer", e.layer, e.opacity);
    * });
    * LayerSwitcher.on("layerswitcher:change:visibility", function (e) {
    *    console.warn("layer", e.layer, e.visibility);
    * });
    * LayerSwitcher.on("layerswitcher:change:position", function (e) {
    *    console.warn("layer", e.layer, e.position);
    * });
    * LayerSwitcher.on("layerswitcher:change:grayscale", function (e) {
    *    console.warn("layer", e.layer, e.grayscale);
    * });
    * LayerSwitcher.on("layerswitcher:change:style", function (e) {
    *    console.warn("layer", e.layer, e.name, e.url);
    * });
    * LayerSwitcher.on("layerswitcher:change:locked", function (e) {
    *    console.warn("layer", e.layer, e.locked);
    * });
    * LayerSwitcher.on("layerswitcher:custom", function (e) {
    *   console.warn("layer", e.action, e.layer);
    * })
    * LayerSwitcher.on("layerswitcher:header:button", function (e) {
    *   console.warn("Action", e.action, e.target);
    * })
    * LayerSwitcher.on("layerswitcher:propertychange", function (e) {
    *    console.warn("layer", e.layer, e.key, e.value);
    * });
    */
    constructor (options) {
        options = options || {};
        var _options = options.options || {};
        var _layers = options.layers || [];

        // call ol.control.Control constructor
        super(_options);

        if (!(this instanceof LayerSwitcher)) {
            throw new TypeError("ERROR CLASS_CONSTRUCTOR");
        }

        if (!Array.isArray(_layers)) {
            throw new Error("ERROR WRONG_TYPE : layers should be an array");
        }

        if (typeof _options !== "object") {
            throw new Error("ERROR WRONG_TYPE : options should be an object");
        }

        /**
         * Nom de la classe
         * @private
         */
        this.CLASSNAME = "LayerSwitcher";

        this._initialize(_options, _layers);

        this.container = this._initContainer(_options);

        // ajout du container
        (this.element) ? this.element.appendChild(this.container) : this.element = this.container;

        return this;
    }

    static switcherButtons = {
        INFO : "info",
        EDIT : "edition",
        GREYSCALE : "greyscale",
        EXTENT : "extent",
    };

    // ################################################################### //
    // ############## public methods (getters, setters) ################## //
    // ################################################################### //

    /**
     * Overload setMap function, that enables to catch map events, such as movend events.
     * @inheritdoc {@link https://openlayers.org/en/latest/apidoc/module-ol_control_Control-Control.html#setMap}
     * @param {Map} map - Map.
     */
    setMap (map) {
        // INFO
        // cette méthode est appelée
        // après un map.addControl() ou map.removeControl()

        // Déselectionne la couche sélectionnée
        this.getSelectedLayer() && this.setSelectedLayer(this.getSelectedLayer(), false);

        if (map) { // dans le cas de l'ajout du contrôle à la map
            // on ajoute les couches
            this._addMapLayers(map);

            
            // mode "collapsed"
            if (!this.collapsed) {
                this._showLayerSwitcherButton.setAttribute("aria-pressed", true);
            }
            
            // Forget listeners (prevent adding them twice)
            olObservableUnByKey(this._listeners.onMoveListener);
            olObservableUnByKey(this._listeners.onAddListener);
            olObservableUnByKey(this._listeners.onRemoveListener);

            // At every map movement, layer switcher may be updated,
            // according to layers on map, and their range.
            this._listeners.onMoveListener = map.on(
                "moveend",
                () => this._onMapMoveEnd(map)
            );

            // add event listeners when a new layer is added to map, to add it in LayerSwitcher control (and DOM)
            this._listeners.onAddListener = map.getLayers().on(
                "add",
                (evt) => {
                    logger.debug("LayerSwitcher:onAddListener", evt);
                    var layer = evt.element;
                    var id;
                    // on attribue un nouvel identifiant à cette couche,
                    // sauf si c'est une couche qui a déjà été ajoutée dans le LayerSwitcher au préalable (si gpLayerId existe)
                    if (!layer.hasOwnProperty("gpLayerId")) {
                        id = this._layerId;
                        layer.gpLayerId = id;
                        this._layerId++;
                    } else {
                        id = layer.gpLayerId;
                    }
                    if (!this._layers[id]) {
                        this.addLayer(layer);
                    }
                }
            );

            // add event listeners when a layer is removed from map, to remove it from LayerSwitcher control (and DOM)
            this._listeners.onRemoveListener = map.getLayers().on(
                "remove",
                (evt) => {
                    logger.debug("LayerSwitcher:onRemoveListener", evt);
                    var layer = evt.element;
                    var id = layer.gpLayerId;
                    if (this._layers[id]) {
                        this.removeLayer(layer);
                    }
                }
            );
        } else {
            // we are in a setMap(null) case
            // we forget the listeners linked to the layerSwitcher
            olObservableUnByKey(this._listeners.onMoveListener);
            olObservableUnByKey(this._listeners.onAddListener);
            olObservableUnByKey(this._listeners.onRemoveListener);
            // and the listeners linked to each layer
            for (var layerId in this._layers) {
                if (this._layers.hasOwnProperty(layerId)) {
                    this._unbindLayerListeners(layerId);
                }
            }

            // we put all the layers at Zindex = 0, without changing the visual order
            // in order that the next added layers are not hidden by layers with Zindex > 0
            for (var i = this._layersOrder.length - 1; i >= 0; i--) {
                // this._layersOrder[i].layer.setZIndex(0);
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

        // initialize tooltips
        if (this.options.allowTooltips) {
            ToolTips.init();
        }
    }

    /**
     * Indique si la couche doit être affichée dans le gestionnaire de couches.
     * La couche est toujours rendue sur la carte ; seule sa visibilité dans le
     * gestionnaire est contrôlée par cette propriété.
     * Par défaut, une couche est affichée sauf si `layer.get("display") === false`.
     * Cette propriété n'a aucun effet sur le rendu de la couche sur la carte,
     * elle ne contrôle que la visibilité de son entrée dans le LayerSwitcher.
     *
     * @param {Layer} layer - Couche OpenLayers.
     * @returns {Boolean} `true` si la couche doit apparaître dans le gestionnaire.
     */
    shouldDisplayLayerInSwitcher (layer) {
        if (!layer || typeof layer.get !== "function") {
            return true;
        }
        return layer.get("display") !== false;
    }
    
    /**
     * Add a new layer to control (when added to map) or add new layer configuration
     *
     * @param {Layer} layer - layer to add to layer switcher
     * @param {Object} [config] - additional options for layer configuration
     * @param {Object} [config.title] - layer title (default is layer identifier)
     * @param {Object} [config.description] - layer description (default is null)
    * @param {Object} [config.producer] - layer producer (default is null)
     * @param {Object} [config.legends] - layer legends (default is an empty array)
     * @param {Object} [config.metadata] - layer metadata (default is an empty array)
     * @param {Object} [config.quicklookUrl] - layer quicklookUrl (default is null)
    * @param {Boolean} [config.display=true] - controls the visibility of the layer entry in the LayerSwitcher only.
     * @fires layerswitcher:add {@link LayerSwitcher#ADD_LAYER_EVENT}
     * @example
     *   layerSwitcher.addLayer(
     *       gpParcels,
     *       {
     *           title : "Parcelles cadastrales",
     *           description : "description de la couche",
     *           quicklookUrl : "http://quicklookUrl.fr"
     *       }
     *   )
     */
    addLayer (layer, config) {
        var map = this.getMap();

        if (!layer) {
            logger.log("[ERROR] LayerSwitcher:addLayer - missing layer parameter");
            return;
        }
        config = config || layer.config || {};
        if (Object.prototype.hasOwnProperty.call(config, "display")) {
            layer.set("display", config.display);
        }

        var id = layer.gpLayerId;
        if (typeof id === "undefined") {
            logger.trace("[WARN] LayerSwitcher:addLayer - configuration cannot be set for this layer (layer id not found)", layer);
            return;
        }

        var isLayerInMap = false;
        map.getLayers().forEach(
            (lyr) => {
                if (lyr.gpLayerId === id) {
                    isLayerInMap = true;
                }
            }
        );
        if (!isLayerInMap) {
            logger.log("[ERROR] LayerSwitcher:addLayer - configuration cannot be set for ", layer, " layer (layer is not in map.getLayers() )");
            return;
        }

        // if layer is not already in layers list, add it to control (layers list and container div)
        if (!this._layers[id]) {
            // 1. add layer to layers list
            var layerInfos = this.getLayerInfo(layer) || {};
            var opacity = layer.getOpacity();
            var visibility = layer.getVisible();
            var grayscale = layer.get("grayscale");
            var locked = layer.get("locked");
            var isInRange = this.isInRange(layer, map);
            var layerOptions = {
                layer : layer,
                id : id,
                name : layer.name, // only geoportal layers
                service : layer.service, // only geoportal layers
                type : "", // only geoportal website : ie 'feature'
                opacity : opacity != null ? opacity : 1,
                visibility : visibility != null ? visibility : true,
                grayscale : grayscale,
                locked : locked,
                inRange : isInRange != null ? isInRange : true,
                producer : config.producer != null ? config.producer : (layerInfos._producer || null),
                title : config.title != null ? config.title : (layerInfos._title || id),
                thumbnail : config.thumbnail != null ? config.thumbnail : (layerInfos._thumbnail || null),
                description : config.description || layerInfos._description || null,
                legends : config.legends || layerInfos._legends || [],
                metadata : config.metadata || layerInfos._metadata || [],
                quicklookUrl : config.quicklookUrl || layerInfos._quicklookUrl || null
            };
            this._layers[id] = layerOptions;

            // 2. create layer div (to be added to control main container)
            // Création de la div correspondante à cette couche
            var layerDiv = this._createLayerDiv(layerOptions);
            // on stocke la div dans les options de la couche, pour une éventuelle réorganisation (setZIndex par ex)
            this._layers[id].div = layerDiv;

            // 3. réorganisation des couches si un zIndex est spécifié
            // FIXME :
            //  _forceNullzIndex !?
            //  getZIndex() retourne undefined au lieu de 0 !?
            if ((layer.getZIndex && layer.getZIndex() !== 0 && typeof layer.getZIndex() !== "undefined") || layer._forceNullzIndex) {
                // réorganisation des couches si un zIndex est spécifié
                this._updateLayersOrder();
            } else {
                // sinon on ajoute la couche au dessus des autres
                this._layersOrder.unshift(layerOptions);
                this._lastZIndex++;
                layer.setZIndex(this._lastZIndex);
                layerDiv.dataset.sortableId = this._layerId;
                this._layerListContainer.insertBefore(layerDiv, this._layerListContainer.firstChild);
                // this._layerListContainer.insertBefore(layerDiv,
                //     (this.options.panel) ?
                //         this._layerListContainer.childNodes[1] : this._layerListContainer.firstChild);
            }

            // 3. Add listeners for opacity and visibility changes
            this._bindLayerListeners(id);
            this._bindLayerZIndexListener(id, "addLayer");
            this._getLayerListenersReport();

            // user may also add a new configuration for an already added layer
        } else {
            // add new configuration parameters to layer informations
            for (var prop in config) {
                if (config.hasOwnProperty(prop)) {
                    this._layers[id][prop] = config[prop];
                }
            }
            // set new title in layer div
            if (config.title) {
                var nameDiv = document.getElementById(this._addUID("GPname_ID_" + id));
                if (nameDiv) {
                    nameDiv.innerHTML = config.title;
                    this._setLayerHoverInfo(nameDiv, this._layers[id]);
                }
            }
            // set new title in layer div
            if (config.producer) {
                let producerDiv = document.getElementById(this._addUID("GPlayerProducer_ID_" + id));
                if (producerDiv) {
                    producerDiv.innerHTML = config.producer;
                } else {
                    this.setLayerProducer(id, config.producer);
                }
            }
            // add layer info picto if necessary
            var infodiv = document.getElementById(this._addUID("GPinfo_ID_" + id));
            if (!document.getElementById(this._addUID("GPinfo_ID_" + id)) && config.description) {
                var advancedTools = document.getElementById(this._addUID("GPadvancedTools_ID_" + id));
                if (advancedTools) {
                    advancedTools.appendChild(
                        this._createInformationElement({
                            id : id
                        })
                    );
                }
            }
            // close layer info element if open, to update information.
            if (infodiv && infodiv.className === "GPlayerInfoOpened") {
                document.getElementById(this._addUID("GPlayerInfoPanel")).classList.add("GPlayerInfoPanelClosed", "gpf-hidden");
                // infodiv.className = "GPlayerInfo";
            }
        }
        // on met à jour le compteur
        this._updateLayerCounter();

        var self = this;
        setTimeout(() => {
            self._updateLayerGrayScale({
                target : {
                    gpLayerId : id
                }
            });
        }, 0);

        /**
         * event triggered when a layer is added
         * @event layerswitcher:add
         */
        this.dispatchEvent({
            type : this.ADD_LAYER_EVENT,
            layer : this._layers[id]
        });
    };

    /**
     * Remove a layer from control
     *
     * @param {Layer} layer - layer.
     * @fires layerswitcher:remove {@link LayerSwitcher#REMOVE_LAYER_EVENT}
     * @deprecated on the future version ...
     */
    removeLayer (layer) {
        if (!layer) {
            return;
        }

        logger.trace(layer);

        var layerID = layer.gpLayerId;
        this._unbindLayerListeners(layerID);
        // var layerList = document.getElementById(this._addUID("GPlayersList")).firstChild;
        // close layer info element if open.
        var infodiv = document.getElementById(this._addUID("GPinfo_ID_" + layerID));
        if (infodiv && infodiv.className === "GPlayerInfoOpened") {
            document.getElementById(this._addUID("GPlayerInfoPanel")).classList.add("GPlayerInfoPanelClosed", "gpf-hidden");
            // infodiv.className = "GPlayerInfo";
        }
        var stylediv = document.getElementById(this._addUID("GPedit_ID_" + layerID));
        if (stylediv && stylediv.classList.contains("GPlayerStyleOpened")) {
            document.getElementById(this._addUID("GPlayerStylePanel")).classList.add("GPlayerStylePanelClosed", "gpf-hidden");
        }
        // remove layer div
        var layerDiv = document.getElementById(this._addUID("GPlayerSwitcher_ID_" + layerID));
        if (layerDiv) {
            this._layerListContainer.removeChild(layerDiv);
        }

        var layerIndex = Math.abs(layer.getZIndex() - this._lastZIndex);
        // on retire la couche de la liste ordonnée des layers
        this._layersOrder.splice(layerIndex, 1);
        this._lastZIndex--;
        // on met à jour les zindex des couches restantes
        var layerOrderTemp = this._layersOrder;
        for (var i = 0; i < layerOrderTemp.length; i++) {
            layerOrderTemp[i].layer.setZIndex(this._lastZIndex - i);
        }

        /**
         * event triggered when a layer is removed
         * @event layerswitcher:remove
         */
        this.dispatchEvent({
            type : this.REMOVE_LAYER_EVENT,
            layer : this._layers[layerID]
        });

        if (layer === this.getSelectedLayer()) {
            // Réinitialise la couche sélectionnée
            this.setSelectedLayer();
        }

        // on retire la couche de la liste des layers
        delete this._layers[layerID];
        this._getLayerListenersReport();

        // on met à jour le compteur
        this._updateLayerCounter();
    }

    /**
     * Lock a layer, so it cannot be removed or modified from layerSwitcher
     * @param {Layer} layer - layer to be locked
     * @param {Boolean} locked - true if locked
     * @fires layerswitcher:lock {@link LayerSwitcher#LOCK_LAYER_EVENT}
     */
    lockLayer (layer, locked) {
        if (!layer) {
            return;
        }

        var layerID = layer.gpLayerId;
        var layerDiv = document.getElementById(this._addUID("GPlayerSwitcher_ID_" + layerID));
        if (layerDiv) {
            locked ? layerDiv.setAttribute("disabled", true) : layerDiv.removeAttribute("disabled");
        }

        layer.set("locked", locked);

        /**
         * event triggered when a layer is locked or unlocked
         * @event layerswitcher:lock
         */
        this.dispatchEvent({
            type : this.LOCK_LAYER_EVENT,
            layer : this._layers[layerID],
            locked : locked
        });
    }

    /**
     * Collapse or display control main container
     *
     * @param {Boolean} collapsed - True to collapse control, False to display it
     */
    setCollapsed (collapsed) {
        if (collapsed === undefined) {
            logger.log("[ERROR] LayerSwitcher:setCollapsed - missing collapsed parameter");
            return;
        }
        var isCollapsed = !document.getElementById(this._addUID("GPshowLayersList")).checked;
        if ((collapsed && isCollapsed) || (!collapsed && !isCollapsed)) {
            return;
        }
        // on simule l'ouverture du panneau après un click
        if (!isCollapsed) {
            // var layers = document.getElementsByClassName("GPlayerInfoOpened");
            // for (var i = 0; i < layers.length; i++) {
            //     layers[i].className = "GPlayerInfo";
            // }
            document.getElementById(this._addUID("GPlayerInfoPanel")).classList.add("GPlayerInfoPanelClosed", "gpf-hidden");
            document.getElementById(this._addUID("GPlayerStylePanel")).classList.add("GPlayerStylePanelClosed", "gpf-hidden");
        }
        document.getElementById(this._addUID("GPshowLayersList")).checked = !collapsed;
    }

    /**
     * Returns true if widget is collapsed (minimize), false otherwise
     * @returns {Boolean} is collapsed
     */
    getCollapsed () {
        return this.collapsed;
    }

    /**
     * Display or hide removeLayerPicto from layerSwitcher for this layer
     *
     * @param {Layer} layer - ol.layer to be configured
     * @param {Boolean} removable - specify if layer can be remove from layerSwitcher (true) or not (false). Default is true
     */
    setRemovable (layer, removable) {
        if (!layer) {
            return;
        }
        var layerID = layer.gpLayerId;
        if (layerID == null) { // on teste si layerID est null ou undefined
            logger.log("[LayerSwitcher:setRemovable] layer should be added to map before calling setRemovable method");
            return;
        }
        var removalDiv = document.getElementById(this._addUID("GPremove_ID_" + layerID));
        if (removalDiv) {
            if (removable === false) {
                removalDiv.style.display = "none";
            } else if (removable === true) {
                removalDiv.style.display = "block";
            } else {

            }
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

    /**
     * Forget add listener added to the control
     */
    forget () {
        // on supprime les listeners d'ajout de couches
        olObservableUnByKey(this._listeners.onAddListener);
    }

    /**
     * Add listeners to catch map layers addition
     */
    listen () {
        // on ajoute les listeners d'ajout de couches
        var map = this.getMap();
        if (map) {
            this._listeners.onAddListener = map.getLayers().on(
                "add",
                (evt) => {
                    logger.debug("LayerSwitcher:onAddListener", evt);
                    var layer = evt.element;
                    var id;
                    // on attribue un nouvel identifiant à cette couche,
                    // sauf si c'est une couche qui a déjà été ajoutée dans le LayerSwitcher au préalable (si gpLayerId existe)
                    if (!layer.hasOwnProperty("gpLayerId")) {
                        id = this._layerId;
                        layer.gpLayerId = id;
                        this._layerId++;
                    } else {
                        id = layer.gpLayerId;
                    }
                    if (!this._layers[id]) {
                        this.addLayer(layer);
                    }
                }
            );
        }
    }

    // ################################################################### //
    // ##################### init component ############################## //
    // ################################################################### //

    /**
     * Initialize LayerSwitcher control (called by constructor)
     *
     * @param {Object} options - ol.control.Control options (see {@link http://openlayers.org/en/latest/apidoc/ol.control.Control.html ol.control.Control})
     * @param {Array} layers - list of layers to be configured. Each array element is an object, with following properties :
     * @private
     */
    _initialize (options, layers) {
        // options par defaut
        this.options = {
            id : "",
            collapsed : true,
            draggable : false,
            counter : false,
            panel : false,
            gutter : false,
            allowEdit : true,
            allowGrayScale : true,
            allowDraggable : true,
            allowDelete : true,
            allowTooltips : false,
            headerButtons : [],
            advancedTools : null,
            onHoverInfo : "description"
        };

        // merge with user options
        Utils.assign(this.options, options);

        this.options.layers = layers;

        /** 
         * identifiant du contrôle
         * utile pour suffixer les identifiants CSS 
         * (pour gérer le cas où il y en a plusieurs dans la même page)
         * @type {String}
         * @private
         */
        this._uid = this.options.id || SelectorID.generate();
        /** 
         * Control layers list.
         * ach key is a layer id, and its value is an object of layers options (layer, id, opacity, visibility, title, description...)
         * @type {Object}
         * @private
         */ 
        this._layers = {};
        /** 
         * array of ordered control layers
         * @type {Array}
         * @private
         */ 
        this._layersOrder = [];
        /** 
         * associative array of layers ordered by zindex (keys are zindex values, and corresponding values are arrays of layers at this zindex)
         * @type {Object}
         * @private
         */ 
        this._layersIndex = {};
        /** 
         * layers max z index, to order layers using their z index
         * @type {Number}
         * @private
         */
        this._lastZIndex = 0;
        /** 
         * layers max id, incremented when a new layer is added
         * @type {Number}
         * @private
         */
        this._layerId = 0;
        /** 
         * collapse mode
         * true if widget is collapsed, false otherwise
         */
        this.collapsed = (this.options.collapsed !== undefined) ? this.options.collapsed : true;
        /**
         * Layer list (DOM).
         * @type {HTMLElement}
         * @private
         */
        this._layerListContainer = null;
        /** 
         * listeners added to the layerSwitcher saved here in order to delete them if we remove the control from the map)
         * @type {Object}
         * @private
         */
        this._listeners = {};
        /**
         * compteur d'abonnements actifs par couche : { <gpLayerId> : { layer : Number, zindex : Number } }
         * @type {Object}
         * @private
         */
        this._listenersTrace = {};

        // add options layers to layerlist.
        // (seulement les couches configurées dans les options du layerSwitcher par l'utilisateur),
        // les autres couches de la carte seront ajoutées dans la méthode setMap
        for (var i = 0; i < layers.length; i++) {
            // recup la layer, son id,
            var layer = layers[i].layer;
            if (layer) {
                var id;
                // si elles ont déjà un identifiant (gpLayerId), on le récupère, sinon on en crée un nouveau, en incrémentant this_layerId.
                if (!layer.hasOwnProperty("gpLayerId")) {
                    id = this._layerId;
                    layer.gpLayerId = id;
                    this._layerId++;
                } else {
                    id = layer.gpLayerId;
                }

                // et les infos de la conf si elles existent (title, description, legends, quicklook, metadata)
                var conf = layers[i].config || {};
                var layerInfo = this.getLayerInfo(layer);
                var opacity = layer.getOpacity();
                var visibility = layer.getVisible();
                var grayscale = layer.get("grayscale");
                var layerOptions = {
                    layer : layer, // la couche ol.layer concernée
                    id : id,
                    name : layer.name, // only geoportal layers
                    service : layer.service, // only geoportal layers
                    opacity : opacity != null ? opacity : 1,
                    visibility : visibility != null ? visibility : true,
                    grayscale : grayscale,
                    title : conf.title || layerInfo._title,
                    description : conf.description || layerInfo._description,
                    legends : conf.legends || layerInfo._legends,
                    metadata : conf.metadata || layerInfo._metadata,
                    quicklookUrl : conf.quicklookUrl || layerInfo._quicklookUrl,
                    thumbnail : conf.thumbnail || layerInfo._thumbnail,
                    producer : conf.producer || layerInfo._producer
                };
                this._layers[id] = layerOptions;
            }
        }

        /**
         * div that will contain layers list
         * @private
         */
        this._layerListContainer = null;
        /**
         * counter of layers in layerSwitcher control
         * @private
         */
        this._layerSwitcherCounter = null;
        /**
         * button to show/hide layerSwitcher control
         * @private
         */
        this._showLayerSwitcherButton = null;


        /**
         * event triggered when a property is modified
         * @event layerswitcher:propertychange
         * @defaultValue "layerswitcher:propertychange"
         * @group Events
         * @param {Object} type - event
         * @param {Object} layer - layer
         * @param {string} key - Nom de la propriété modifiée.
         * Valeurs documentées et gérées nativement : `title`, `description`, `producer`, `display`.
         * @param {string|boolean|null} value - Nouvelle valeur de la propriété.
         * @param {Object} target - instance LayerSwitcher
         * @public
         * @example
         * LayerSwitcher.on("layerswitcher:propertychange", function (e) {
         *   console.log(e.layer);
         * })
         *
         * @example
         * layer.set("title", "Orthophoto");
         * layer.set("description", "Photographies aériennes");
         * layer.set("producer", "IGN");
         * layer.set("display", false); // masque uniquement l'entrée du gestionnaire
         */
        this.PROPERTY_CHANGE_EVENT = "layerswitcher:propertychange";
        /**
         * event triggered when a layer is added
         * @event layerswitcher:add
         * @defaultValue "layerswitcher:add"
         * @group Events
         * @param {Object} type - event
         * @param {Object} layer - layer
         * @param {Object} target - instance LayerSwitcher
         * @public
         * @example
         * LayerSwitcher.on("layerswitcher:add", function (e) {
         *   console.log(e.layer);
         * })
         */
        this.ADD_LAYER_EVENT = "layerswitcher:add";
        /**
         * event triggered when a layer is removed
         * @event layerswitcher:remove
         * @defaultValue "layerswitcher:remove"
         * @group Events
         * @param {Object} type - event
         * @param {Object} layer - layer
         * @param {Object} target - instance LayerSwitcher
         * @public
         * @example
         * LayerSwitcher.on("layerswitcher:remove", function (e) {
         *   console.log(e.layer);
         * })
         */
        this.REMOVE_LAYER_EVENT = "layerswitcher:remove";
        /**
         * event triggered when a layer is locked
         * @event layerswitcher:lock
         * @defaultValue "layerswitcher:lock"
         * @group Events
         * @param {Object} type - event
         * @param {Object} layer - layer
         * @param {Object} target - instance LayerSwitcher
         * @public
         * @example
         * LayerSwitcher.on("layerswitcher:lock", function (e) {
         *   console.log(e.layer);
         * })
         */
        this.LOCK_LAYER_EVENT = "layerswitcher:lock";
        /**
         * event triggered when a layer extent is changed
         * @event layerswitcher:extent
         * @defaultValue "layerswitcher:extent"
         * @group Events
         * @param {Object} extent - extent (map projection)
         * @param {Object} layer - layer
         * @param {String} error - error
         * @param {Object} target - instance LayerSwitcher
         * @public
         * @example
         * LayerSwitcher.on("layerswitcher:extent", function (e) {
         *   console.log(e.layer);
         * })
         */
        this.EXTENT_LAYER_EVENT = "layerswitcher:extent";
        /**
         * event triggered when a layer is edited
         * @event layerswitcher:edit
         * @defaultValue "layerswitcher:edit"
         * @group Events
         * @param {Object} type - event
         * @param {Object} layer - layer
         * @param {Object} options - layer options
         * @param {Object} target - instance LayerSwitcher
         * @public
         * @example
         * LayerSwitcher.on("layerswitcher:edit", function (e) {
         *   console.log(e.layer);
         * })
         */
        this.EDIT_LAYER_EVENT = "layerswitcher:edit";
        /**
         * event triggered when a custom action is called
         * @event layerswitcher:custom
         * @defaultValue "layerswitcher:custom"
         * @group Events
         * @param {Object} type - event
         * @param {String} action - label name
         * @param {Object} layer - layer
         * @param {Object} options - layer options
         * @param {Object} target - instance LayerSwitcher
         * @public
         * @example
         * LayerSwitcher.on("layerswitcher:custom", function (e) {
         *   console.log(e.layer);
         * })
         */
        this.CUSTOM_LAYER_EVENT = "layerswitcher:custom";
        /**
         * event triggered when an header button is clicked
         * @event layerswitcher:header:button
         * @defaultValue "layerswitcher:header:button"
         * @group Events
         * @param {Object} type - event
         * @param {String} action - label name
         * @param {Object} target - instance LayerSwitcher
         * @public
         * @example
         * LayerSwitcher.on("layerswitcher:header:button", function (e) {
         *   console.log(e.action, e.target);
         * })
         */
        this.HEADER_BUTTON_EVENT = "layerswitcher:header:button";
        /**
         * event triggered when a layer opacity is changed
         * @event layerswitcher:change:opacity
         * @defaultValue "layerswitcher:change:opacity"
         * @group Events
         * @param {Object} type - event
         * @param {Object} layer - layer
         * @param {Object} opacity - new opacity value
         * @param {Object} target - instance LayerSwitcher
         * @public
         * @example
         * LayerSwitcher.on("layerswitcher:change:opacity", function (e) {
         *   console.log(e.layer, e.opacity);
         * })
         */
        this.CHANGE_LAYER_OPACITY_EVENT = "layerswitcher:change:opacity";
        /**
         * event triggered when a layer visibility is changed
         * @event layerswitcher:change:visibility
         * @defaultValue "layerswitcher:change:visibility"
         * @group Events
         * @param {Object} type - event
         * @param {Object} layer - layer
         * @param {Object} visibility - new visibility value
         * @param {Object} target - instance LayerSwitcher
         * @public
         * @example
         * LayerSwitcher.on("layerswitcher:change:visibility", function (e) {
         *   console.log(e.layer, e.visibility);
         * })
         */
        this.CHANGE_LAYER_VISIBILITY_EVENT = "layerswitcher:change:visibility";
        /**
         * event triggered when a layer grayscale is changed
         * @event layerswitcher:change:grayscale
         * @defaultValue "layerswitcher:change:grayscale"
         * @group Events
         * @param {Object} type - event
         * @param {Object} layer - layer
         * @param {Object} grayscale - new grayscale value
         * @param {Object} target - instance LayerSwitcher
         * @public
         * @example
         * LayerSwitcher.on("layerswitcher:change:grayscale", function (e) {
         *   console.log(e.layer, e.grayscale);
         * })
         */
        this.CHANGE_LAYER_GRAYSCALE_EVENT = "layerswitcher:change:grayscale";
        /**
         * event triggered when a layer is locked or unlocked
         * @event layerswitcher:change:locked
         * @defaultValue "layerswitcher:change:locked"
         * @group Events
         * @param {Object} type - event
         * @param {Object} layer - layer
         * @param {Object} locked - new locked value
         * @param {Object} target - instance LayerSwitcher
         * @public
         * @example
         * LayerSwitcher.on("layerswitcher:change:locked", function (e) {
         *   console.log(e.layer, e.locked);
         * })
         */
        this.CHANGE_LAYER_LOCKED_EVENT = "layerswitcher:change:locked";
        /**
         * event triggered when a layer is selected
         * @event layerswitcher:change:selected
         * @defaultValue "layerswitcher:change:selected"
         * @group Events
         * @param {Object} type - event
         * @param {Object} layer - new selected layer
         * @param {Object} previous - old selected layer (null if there was no selected layer before)
         * @param {Object} target - instance LayerSwitcher
         * @public
         * @example
         * LayerSwitcher.on("layerswitcher:change:selected", function (e) {
         *   console.log(e, e.layer, e.previous);
         * })
         */
        this.CHANGE_LAYER_SELECTED_EVENT = "layerswitcher:change:selected";
    }

    /**
     * Create control main container (called by constructor)
     *
     * @returns {HTMLElement} container - control container
     * @private
     */
    _initContainer () {
        // creation du container principal
        var container = this._createMainContainerElement();

        // ajout dans le container principal d'affichage des layers
        var input = this._createMainLayersShowElement();
        container.appendChild(input);

        // gestion du mode "collapsed"
        if (!this.collapsed) {
            input.checked = "checked";
            this.collapsed = false;
        } else {
            this.collapsed = true;
        }

        // on ajoute un écouteur d'évènement sur le bouton (checkbox) de dépliement/repliement des couches,
        // pour modifier la propriété this.collapsed quand on clique dessus
        var context = this;
        // event listener
        var changeCollapsed = function (e) {
            this.collapsed = !e.target.checked;
            // on génère nous même l'evenement OpenLayers de changement de pté
            // (utiliser layerSwitcher.on("change:collapsed", function ) pour s'abonner à cet évènement)
            this.dispatchEvent("change:collapsed");
        };
        input.addEventListener(
            "click",
            function (e) {
                changeCollapsed.call(context, e);
            }
        );

        // ajout dans le container principal du picto du controle
        var picto = this._showLayerSwitcherButton = this._createMainPictoElement();
        container.appendChild(picto);

        // ajout du compteur de couches
        container.classList.add("GplayerSwitcher-counterRemoved");
        if (this.options.counter) {
            container.classList.remove("GplayerSwitcher-counterRemoved");
            container.classList.add("GplayerSwitcher-counterAdded");
            var counter = this._layerSwitcherCounter =  this._createMainCounterLayersElement();
            picto.appendChild(counter);
        }

        // ajout dans le container principal de la liste des layers
        var divL = this._createMainLayersElement();
        container.appendChild(divL);

        // header ?
        if (this.options.panel) {
            // header
            var panelHeader = this._createPanelHeaderElement({
                icon : "ign-layerswitcher",
                title : "Couches",
                btnClassForClose : "GPshowLayersListPicto",
            });
            divL.appendChild(panelHeader);
        }

        var div = this._createMainLayersDivElement();
        divL.appendChild(div);

        // Bouton de header
        if (this.options.headerButtons.length) {
            let bodyHeader = this._createHeaderButtonsDivElement();

            let btnsGroup = this._createButtonsGroupElement({
                className : "GPbodyHeaderBtnsGroup",
                size : "sm",
            });
            this.options.headerButtons.forEach(opt => {
                let btn = this._createButtonHeaderElement(opt);
                btnsGroup.appendChild(btn);
            });

            bodyHeader.appendChild(btnsGroup);
            div.appendChild(bodyHeader);
        }

        var layerList = this._layerListContainer = this._createMainLayerListElement();
        div.appendChild(layerList);
        // creation du mode draggable
        this._createDraggableElement(layerList, this);

        // ajout dans le container principal du panneau d'information
        var divI = this._createMainInfoElement();
        var divD = this._createMainInfoDivElement();
        divI.appendChild(divD);
        container.appendChild(divI);

        // ajout dans le container principal du panneau des styles
        var divS = this._createMainStyleElement();
        var divSd = this._createMainStyleDivElement();
        divS.appendChild(divSd);
        container.appendChild(divS);

        return container;
    }

    /**
     * Add all map layers to control main container
     *
     * @param {Map} map - Map object, to which control is added
     * @private
     */
    _addMapLayers (map) {
        this._layersIndex = {};

        // on parcourt toutes les couches de la carte, pour les ajouter à la liste du controle si ce n'est pas déjà le cas.
        // idée : le layerSwitcher doit représenter l'ensemble des couches de la carte.
        map.getLayers().forEach((layer) => {
            // ajout des couches de la carte à la liste
            var id = null;
            // si elles ont déjà un identifiant (gpLayerId), on le récupère, sinon on en crée un nouveau, en incrémentant this_layerId.
            if (!layer.hasOwnProperty("gpLayerId")) {
                id = this._layerId;
                layer.gpLayerId = id;
                this._layerId++;
            } else {
                id = layer.gpLayerId;
            }

            var layerInfos = this.getLayerInfo(layer) || {};
            if (!this._layers[id]) {
                // si la couche n'est pas encore dans la liste des layers (this._layers), on l'ajoute
                var opacity = layer.getOpacity();
                var visibility = layer.getVisible();
                var grayscale = layer.get("grayscale");
                var locked = layer.get("locked");
                var isInRange = this.isInRange(layer, map);
                var layerOptions = {
                    layer : layer,
                    id : id,
                    name : layer.name, // only geoportal layers
                    service : layer.service, // only geoportal layers
                    opacity : opacity != null ? opacity : 1,
                    visibility : visibility != null ? visibility : true,
                    grayscale : grayscale,
                    locked : locked,
                    inRange : isInRange != null ? isInRange : true,
                    producer : layerInfos._producer || null,
                    thumbnail : layerInfos._thumbnail || null,
                    title : layerInfos._title || id,
                    description : layerInfos._description || null,
                    legends : layerInfos._legends || [],
                    metadata : layerInfos._metadata || [],
                    quicklookUrl : layerInfos._quicklookUrl || null
                };
                this._layers[id] = layerOptions;
            } else {
                // si elle existe déjà, on met à jour ses informations (visibility, opacity, inRange)
                this._layers[id].opacity = layer.getOpacity();
                this._layers[id].visibility = layer.getVisible();
                this._layers[id].grayscale = layer.get("grayscale");
                this._layers[id].locked = layer.get("locked");
                this._layers[id].inRange = this.isInRange(layer, map);
            }
            // on met à jour le compteur
            this._updateLayerCounter();

            // Ajout de listeners sur les changements d'opacité, visibilité
            this._bindLayerListeners(id);
            var self = this;
            setTimeout(() => {
                self._updateLayerGrayScale({
                    target : {
                        gpLayerId : id
                    }
                });
            }, 0);
            // récupération des zindex des couches s'ils existent, pour les ordonner.
            if (layer.getZIndex !== undefined) {
                var layerIndex = layer.getZIndex() || 0; // FIXME le zIndex peut être undefined !? donc par defaut à 0 !
                if (!this._layersIndex[layerIndex] || !Array.isArray(this._layersIndex[layerIndex])) {
                    this._layersIndex[layerIndex] = [];
                }
                this._layersIndex[layerIndex].push(this._layers[id]);
            };
        });

        // on récupère l'ordre d'affichage des couches entre elles dans la carte, à partir de zindex.
        for (var zindex in this._layersIndex) {
            if (this._layersIndex.hasOwnProperty(zindex)) {
                var layers = this._layersIndex[zindex];
                for (var l = 0; l < layers.length; l++) { // à ce stade layers[l] est une couche de this._layers.
                    // on conserve l'ordre des couches : la première est celle qui se situe tout en haut, et la dernière est le "fond de carte"
                    this._layersOrder.unshift(layers[l]);
                    // et on réordonne les couches avec des zindex, uniques.
                    this._lastZIndex++;
                    layers[l].layer.setZIndex(this._lastZIndex);
                    this._bindLayerZIndexListener(layers[l].layer.gpLayerId, "_initContainer");
                }
            }
        }

        // on ajoute les div correspondantes aux différentes couches (dans l'ordre inverse d'affichage) dans le controle.
        for (var j = 0; j < this._layersOrder.length; j++) {
            var layerOptions = this._layersOrder[j];
            var layerDiv = this._createLayerDiv(layerOptions);
            layerDiv.dataset.sortableId = layerOptions.id;
            const layerDivId = "#" + layerDiv.id;
            // on ajoute la div seulement si elle n'existe pas
            if (!this._layerListContainer.querySelector(layerDivId)) {
                this._layerListContainer.appendChild(layerDiv);
            } else {
                // La div est déjà ajoutée, on la garde en mémoire
                layerDiv = this._layerListContainer.querySelector(layerDivId);
            }
            // on stocke la div dans les options de la couche, pour une éventuelle réorganisation (setZIndex par ex)
            this._layers[layerOptions.id].div = layerDiv;
        }

        // Sélectionne la première couche (si aucune couche sélectionnée)
        const layerValues = Object.values(this._layers);
        if (!this.getSelectedLayer() && layerValues.length > 0) {
            this.setSelectedLayer(layerValues[layerValues.length - 1].layer, true);
        }
    }

    /**
     * create layer div (to append to control DOM element).
     *
     * @param {Object} layerOptions - layer options (id, title, description, legends, metadata, quicklookUrl ...)
     *
     * @returns {HTMLElement} DOM element
     *
     * @private
     */
    _createLayerDiv (layerOptions) {
        var isLegends = layerOptions.legends && layerOptions.legends.length !== 0;
        var isMetadata = layerOptions.metadata && layerOptions.metadata.length !== 0;
        var isQuicklookUrl = layerOptions.quicklookUrl;
        // on n'affiche les informations que si elles sont renseignées
        // (pour ne pas avoir un panneau vide)
        if (isLegends || isMetadata || isQuicklookUrl) {
            layerOptions.displayInformationElement = true;
        }

        // Couche editable ?
        layerOptions.editable = false;
        // information sur le type de couche : vecteur
        if (this.options.allowEdit) {
            if (layerOptions.layer instanceof VectorLayer || layerOptions.layer instanceof VectorTileLayer) {
                layerOptions.editable = true;
            }
        }

        // Couche grisable ?
        layerOptions.grayable = false;
        // information sur le type de couche : raster
        if (this.options.allowGrayScale) {
            if (layerOptions.layer instanceof TileLayer || layerOptions.layer instanceof VectorTileLayer) {
                layerOptions.grayable = true;
            }
        }

        // Déplacement couche
        layerOptions.draggable = false;
        if (this.options.allowDraggable) {
            layerOptions.draggable = true;
        }
        // Suppression autorisée
        layerOptions.deletable = false;
        if (this.options.allowDelete) {
            layerOptions.deletable = true;
        }
        // Ajout de fonctionnalités utilisateurs sur la couche
        layerOptions.advancedTools = this.options.advancedTools;

        // ajout d'une div pour cette layer dans le control
        var layerDiv = this._createContainerLayerElement(layerOptions, this.options.allowTooltips);

        // La propriété "display" ne pilote que la visibilité dans le gestionnaire.
        if (!this.shouldDisplayLayerInSwitcher(layerOptions.layer)) {
            layerDiv.classList.add("gpf-hidden", "GPelementHidden");
        }

        if (!layerOptions.inRange) {
            layerDiv.classList.add("outOfRange");
        }

        return layerDiv;
    }

    // ################################################################### //
    // ######################### DOM events ############################## //
    // ################################################################### //

    /**
     * ...
     *
     * @method onShowLayerSwitcherClick
     * @param { event } e évènement associé au clic
     * @private
     */
    onShowLayerSwitcherClick (e) {
        if (e.target.ariaPressed === "true") {
            this.onPanelOpen();
        }
        var opened = this._showLayerSwitcherButton.ariaPressed;
        this.collapsed = !(opened === "true");// on génère nous même l'evenement OpenLayers de changement de propriété
        // (utiliser mousePosition.on("change:collapsed", function(e) ) pour s'abonner à cet évènement)
        this.dispatchEvent("change:collapsed");
        // on recalcule la position
        if (this.options.position && !this.collapsed) {
            this.updatePosition(this.options.position);
        }
    }

    /**
     * update layer counter
     * @private
     */
    _updateLayerCounter () {
        if (this._layerSwitcherCounter) {
            // on exclut les couches masquées (display === false) du compteur
            const count = Object.values(this._layers).filter(
                (opts) => opts.layer && this.shouldDisplayLayerInSwitcher(opts.layer)
            ).length;
            this._layerSwitcherCounter.innerHTML = count;
        }
    }

    /**
     * Change layer opacity on layer opacity picto click
     *
     * @param {Object} e - event
     * @private
     */
    _onChangeLayerOpacity (e) {
        e.target.parentNode.style.setProperty("--progress-right", e.target.value + "%");
        var divId = e.target.id; // ex GPvisibilityPicto_ID_26
        var layerID = SelectorID.index(divId); // ex. 26
        var layer = this._layers[layerID].layer;

        var opacityValue = e.target.value;
        var opacityId = document.getElementById(this._addUID("GPopacityValue_ID_" + layerID));
        opacityId.innerText = opacityValue + "%";

        layer.setOpacity(opacityValue / 100);
    }

    /**
     * Add listeners on layer changes (opacity, visibility, grayscale, locked, properties).
     * Listeners already added for this layer are removed first, to avoid duplicates.
     *
     * @param {Number} id - layer id (gpLayerId)
     * @private
     */
    _bindLayerListeners (id) {
        var layerOptions = this._layers[id];
        if (!layerOptions) {
            return;
        }
        // on stocke les clés sur la couche, pour pouvoir les supprimer au retrait de cette couche
        var previous = layerOptions.listenerKeys || [];
        olObservableUnByKey(previous);
        this._traceLayerListeners("unbind", id, "layer", previous.length, "_bindLayerListeners (nettoyage)");
        var layer = layerOptions.layer;
        layerOptions.listenerKeys = [
            layer.on("change:opacity", (e) => this._updateLayerOpacity(e)),
            layer.on("change:visible", (e) => this._updateLayerVisibility(e)),
            layer.on("change:grayscale", (e) => this._updateLayerGrayScale(e)),
            layer.on("change:locked", (e) => this._updateLayerLocked(e)),
            layer.on("propertychange", (e) => this._updateGenericProperty(e))
        ];
        this._traceLayerListeners("bind", id, "layer", layerOptions.listenerKeys.length, "_bindLayerListeners");
    }

    /**
     * Remove all listeners added on a layer by the control (including zIndex listener).
     *
     * @param {Number} id - layer id (gpLayerId)
     * @private
     */
    _unbindLayerListeners (id) {
        var layerOptions = this._layers[id];
        if (!layerOptions) {
            logger.warn("[LayerSwitcher] ANOMALIE " + this._getLayerLabel(id) + " : désabonnement demandé sur une couche non suivie");
            return;
        }
        var keys = layerOptions.listenerKeys || [];
        olObservableUnByKey(keys);
        layerOptions.listenerKeys = null;
        this._traceLayerListeners("unbind", id, "layer", keys.length, "_unbindLayerListeners");
        this._unbindLayerZIndexListener(id, "_unbindLayerListeners");
    }

    /**
     * Add the zIndex listener on a layer, only if it is not already bound.
     *
     * @param {Number} id - layer id (gpLayerId)
     * @param {String} [origin] - calling context, for logging purpose
     * @private
     */
    _bindLayerZIndexListener (id, origin) {
        var layerOptions = this._layers[id];
        if (!layerOptions || layerOptions.onZIndexChangeEvent != null) {
            return;
        }
        layerOptions.onZIndexChangeEvent = layerOptions.layer.on(
            "change:zIndex",
            () => this._updateLayersOrder()
        );
        this._traceLayerListeners("bind", id, "zindex", 1, origin);
    }

    /**
     * Remove the zIndex listener of a layer.
     *
     * @param {Number} id - layer id (gpLayerId)
     * @param {String} [origin] - calling context, for logging purpose
     * @private
     */
    _unbindLayerZIndexListener (id, origin) {
        var layerOptions = this._layers[id];
        if (!layerOptions) {
            return;
        }
        var bound = layerOptions.onZIndexChangeEvent != null;
        olObservableUnByKey(layerOptions.onZIndexChangeEvent);
        layerOptions.onZIndexChangeEvent = null;
        this._traceLayerListeners("unbind", id, "zindex", bound ? 1 : 0, origin);
    }

    /**
     * Trace des abonnements (ajout / retrait) posés sur une couche,
     * afin de vérifier leur cohérence : les compteurs doivent revenir à 0 au retrait de la couche.
     *
     * @param {String} action - "bind" ou "unbind"
     * @param {Number} id - layer id (gpLayerId)
     * @param {String} kind - "layer" (évènements de la couche) ou "zindex"
     * @param {Number} count - nombre d'abonnements concernés
     * @param {String} [origin] - méthode appelante
     * @private
     */
    _traceLayerListeners (action, id, kind, count, origin) {
        if (!this._listenersTrace) {
            this._listenersTrace = {};
        }
        var trace = this._listenersTrace[id] = this._listenersTrace[id] || {
            layer : 0,
            zindex : 0
        };
        if (count === 0) {
            return;
        }
        trace[kind] += (action === "bind") ? count : -count;

        var verbe = (action === "bind") ? "ABONNEMENT   " : "DESABONNEMENT";
        var signe = (action === "bind") ? "+" : "-";
        var cible = (kind === "zindex") ? "zIndex" : "evt couche";
        logger.debug(
            "[LayerSwitcher] " + verbe + " " + this._getLayerLabel(id) +
            " : " + signe + count + " " + cible +
            " (via " + (origin || "?") + ")" +
            " => reste " + trace.layer + " evt + " + trace.zindex + " zIndex"
        );

        if (trace.layer < 0 || trace.zindex < 0) {
            logger.warn("[LayerSwitcher] ANOMALIE " + this._getLayerLabel(id) + " : plus de désabonnements que d'abonnements", trace);
        }
        if (trace.zindex > 1) {
            logger.warn("[LayerSwitcher] ANOMALIE " + this._getLayerLabel(id) + " : abonnement zIndex dupliqué", trace);
        }
    }

    /**
     * Libellé lisible d'une couche pour les traces : `couche 12 "Plan IGN"`
     *
     * @param {Number} id - layer id (gpLayerId)
     * @returns {String} libellé
     * @private
     */
    _getLayerLabel (id) {
        var layerOptions = this._layers[id];
        var title = layerOptions ? (layerOptions.title || layerOptions.name || "?") : "couche retirée";
        return "couche " + id + " \"" + title + "\"";
    }

    /**
     * Bilan lisible des abonnements posés par le contrôle sur les couches :
     * une couche suivie doit avoir 5 evt + 1 zIndex, une couche retirée doit être à 0.
     * Les traces des couches retirées et soldées sont purgées.
     *
     * @returns {Array} détail par couche : { id, title, events, zindex, tracked, status }
     * @private
     */
    _getLayerListenersReport () {
        var lines = [];
        var anomalies = 0;
        for (var id in this._listenersTrace) {
            var trace = this._listenersTrace[id];
            var tracked = !!this._layers[id];
            var status = "OK";
            if (tracked && (trace.layer !== 5 || trace.zindex !== 1)) {
                status = "ANOMALIE : couche suivie mais abonnements incomplets";
            }
            if (!tracked && (trace.layer !== 0 || trace.zindex !== 0)) {
                status = "ANOMALIE : couche retirée mais abonnements résiduels (fuite)";
            }
            if (status !== "OK") {
                anomalies++;
            }
            lines.push({
                id : id,
                title : this._getLayerLabel(id),
                events : trace.layer,
                zindex : trace.zindex,
                tracked : tracked,
                status : status
            });
            // purge des couches retirées et soldées
            if (!tracked && trace.layer === 0 && trace.zindex === 0) {
                delete this._listenersTrace[id];
            }
        }

        logger.debug("[LayerSwitcher] BILAN abonnements : " + Object.keys(this._layers).length +
            " couche(s) suivie(s), " + anomalies + " anomalie(s)");
        lines.forEach((line) => {
            logger.debug("    " + line.title +
                " : " + line.events + " evt + " + line.zindex + " zIndex" +
                " | " + (line.tracked ? "suivie" : "retirée") +
                " | " + line.status);
        });
        return lines;
    }

    /**
     * Update picto opacity value on layer opacity change
     *
     * @param {Object} e - event
     * @fires layerswitcher:change:opacity {@link LayerSwitcher#CHANGE_LAYER_OPACITY_EVENT}
     * @private
     */
    _updateLayerOpacity (e) {
        var id = e.target.gpLayerId;
        if (!this._layers[id]) {
            return;
        }
        var opacity = e.target.getOpacity();
        if (opacity > 1) {
            opacity = 1;
        }
        if (opacity < 0) {
            opacity = 0;
        }

        var layerOpacityInput = document.getElementById(this._addUID("GPopacityValueDiv_ID_" + id));
        if (layerOpacityInput) {
            layerOpacityInput.value = Math.round(opacity * 100);
        }

        var layerOpacitySpan = document.getElementById(this._addUID("GPopacityValue_ID_" + id));
        if (layerOpacitySpan) {
            layerOpacitySpan.innerHTML = Math.round(opacity * 100) + "%";
        }

        /**
         * event triggered when an opacity layer is changed
         * @event layerswitcher:change:opacity
         */
        this.dispatchEvent({
            type : this.CHANGE_LAYER_OPACITY_EVENT,
            opacity : opacity,
            layer : this._layers[id]
        });
    }

    /**
     * Change layer visibility on layer visibility picto click
     *
     * @param {Object} e - event
     * @private
     */
    _onVisibilityLayerClick (e) {
        var divId = e.target.id; // ex GPvisibilityPicto_ID_26
        var layerID = SelectorID.index(divId); // ex. 26
        var layer = this._layers[layerID].layer;
        layer.setVisible((e.target.ariaPressed === "true"));
    }

    /**
     * Change picto visibility on layer visibility change
     *
     * @param {Object} e - event
     * @fires layerswitcher:change:visibility {@link LayerSwitcher#CHANGE_LAYER_VISIBILITY_EVENT}
     * @private
     */
    _updateLayerVisibility (e) {
        var id = e.target.gpLayerId;
        if (!this._layers[id]) {
            return;
        }
        var visible = e.target.getVisible();
        var layerVisibility = document.getElementById(this._addUID("GPvisibilityPicto_ID_" + id));
        if (layerVisibility) {
            layerVisibility.ariaPressed = visible;
        }

        /**
         * event triggered when an visibility layer is changed
         * @event layerswitcher:change:visibility
         */
        this.dispatchEvent({
            type : this.CHANGE_LAYER_VISIBILITY_EVENT,
            visibility : visible,
            layer : this._layers[id]
        });
    }

    /**
     * Change layer style on mapbox layer dialog
     *
     * @param {Object} e - event
     * @private
     */
    _onChangeStyleLayerClick (e) {
        var id = e.target.id; // ex GPvisibilityPicto_ID_26
        var layerID = SelectorID.index(id); // ex. 26
        var layer = this._layers[layerID].layer;

        layer.set("grayscale", false);
        var divId = e.target.id; // ex GPvisibilityPicto_ID_26
        var layerID = SelectorID.index(divId); // ex. 26
        var greyscaleBtn = document.getElementById(this._addUID("GPgreyscale_ID_" + layerID));
        if (greyscaleBtn) {
            greyscaleBtn.classList.add("GPlayerGreyscaleOff");
            greyscaleBtn.classList.remove("GPlayerGreyscaleOn");
        }

        layer.styleUrl = e.target.value;
        layer.styleName = e.target.dataset.name;
        layer.setStyleMapBox()
            .then(() => {
                layer.setProperties({
                    "title" : layer.getSource()._title || layer.styleName || layer.styleTitle,
                });
            });

        /**
         * event triggered when an select style is changed
         *
         * @event layerswitcher:change:style
         * @property {Object} type - event
         * @property {String} name - name
         * @property {String} url - url
         * @property {Object} layer - layer
         * @property {Object} target - instance LayerSwitcher
         * @example
         * LayerSwitcher.on("layerswitcher:change:style", function (e) {
         *   console.log(e.url);
         * })
         */
        this.dispatchEvent({
            type : "layerswitcher:change:style",
            name : layer.styleName,
            url : layer.styleUrl,
            layer : this._layers[layerID]
        });
    }

    /**
     * Change layers order in layerswitcher (control container) on a layer index change (on map) or when a layer is added to a specific zindex
     * @todo fires layerswitcher:change:zindex
     * @private
     */
    _updateLayersOrder () {
        // info :
        // 1. on récupère les zindex et les couches associées dans un tableau associatif (objet)
        // 2. on réordonne les couche selon leur index : on leur attribue de nouveaux zindex uniques
        // 3. on vide le container des layers, et rajoute les div des couches dans l'ordre décroissant des zindex

        var map = this.getMap();
        if (!map) {
            return;
        }
        this._layersIndex = {};
        var layerIndex;
        var id;

        // on parcourt toutes les couches pour récupérer leur ordre :
        // on stocke les couches dans un tableau associatif ou les clés sont les zindex, et les valeurs sont des tableaux des couches à ce zindex.
        map.getLayers().forEach(
            (layer) => {
                id = layer.gpLayerId;

                // on ignore les couches non suivies (par ex. ajoutées à la carte sans passer par le LayerSwitcher)
                if (!this._layers[id]) {
                    return;
                }

                // on commence par désactiver temporairement l'écouteur d'événements sur le changement de zindex.
                this._unbindLayerZIndexListener(id, "_updateLayersOrder");

                // on ajoute la couche dans le tableau (de l'objet this._layersIndex) correspondant à son zindex
                layerIndex = null;
                if (layer.getZIndex !== undefined) {
                    layerIndex = layer.getZIndex();
                    if (!this._layersIndex[layerIndex] || !Array.isArray(this._layersIndex[layerIndex])) {
                        this._layersIndex[layerIndex] = [];
                    }
                    this._layersIndex[layerIndex].push(this._layers[id]);
                };
            }
        );

        // on réordonne les couches entre elles dans la carte, à partir des zindex stockés ci-dessus.
        this._lastZIndex = 0;
        this._layersOrder = [];
        for (var zindex in this._layersIndex) {
            if (this._layersIndex.hasOwnProperty(zindex)) {
                var layers = this._layersIndex[zindex];
                for (var l = 0; l < layers.length; l++) { // à ce stade layers[l] est une couche de this._layers.
                    // on conserve l'ordre des couches : la première est celle qui se situe tout en haut, et la dernière est le "fond de carte"
                    this._layersOrder.unshift(layers[l]);
                    // et on réordonne les couches avec des zindex, uniques.
                    this._lastZIndex++;
                    // layers[l].layer.setZIndex(lastZIndex);
                    // et on réactive l'écouteur d'événement sur les zindex
                    this._bindLayerZIndexListener(layers[l].layer.gpLayerId, "_updateLayersOrder");
                }
            }
        }

        if (this._layerListContainer) {
            // on vide le container précédent
            for (let index = 0; index < this._layerListContainer.childNodes.length; index++) {
                const element = this._layerListContainer.childNodes[index];
                if (element.id === "") {
                    continue;
                }
                element.remove();
            }
            // et on rajoute les div correspondantes aux différentes couches, dans l'ordre décroissant des zindex
            for (var j = 0; j < this._layersOrder.length; j++) {
                var layerOptions = this._layersOrder[j];
                this._layerListContainer.appendChild(layerOptions.div);
            }
        } else {
            logger.log("[ol.control.LayerSwitcher] _updateLayersOrder : layer list container not found to update layers order ?!");
        }
    }

    /**
     * Open layer information panel on picto click
     *
     * @param {Event} e - MouseEvent
     * @private
     */
    _onOpenLayerInfoClick (e) {
        var id = e.target.id; // ex GPvisibilityPicto_ID_26
        var layerID = SelectorID.index(id); // ex. 26
        var layerOptions = this._layers[layerID];

        var panel;
        var info;

        // Close layer info panel
        var divId = document.getElementById(e.target.id);
        if (divId.classList.contains("GPlayerInfoOpened")) {
            divId.classList.remove("GPlayerInfoOpened");
            divId.classList.add("GPlayerInfoClosed");

            panel = document.getElementById(this._addUID("GPlayerInfoPanel"));
            panel.classList.remove("GPlayerInfoPanelOpened", "gpf-visible");
            panel.classList.add("GPlayerInfoPanelClosed", "gpf-hidden");

            info = document.getElementById(this._addUID("GPlayerInfoContent"));
            if (info) {
                info.parentNode.remove();
            }
            return;
        }

        // Open layer info panel
        if (divId.classList.contains("GPlayerInfoClosed")) {
            divId.classList.remove("GPlayerInfoClosed");
            divId.classList.add("GPlayerInfoOpened");
        }

        panel = document.getElementById(this._addUID("GPlayerInfoPanel"));
        panel.classList.remove("GPlayerInfoPanelClosed", "gpf-hidden");
        panel.classList.add("GPlayerInfoPanelOpened", "gpf-visible");

        info = document.getElementById(this._addUID("GPlayerInfoContent"));
        if (info) {
            info.parentNode.remove();
        }

        // on récupère les infos associées au layer pour mettre dynamiquement le contenu du panel d'informations
        var obj = {
            id : id,
            title : layerOptions.title,
            description : layerOptions.description,
            quicklookUrl : layerOptions.quicklookUrl,
            metadata : layerOptions.metadata,
            legends : layerOptions.legends
        };
        // get layer max scale denominator
        var maxResolution = layerOptions.layer.getMaxResolution();
        if (maxResolution === Infinity) {
            obj._maxScaleDenominator = 560000000;
        } else {
            obj._maxScaleDenominator = Math.round(maxResolution / 0.00028);
        }
        var infoLayer = this._createContainerLayerInfoElement(obj);
        panel.firstChild.appendChild(infoLayer);
    }

    /**
     * Open layer style select panel on picto click
     *
     * @param {Event} e - MouseEvent
     * @param {Array} styles - List of styles
     * @private
     */
    _onEditLayerStyleClick (e, styles) {
        var id = e.target.id; // ex GPvisibilityPicto_ID_26
        var layerID = SelectorID.index(id); // ex. 26
        var layerOptions = this._layers[layerID];

        var panel;
        var style;

        // Close layer style switch panel
        var divId = document.getElementById(e.target.id);
        if (divId.classList.contains("GPlayerStyleOpened")) {
            divId.classList.remove("GPlayerStyleOpened");
            divId.classList.add("GPlayerStyleClosed");

            panel = document.getElementById(this._addUID("GPlayerStylePanel"));
            panel.classList.remove("GPlayerStylePanelOpened", "gpf-visible");
            panel.classList.add("GPlayerStylePanelClosed", "gpf-hidden");

            style = document.getElementById(this._addUID("GPlayerStyleContent"));
            if (style) {
                style.parentNode.remove();
            }
            return;
        }

        // Open layer info panel
        if (divId.classList.contains("GPlayerStyleClosed")) {
            divId.classList.remove("GPlayerStyleClosed");
            divId.classList.add("GPlayerStyleOpened");
        }

        panel = document.getElementById(this._addUID("GPlayerStylePanel"));
        panel.classList.remove("GPlayerStylePanelClosed", "gpf-hidden");
        panel.classList.add("GPlayerStylePanelOpened", "gpf-visible");

        style = document.getElementById(this._addUID("GPlayerStyleContent"));
        if (style) {
            style.parentNode.remove();
        }

        // on récupère les infos associées au layer pour mettre dynamiquement le contenu du panel d'informations
        var obj = {
            id : layerID,
            div : id,
            styles : styles,
            layerInfo : layerOptions,
        };
        // get layer max scale denominator
        var maxResolution = layerOptions.layer.getMaxResolution();
        if (maxResolution === Infinity) {
            obj._maxScaleDenominator = 560000000;
        } else {
            obj._maxScaleDenominator = Math.round(maxResolution / 0.00028);
        }
        var styleLayer = this._createContainerLayerStyleElement(obj);
        panel.firstChild.appendChild(styleLayer);
    }

    /**
     * remove layer from layer switcher and map on picto click
     *
     * @param {Event} e - MouseEvent
     * @private
     */
    _onDropLayerClick (e) {
        var divId = e.target.id; // ex GPvisibilityPicto_ID_26
        var layerID = SelectorID.index(divId); // ex. 26
        var layer = this._layers[layerID].layer;

        // le retrait de la couche va déclencher l'ecouteur d'évenement,
        // et appeler this.removeLayer qui va supprimer la div.
        this.getMap().getLayers().remove(layer);
    }

    /**
     * edit layer
     *
     * @param {Event} e - MouseEvent
     * @fires layerswitcher:edit {@link LayerSwitcher#EDIT_LAYER_EVENT}
     * @private
     */
    _onEditLayerClick (e) {
        var divId = e.target.id; // ex GPvisibilityPicto_ID_26
        var layerID = SelectorID.index(divId); // ex. 26

        var options = this._layers[layerID];
        var layer = this._layers[layerID].layer;

        /**
         * event triggered when the edit button is clicked
         * @event layerswitcher:edit
         */
        this.dispatchEvent({
            type : this.EDIT_LAYER_EVENT,
            layer : layer,
            options : options
        });
    }

    /**
     * change layers order (on map) on drag and drop (on control container)
     *
     * @param {Event} e - CustomEvent
     * @private
     */
    _onEndDragAndDropLayerClick (e) {
        logger.trace(e);
        // INFO : e.oldIndex et e.newIndex marchent en mode AMD mais pas Bundle.
        var map = this.getMap();

        // on récupère l'ordre des div dans le contrôle pour réordonner les couches (avec zindex)
        var matchesLayers = document.querySelectorAll("div.GPlayerSwitcher_layer");
        var maxZIndex = matchesLayers.length;
        // on vide la liste ordonnée avant de la remplir avec l'ordre des couches selon les div.
        this._layersOrder = [];
        for (var i = 0; i < matchesLayers.length; i++) {
            var tag = matchesLayers[i].id;
            var id = SelectorID.index(tag);
            var layer = this._layers[id].layer;

            // on commence par désactiver temporairement l'écouteur d'événements sur le changement de zindex.
            this._unbindLayerZIndexListener(id, "_onDragAndDropLayerClick");

            if (layer.setZIndex) {
                // maxZIndex--;
                layer.setZIndex(maxZIndex);
                this._layersOrder.push(this._layers[id]);
                maxZIndex--;
            }

            // et on réactive l'écouteur d'événement sur les zindex
            this._bindLayerZIndexListener(id, "_onDragAndDropLayerClick");
        }

        // mise à jour de la visu
        map.updateSize();

        /**
         * event triggered when an position layer is changed
         *
         * @event layerswitcher:change:position
         * @property {Object} type - event
         * @property {Object} position - position
         * @property {Object} layer - layer
         * @property {Object} layers - layers sorted
         * @property {Object} target - instance LayerSwitcher
         * @example
         * LayerSwitcher.on("layerswitcher:change:position", function (e) {
         *   console.log(e.position);
         * })
         */
        this.dispatchEvent({
            type : "layerswitcher:change:position",
            position : e.newIndex,
            layer : this._layersOrder[e.newIndex],
            layers : this._layersOrder
        });
    }

    /**
     * change layers order (on map) on drag and drop (on control container)
     *
     * @param {Event} e - DragNDrop Event
     * @private
     */
    _onStartDragAndDropLayerClick (e) {
        logger.debug(e);
    }

    /**
     * update greyscale
     * @param {Event} e - Event
     * @fires layerswitcher:change:grayscale {@link LayerSwitcher#CHANGE_LAYER_GRAYSCALE_EVENT}
     * @private
     */
    _updateLayerGrayScale (e) {
        // fonction de conversion d'une image en n/b SEE: https://github.com/IGNF/geoportal-sdk/blob/316168e8de142627da59dff008cc4c4b308bf2c2/src/OpenLayers/OlMapLayers.js#L965
        function getGreyScaledDataUrl (img) {
            // FIXME : patch pour safari !?
            // ce patch cause des problemes sur Chrome v83+
            // img.crossOrigin = null;
            img.crossOrigin = "anonymous";

            var canvas = document.createElement("canvas");
            var ctx = canvas.getContext("2d");

            // si la taille est nulle, on force à une taille de tuile par defaut
            // afin d'eviter une exception !
            img.width = img.width || 256;
            img.height = img.height || 256;

            canvas.width = img.width;
            canvas.height = img.height;
            ctx.drawImage(img, 0, 0);

            var imageData = ctx.getImageData(0, 0, img.width, img.height);
            var data = imageData.data;

            for (var i = 0; i < data.length; i += 4) {
                var avg = (data[i] + data[i + 1] + data[i + 2]) / 3;
                data[i] = avg; // red
                data[i + 1] = avg; // green
                data[i + 2] = avg; // blue
            }

            ctx.putImageData(imageData, 0, 0);
            return canvas.toDataURL();
        };

        // fonction de conversion et de chargement d'une image en n/b
        function convertImagetoGreyScale (image, context) {
            // conversion en n/b
            var dataUrl = getGreyScaledDataUrl(image);

            // chargement d'une image vide intermediaire pour eviter
            // l'affichage d'images couleurs (pour certains navigateurs
            // le chargement de l'image n/b et plus long et l'image originale
            // apparait de manière transitoire)
            image.src = "";
            image.src = dataUrl;
        }

        // handler for event 'imageloadstart'
        function imageloadstartHandler (evt) {
            evt.image.getImage().crossOrigin = "Anonymous";
        };

        // handler for event 'tileloadstart'
        function tileloadstartHandler (evt) {
            evt.tile.getImage().crossOrigin = "Anonymous";
        };

        // handler for event 'imageloadend'
        function imageloadendHandler (evt) {
            convertImagetoGreyScale(evt.image.getImage(), evt.target);
        };

        // handler for event 'tileloadend'
        function tileloadendHandler (evt) {
            convertImagetoGreyScale(evt.tile.getImage(), evt.target);
        };

        // converts hex color to greyscale
        function toGrayscale (color) {
            if (!color || typeof color !== "string" || !color.startsWith("#")) {
                return color; // Return original if not a hex color
            }

            // Convert HEX to RGB
            const r = parseInt(color.slice(1, 3), 16);
            const g = parseInt(color.slice(3, 5), 16);
            const b = parseInt(color.slice(5, 7), 16);

            // Compute grayscale value
            const gray = Math.round(0.3 * r + 0.59 * g + 0.11 * b);
            const grayHex = gray.toString(16).padStart(2, "0");

            return `#${grayHex}${grayHex}${grayHex}`; // Return grayscale hex
        }

        // Function to modify the style
        async function applyGrayscaleStyle (layer) {
            var styleJson = await getStyle(layer);
            // Iterate over layers and modify colors
            styleJson.layers.forEach(lyr => {
                if (lyr.paint) {
                    Object.keys(lyr.paint).forEach(prop => {
                        let value = lyr.paint[prop];

                        // Handle zoom-dependent color stops
                        if (Array.isArray(value) && value[0] === "interpolate" && value[2] === "zoom") {
                            // Interpolate function: Modify colors in the stops array
                            for (let i = 4; i < value.length; i += 2) {
                                value[i] = toGrayscale(value[i]); // Convert color
                            }
                        } else if (Array.isArray(value) && value[0] === "step") {
                            // Step function: Modify each step's color value
                            for (let i = 2; i < value.length; i += 2) {
                                value[i] = toGrayscale(value[i]);
                            }
                        } else if (value instanceof Object && value.stops) {
                            // Step function: Modify each step's color value
                            for (let i = 0; i < value.stops.length; i += 1) {
                                value.stops[i][1] = toGrayscale(value.stops[i][1]);
                            }
                        } else {
                            // Simple color value
                            lyr.paint[prop] = toGrayscale(value);
                        }
                    });
                }
            });

            // Apply the modified style to the layer
            applyStyle(layer, styleJson);
        }

        // Function to apply the original style
        async function applyOriginalStyle (layer) {
            var styleJson = await getStyle(layer);
            applyStyle(layer, styleJson);
        }

        // Function to fetch style
        async function getStyle (layer) {
            const response = await fetch(layer.styleUrl);
            const styleJson = await response.json();
            return styleJson;
        }

        // abonnement/desabonnement aux evenements permettant la conversion en n/b
        var id = e.target.gpLayerId;
        // la couche a pu être retirée avant l'appel différé de addLayer (setTimeout)
        if (!this._layers[id]) {
            return;
        }
        var layer = this._layers[id].layer;
        if (layer.getLayers && layer.getLayers().getArray().length > 0) {
            console.warn("Grayscale not implemented for layer groups");
            return;
        }
        var source = layer.getSource();

        if (!(source instanceof ImageSource || source instanceof TileWMSSource || source instanceof WMTSSource || source instanceof VectorTileSource)) {
            console.warn("Greyscale only implemented for raster and vector tiles");
            return;
        }

        var toGreyScale = layer.get("grayscale");
        if (toGreyScale) {
            if (source instanceof VectorTileSource ) {
                applyGrayscaleStyle(layer);
            } else if (source instanceof ImageSource) {
                source.loadstartListenerKey = source.on("imageloadstart", imageloadstartHandler);
                source.loadendListenerKey = source.on("imageloadend", imageloadendHandler);
            } else {
                source.loadstartListenerKey = source.on("tileloadstart", tileloadstartHandler);
                source.loadendListenerKey = source.on("tileloadend", tileloadendHandler);
            }
        } else {
            if (source instanceof VectorTileSource ) {
                applyOriginalStyle(layer);
            } else {
                olObservableUnByKey(source.loadstartListenerKey);
                olObservableUnByKey(source.loadendListenerKey);
                source.loadstartListenerKey = null;
                source.loadendListenerKey = null;
            }
        }

        if ( !(source instanceof VectorTileSource) ) {
            // maj du cache
            source.refresh();
        }

        /**
         * event triggered when an grayscale is changed
         * @event layerswitcher:change:grayscale
         */
        this.dispatchEvent({
            type : this.CHANGE_LAYER_GRAYSCALE_EVENT,
            grayscale : toGreyScale,
            layer : this._layers[id]
        });
    }
    
    /**
     * toggle greyscale layer
     * @param {Event} e - Event
     * @private
     */
    _onToggleLayerGreyscaleClick (e) {
        console.trace(e);
        var divId = e.target.id; // ex GPvisibilityPicto_ID_26
        var layerID = SelectorID.index(divId); // ex. 26

        var layer = this._layers[layerID].layer;

        var toGreyScale = true;
        if (e.target.classList.contains("GPlayerGreyscaleOff")) {
            e.target.classList.remove("GPlayerGreyscaleOff");
            e.target.classList.add("GPlayerGreyscaleOn");
        } else {
            e.target.classList.add("GPlayerGreyscaleOff");
            e.target.classList.remove("GPlayerGreyscaleOn");
            toGreyScale = false;
        }

        layer.set("grayscale", toGreyScale);
    }

    /**
     * update locked layer
     * @param {Event} e - Event
     * @fires layerswitcher:change:locked {@link LayerSwitcher#CHANGE_LAYER_LOCKED_EVENT}
     * @private
     */
    _updateLayerLocked (e) {
        var id = e.target.gpLayerId;
        if (!this._layers[id]) {
            return;
        }
        var layer = this._layers[id].layer;
        var locked = layer.get("locked");

        var layerDiv = document.getElementById(this._addUID("GPlayerSwitcher_ID_" + id));
        if (layerDiv) {
            locked ? layerDiv.setAttribute("disabled", true) : layerDiv.removeAttribute("disabled");
        }
        
        /**
         * event triggered when an locked layer is changed
         * @event layerswitcher:change:locked
         */
        this.dispatchEvent({
            type : this.CHANGE_LAYER_LOCKED_EVENT,
            locked : locked,
            layer : this._layers[id]
        });
    }

    /**
     * generic update property
     * @param {Event} e - Event
     * @fires layerswitcher:changeproperty {@link LayerSwitcher#PROPERTY_CHANGE_EVENT}
     * @private
     */
    _updateGenericProperty (e) {
        var id = e.target.gpLayerId;
        if (!this._layers[id]) {
            return;
        }
        var layer = this._layers[id].layer;
        var value = layer.get(e.key);

        switch (e.key) {
            case "title":
                this._layers[id].title = value;
                var nameDiv = document.getElementById(this._addUID("GPname_ID_" + id));
                if (nameDiv) {
                    nameDiv.innerHTML = value;
                    this._setLayerHoverInfo(nameDiv, this._layers[id]);
                }
                break;
            case "description":
                this._layers[id].description = value;
                var nameDiv = document.getElementById(this._addUID("GPname_ID_" + id));
                if (nameDiv) {
                    this._setLayerHoverInfo(nameDiv, this._layers[id]);
                }
                break;
            case "producer":
                this._layers[id].producer = value;
                var producerDiv = document.getElementById(this._addUID("GPlayerProducer_ID_" + id));
                if (producerDiv) {
                    producerDiv.innerHTML = value;
                }
                break;
            case "display":
                // masquer ou afficher uniquement dans le gestionnaire de couches ;
                // la couche reste rendue sur la carte dans tous les cas.
                var layerDiv = this._layers[id].div;
                if (layerDiv) {
                    if (value === false) {
                        layerDiv.classList.add("gpf-hidden", "GPelementHidden");
                    } else {
                        layerDiv.classList.remove("gpf-hidden", "GPelementHidden");
                    }
                }
                this._updateLayerCounter();
                break;
            default:
                break;
        }
        /**
         * event triggered when an property layer is changed
         * @event layerswitcher:changeproperty
         */
        this.dispatchEvent({
            type : this.PROPERTY_CHANGE_EVENT,
            key : e.key,
            value : value,
            layer : this._layers[id]
        });
    }

    /**
     * toggle locked layer
     * @param {Event} e - Event
     * @private
     */
    _onToggleLayerLockedClick (e) {
        var divId = e.target.id; // ex GPvisibilityPicto_ID_26
        var layerID = SelectorID.index(divId); // ex. 26
        var layer = this._layers[layerID].layer;

        var locked = (e.target.ariaPressed === "true");
        layer.set("locked", locked);
    }

    /**
     * zoom to extent
     * @fixme dot it for other user data
     * @param {PointerEvent} e - Event
     * @fires layerswitcher:extent
     * @private
     */
    _onZoomToExtentClick (e) {
        logger.debug(e);

        // FIXME
        // le zoom to extent fonctionne par defaut pour les couches raster TMS/WMS/WMTS issues du catalogue
        // et pour les données utilisateurs de type vecteur
        // mais doit aussi le faire pour les données utilisateurs du type :
        // * raster par moissonnage (imports)
        // * style mapbox (imports)

        var domIDShort = e.target.id; // ex GPvisibilityPicto_ID_26
        var domIDLong = SelectorID.index(domIDShort); // ex. 26
        var data = this._layers[domIDLong];

        var extent = null;
        var error = null;

        var map = this.getMap();
        // cas d'un layer vecteur
        // - importé,
        // - d'un croquis,
        // - d'une couche de calcul
        // - enregistré sur l'espace personnel
        if (data.layer.hasOwnProperty("gpResultLayerId") &&
            (data.layer.gpResultLayerId.split(":")[0] === "layerimport" ||
            data.layer.gpResultLayerId.split(":")[0] === "drawing" ||
            data.layer.gpResultLayerId.split(":")[0] === "compute" ||
            data.layer.gpResultLayerId.split(":")[0] === "bookmark"
            )) {
            // TODO : appeler fonc  tion commune
            // zoom sur l'étendue des entités récupérées (si possible)
            if (map.getView() && map.getSize()) {
                var sourceExtent = data.layer.getExtent();
                if (!sourceExtent) {
                    var source = data.layer.getSource();
                    if (source && source.getExtent) {
                        sourceExtent = source.getExtent();
                    } else {
                        sourceExtent = source.getTileGrid().getExtent();
                    }
                }
                if (sourceExtent && sourceExtent[0] !== Infinity) {
                    map.getView().fit(sourceExtent, map.getSize());
                }
            }
        } else {
            try {
                // Check if configuration is loaded
                if (!Config.isConfigLoaded()) {
                    throw "ERROR : contract key configuration has to be loaded to load Geoportal layers.";
                }

                var layerName = data.layer.name || data.layer.getSource().name;
                var layerService = data.layer.service || data.layer.getSource().service;
                var layerId = Config.configuration.getLayerId(layerName, layerService);
                if (!layerId) {
                    throw "ERROR : Layer ID not found into the catalogue !?";
                }

                var globalConstraints = Config.configuration.getGlobalConstraints(layerId);
                if (globalConstraints) {
                    if (!map || !map.getView()) {
                        return;
                    }
                    var view = map.getView();
                    var crsTarget = view.getProjection();

                    // récupération de l'étendue (en EPSG:4326 par défaut),
                    // et reprojection dans la projection de la couche
                    var bbox = [
                        globalConstraints.extent.left,
                        globalConstraints.extent.bottom,
                        globalConstraints.extent.right,
                        globalConstraints.extent.top
                    ];
                    var crsSource = globalConstraints.crs;
                    // projection par defaut
                    if (!crsSource) {
                        crsSource = "EPSG:4326";
                    }

                    extent = olTransformExtentProj(bbox, crsSource, crsTarget);
                    if (extent) {
                        view.fit(extent);
                    }
                }
            } catch (e) {
                error = e;
            }
        }

        /**
         * event triggered when an zoom extent is done
         * @event layerswitcher:extent
         */
        this.dispatchEvent({
            type : this.EXTENT_LAYER_EVENT,
            extent : extent,
            layer : data,
            error : error
        });
    }

    /**
     * Action utilisateur pour un outil avancé
     * @param {PointerEvent} e - Event
     * @param {String} action - le nom du bouton (label)
     * @param {Function} cb - callback definie par l'utilisateur
     * @fires layerswitcher:custom
     * @private
     */
    _onClickAdvancedToolsMore (e, action, cb) {
        var divId = e.target.id; // ex GPvisibilityPicto_ID_26
        var layerID = SelectorID.index(divId); // ex. 26

        var options = this._layers[layerID];
        var layer = this._layers[layerID].layer;

        if (cb) {
            cb(e, this, layer, options);
            return;
        }

        /**
         * event triggered when an action is done
         * @event layerswitcher:custom
         */
        this.dispatchEvent({
            type : this.CUSTOM_LAYER_EVENT,
            action : action,
            layer : layer,
            options : options
        });
    }

    /**
     * Action utilisateur pour un clic sur un bouton du header
     * @param {PointerEvent} e - Event
     * @param {String} action - le nom du bouton (label)
     * @param {Function} cb - callback definie par l'utilisateur
     * @fires layerswitcher:header:button
     * @private
     */
    _onClickHeaderButtons (e, action, cb) {
        if (cb) {
            cb(e, this);
            return;
        }

        /**
         * event triggered when an action is done
         * @event layerswitcher:header:button
         */
        this.dispatchEvent({
            type : this.HEADER_BUTTON_EVENT,
            action : action,
        });
    }

    /**
     * Sélectionne une couche et envoie un événement
     * @param {PointerEvent|KeyboardEvent} e - Event
     * @fires layerswitcher:change:selected
     * @private
     */
    _onSelectLayer (e) {
        // Keydown event : seulement si c'est sur la div LayerSwitcher
        if (e.type !== "keydown" || (["Enter", "Space"].includes(e.code) && e.target.id.startsWith("GPlayerSwitcher_ID_"))) {
            const target = e.target;

            const divId = target.id; // ex GPvisibilityPicto_ID_26
            const layerID = SelectorID.index(divId); // ex. 26
            const options = this._layers[layerID];

            // Options est nul si la couche est supprimée par exemple
            if (options) {
                const layer = this._layers[layerID].layer;

                // Compare les gpLayerId au lieu de comparer les objets
                if (layer.gpLayerId !== this.getSelectedLayer()?.gpLayerId) {
                    this.setSelectedLayer(layer, true);
                }
            }
        }
    }

    /**
     * Sélectionne une couche et envoie un événement
     * @param {PointerEvent} e - Event
     * @returns {Layer|null} Couche sélectionnée.
     * @public
     */
    getSelectedLayer () {
        return this.selectedLayer;
    }


    /**
     * Sélectionne une couche et envoie un événement
     * et déselectionne la couche déjà sélectionné (si elle existe).
     * @param {Layer} layer - Couche à sélectionner.
     * @param {Boolean} selected - Vrai si la couche doit être sélectionnée.
     * @public
     */
    setSelectedLayer (layer, selected) {
        let selectedLayer = this.getSelectedLayer();
        if (layer === selectedLayer && selectedLayer && selectedLayer.get("selected") !== selected) {
            // selected est faux car selectedLayer.get("selected") est vrai
            // puisque la couche était déjà sélectionnée
            layer.set("selected", selected);
            this.selectedLayer = null;
        } else if (!layer && selectedLayer) {
            // Déselectionne la couche courante
            selectedLayer.set("selected", false);
            this.selectedLayer = null;
        } else {
            layer.set("selected", !!selected);
            if (selected) {
                this.selectedLayer = layer;
            } else {
                this.selectedLayer = null;
            }
            if (selectedLayer) {
                selectedLayer.set("selected", false);
            }
        }

        if (this.getSelectedLayer()) {
            const div = this._layers[this.getSelectedLayer().gpLayerId].div;
            div.ariaCurrent = true;
        }
        if (selectedLayer) {
            const div = this._layers[selectedLayer.gpLayerId].div;
            div.ariaCurrent = false;
        }

        this.dispatchEvent({
            type : this.CHANGE_LAYER_SELECTED_EVENT,
            layer : this.getSelectedLayer(),
            previous : selectedLayer
        });
    }

    /**
     * check layers range on map movement
     *
     * @param {Map} map - map on which event occured
     * @private
     */
    _onMapMoveEnd (map) {
        // pour chaque couche de la map, on vérifie qu'elle soit toujours dans la visu (inRange)
        map.getLayers().forEach(
            (layer) => {
                var id = layer.gpLayerId;
                if (this._layers[id]) {
                    var layerOptions = this._layers[id];

                    // Check if layer is out of range.
                    var layerDiv;
                    if (this.isInRange(layer, map) && !layerOptions.inRange) {
                        layerOptions.inRange = true;
                        layerDiv = document.getElementById(this._addUID("GPlayerSwitcher_ID_" + id));
                        layerDiv.classList.remove("outOfRange");
                        var label = document.getElementById(this._addUID("GPname_ID_" + id));
                        if (label) {
                            // on remet le label à jour
                            this._setLayerHoverInfo(label, layerOptions);
                        }
                    } else if (!this.isInRange(layer, map) && layerOptions.inRange) {
                        layerOptions.inRange = false;
                        layerDiv = document.getElementById(this._addUID("GPlayerSwitcher_ID_" + id));
                        layerDiv.classList.add("outOfRange");
                    }
                }
            }
        );
    }

    // ################################################################### //
    // ############################ Utils ################################ //
    // ################################################################### //

    /**
     * Returns Layer Container Id associated with given olLayer
     *
     * @param {Layer} olLayer - ol layer object
     * @returns {String} - div container Id ; null if layer not found.
     * @private
     */
    getLayerDOMId (olLayer) {
        var foundId = null;

        this.getMap().getLayers().forEach((layer) => {
            if (layer === olLayer) {
                foundId = layer.hasOwnProperty("gpLayerId") ? layer.gpLayerId : null;
            }
        });

        // TODO : recuperer "GPlayerSwitcher_ID" depuis une constante
        return foundId !== null ? this._addUID("GPlayerSwitcher_ID_" + foundId) : null;
    }

    /**
     * Check if map view is out of layer range (in terms of extent and zoom)
     *
     * @param {Layer} layer - the Layer object
     * @param {Map} map   - the Map object
     * @returns {Boolean} outOfRange - false if map view is out of layer range
     */
    isInRange (layer, map) {
        if (!map) {
            return;
        }
        var id = layer.gpLayerId;
        var label = document.getElementById(this._addUID("GPname_ID_" + id));

        // check if map zoom is in layer zoom range
        var mapResolution = map.getView().getResolution();
        if (mapResolution > layer.getMaxResolution() || mapResolution < layer.getMinResolution()) {
            var message = "Cette couche n'est pas visible à ce niveau de zoom";
            if (label) {
                // on ajoute un message d'information dans le label
                label.title = message;
            }
            return false;
        }

        // check if map extent intersects layer extent (if defined)
        var mapExtent = map.getView().calculateExtent(map.getSize());
        var layerExtent = layer.getExtent();
        if (layerExtent && !olIntersects(mapExtent, layerExtent)) {
            var message = "Cette couche n'est pas visible à cet endroit";
            if (label) {
                // on ajoute un message d'information dans le label
                label.title = message;
            }
            return false;
        }

        return true;
    }

    /**
     * Retourne l'information à afficher au survol du nom d'une couche,
     * selon l'option onHoverInfo ("description", "title" ou "none").
     *
     * @param {Object} layerOptions - options de la couche (title, description)
     * @returns {String} information de survol (vide si aucune)
     * @private
     */
    getLayerHoverInfo (layerOptions) {
        var title = (layerOptions && layerOptions.title) || "";
        var description = (layerOptions && layerOptions.description) || "";
        switch (this.options.onHoverInfo) {
            case "none":
                return "";
            case "title":
                return title || description;
            case "description":
            default:
                return description || title;
        }
    }

    /**
     * Applique l'information de survol (attribut title) sur le nom d'une couche,
     * selon l'option onHoverInfo. Avec "none", l'attribut title est retiré.
     *
     * @param {HTMLElement} label - élément DOM du nom de la couche
     * @param {Object} layerOptions - options de la couche (title, description)
     * @private
     */
    setLayerHoverInfo (label, layerOptions) {
        if (!label) {
            return;
        }
        // pas de title natif si les tooltips HTML sont actifs
        if (this.options.allowTooltips) {
            return;
        }
        var info = this._getLayerHoverInfo(layerOptions);
        if (info) {
            label.title = info;
        } else {
            label.removeAttribute("title");
        }
    }

    /**
     * Get layer informations : title, description, quicklookurl, legends, metadata
     *
     * @param {Layer} layer - the ol.layer object
     * @returns {Object} layerInfo - layer informations
     */
    getLayerInfo (layer) {
        var layerInfo = {};
        if (layer && layer.getProperties !== undefined) {
            var layerProperties = layer.getProperties() || {};
            var src = layerProperties.source;
            if (!src && layer.getSource !== undefined) {
                src = layer.getSource();
            }

            layerInfo._title = (src && src._title) || layerProperties.title || layerProperties.id || "";
            layerInfo._description = (src && src._description) || layerProperties.description || "";
            layerInfo._producer = (src && src._producer) || layerProperties.producer || "";
            layerInfo._thumbnail = (src && src._thumbnail) || layerProperties.thumbnail || "";
            layerInfo._quicklookUrl = (src && src._quicklookUrl) || layerProperties.quicklookUrl || "";
            layerInfo._metadata = (src && src._metadata) || layerProperties.metadata || [];
            layerInfo._legends = (src && src._legends) || layerProperties.legends || [];
        }
        return layerInfo;
    }

    /**
     * Modifie le nom du producteur de donnée
     * @param {Layer} layer Couche à modifier
     * @param {String} producer Nom du producteur. Vide si le producteur doit être enlevé
     */
    setLayerProducer (layer, producer) {
        // Récupère les options de la couche
        let id = layer.gpLayerId;
        let layerDiv = this._layers[id].div;
        if (layerDiv) {
            let layerTitleDiv = layerDiv.querySelector(".GPlayerTitle");
            // Producteur déjà ajouté : on le supprime
            if (layerTitleDiv.childElementCount === 2) {
                layerTitleDiv.querySelector(".GPlayerProducer").remove();
            }
            if (producer) {
                let div = this._createLayerProducerElement({
                    producer : producer
                }, this.options.allowTooltips);
                layerTitleDiv.appendChild(div);
            }
        }
    }

};

// on récupère les méthodes de la classe commune LayerSwitcherDOM
Object.assign(LayerSwitcher.prototype, PanelDOM);
Object.assign(LayerSwitcher.prototype, LayerSwitcherDOM);
Object.assign(LayerSwitcher.prototype, Widget);

export default LayerSwitcher;

// Expose LayerSwitcher as ol.control.LayerSwitcher (for a build bundle)
if (window.ol && window.ol.control) {
    window.ol.control.LayerSwitcher = LayerSwitcher;
}
