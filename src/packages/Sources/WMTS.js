// import OpenLayers
import WMTSSource from "ol/source/WMTS";
import {
    extend,
    createEmpty as olCreateEmpty,
    getWidth as olGetWidth,
    intersects as olIntersects
} from "ol/extent";
// import geoportal library access
import Gp from "geoportal-access-lib";
// import local
import Utils from "../Utils/Helper";

/**
 * @classdesc
 *
 * Extended ol.source.WMTS.
 *
 * @constructor
 * @alias ol.source.WMTSExtended
 * @type {ol.source.WMTS}
 * @extends {ol.source.WMTS}
 * @param {Object} options - Options
 */
class WMTS extends WMTSSource {

    constructor (options) {
        // if (!(this instanceof WMTS)) {
        //     throw new TypeError("ERROR CLASS_CONSTRUCTOR");
        // }

        // call constructor
        super(options);
    }

    /**
     * Return the GetFeatureInfo URL for the passed coordinate, resolution, and
     * projection. Return `undefined` if the GetFeatureInfo URL cannot be
     * constructed.
     * @param {ol.Coordinate} coordinate - Coordinate.
     * @param {Number} resolution - Resolution.
     * @param {ol.proj.Projection} projection - Projection.
     * @param {!Object} params - GetFeatureInfo params. `INFOFORMAT` at least should
     *     be provided.
     * @returns {String|undefined} GetFeatureInfo URL.
     */
    getFeatureInfoUrl (coordinate, resolution, projection, params) {
        // INFO
        // en fonction de la version d'openlayers, la méthode est differente :
        // - getGetFeatureInfoUrl en v5
        // - getFeatureInfoUrl en v6
        var pixelRatio = (this.options && this.options.tilePixelRatio) ? this.options.tilePixelRatio : 1;

        var tileGrid = this.tileGrid;
        var tileCoord = this.tileGrid.getTileCoordForCoordAndResolution(coordinate, resolution);

        // this code is duplicated from createFromWMTSTemplate function
        var getTransformedTileCoord = function (tileCoord, tileGrid, projection) {
            var tmpTileCoord = [0, 0, 0]; /* Note : [z(zoomLevel),x,y] */
            var tmpExtent = olCreateEmpty();
            var x = tileCoord[1];
            var y = tileCoord[2];
            var tileExtent = tileGrid.getTileCoordExtent(tileCoord);
            var extent = projection.getExtent();

            if (extent != null && projection.isGlobal()) {
                var numCols = Math.ceil(olGetWidth(extent) / olGetWidth(tileExtent));
                x = x % numCols;
                tmpTileCoord[0] = tileCoord[0];
                tmpTileCoord[1] = x;
                tmpTileCoord[2] = tileCoord[2];
                tileExtent = tileGrid.getTileCoordExtent(tmpTileCoord, tmpExtent);
            }
            if (!olIntersects(tileExtent, extent) /* || ol.extent.touches(tileExtent, extent) */) {
                return null;
            }
            return [tileCoord[0], x, y];
        };

        var tileExtent = tileGrid.getTileCoordExtent(tileCoord);
        var transformedTileCoord = getTransformedTileCoord(tileCoord, tileGrid, projection);

        if (tileGrid.getResolutions().length <= tileCoord[0]) {
            return undefined;
        }

        var tileResolution = tileGrid.getResolution(tileCoord[0]);
        var tileMatrix = tileGrid.getMatrixIds()[tileCoord[0]];

        var baseParams = {
            SERVICE : "WMTS",
            VERSION : "1.0.0",
            REQUEST : "GetFeatureInfo",
            LAYER : this.getLayer(),
            TILECOL : transformedTileCoord[1],
            TILEROW : transformedTileCoord[2],
            TILEMATRIX : tileMatrix,
            TILEMATRIXSET : this.getMatrixSet(),
            FORMAT : this.getFormat() || "image/png",
            STYLE : this.getStyle() || "normal"
        };

        Utils.assign(baseParams, params);

        /* var tileSize = tileGrid.getTileSize();
        var x = Math.floor(tileSize*((coordinate[0]-tileExtent[0])/(tileExtent[2]-tileExtent[0])));
        var y = Math.floor(tileSize*((tileExtent[3]-coordinate[1])/(tileExtent[3]-tileExtent[1]))); */

        var x = Math.floor((coordinate[0] - tileExtent[0]) / (tileResolution / pixelRatio));
        var y = Math.floor((tileExtent[3] - coordinate[1]) / (tileResolution / pixelRatio));

        /* patch parce que la fonction getTileCoordForCoordAndResolution(coords,res) d'Openlayers peut renvoyer
        une tuile dont l'étendue (getTileCoordExtent) ne contient pas le point passé en paramètre (coords) */
        var tileSize = tileGrid.getTileSize(tileCoord[0]);
        x = Math.min(x, (tileSize[0] | tileSize) - 1);
        y = Math.max(y, 0);

        baseParams["I"] = x;
        baseParams["J"] = y;

        // Remplacer les KVP en MAJUSCULE sans supprimer les paramètres propres au service.
        var url = this.urls[0];
        var queryStart = url.indexOf("?");
        if (queryStart !== -1) {
            var existingParams = url.slice(queryStart + 1).split("&");
            var replacedKeys = Object.keys(baseParams).map(function (key) {
                return key.toUpperCase();
            });
            url = url.slice(0, queryStart);
            var preservedParams = existingParams.filter(function (param) {
                var key = new URLSearchParams(param).keys().next().value;
                return key && replacedKeys.indexOf(key.toUpperCase()) === -1;
            });
            if (preservedParams.length) {
                url += "?" + preservedParams.join("&");
            }
        }

        // normalyzeUrl traite le nombre 0 comme une valeur vide : convertir les nombres
        // en chaines conserve les indices de tuile (TILECOL, TILEROW) et de pixel (I, J) nuls.
        var queryParams = {};
        Object.keys(baseParams).forEach(function (key) {
            var value = baseParams[key];
            queryParams[key] = typeof value === "number" ? String(value) : value;
        });
        var featureInfoUrl = Gp.Helper.normalyzeUrl(url, queryParams);

        return featureInfoUrl;
    };

};

export default WMTS;

// Expose WMTS as ol.source.WMTSExtended. (for a build bundle)
if (window.ol && window.ol.source) {
    window.ol.source.WMTSExtended = WMTS;
}
