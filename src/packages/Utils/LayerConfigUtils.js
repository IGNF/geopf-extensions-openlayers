import TMS from "./TMS.json";

var LayerConfigUtils = {
    /**
     * Get the layer configuration from the given catalog entry.
     *
     * @param {*} config The configuration object containing layer information.
     * @returns {*} The configuration consumed by the layer constructor.
     */
    getLayerConfig : function (config) {
        var params = {};
        if (config) {
            var service = config.serviceParams.id.split(/:/).pop();
            if (service === "TMS") {
                // MapBox needs the complete style metadata, unlike the other layer constructors.
                return config;
            }
            var key = Object.keys(config.serviceParams.serverUrl)[0]; // la 1ere par defaut
            params.url = config.serviceParams.serverUrl[key];
            if (service === "WMS" && /\/(wms-)?v\//.test(params.url)) {
                // WMS vecteur (ex. data.geopf.fr/wms-v/, ancien .../geoportail/v/) : style toujours vide, il n'est pas décrit dans le GetCapabilities
                params.styles = " ";
            } else {
                // style courant, sinon le premier style déclaré
                const style = config.styles && (config.styles.find((item) => item.current) || config.styles[0]);
                params.styles = style ? style.name : "";
            }
            params.version = config.serviceParams.version;
            const format = config.formats && (config.formats.find((item) => item.current) || config.formats[0]);
            params.format = format ? format.name : "";
            params.projection = config.defaultProjection;
            params.originators = config.originators;

            // get layer info and constraints
            params.minScale = config.globalConstraint ? config.globalConstraint.minScaleDenominator : null;
            params.maxScale = config.globalConstraint ? config.globalConstraint.maxScaleDenominator : null;
            params.extent = config.globalConstraint ? config.globalConstraint.bbox : null;
            params.legends = config.legends;
            params.title = config.title;
            params.description = config.description;
            if (service === "WMS") {
                params.metadata = config.metadata;
            }
            // WMTS : get the tileMatrixSetLimits
            if (config.wmtsOptions) {
                params.tileMatrixSetLimits = config.wmtsOptions.tileMatrixSetLimits;
                var TMSLink = config.wmtsOptions.tileMatrixSetLink;
                if (TMSLink) {
                    params.TMSLink = TMSLink;
                    var tmsConf = this.getTMSConfig(TMSLink);
                    // Get matrix origin : Gp.Point = Object{x:Float, y:Float}
                    // params.matrixOrigin = tmsConf.getTopLeftCorner();
                    params.matrixIds = Object.keys(tmsConf.tileMatrices);
                    params.tileMatrices = tmsConf.tileMatrices;
                    // by default, pseudo mercator resolutions
                    params.nativeResolutions = tmsConf.nativeResolutions || this.getTMSConfig("PM").nativeResolutions;
                }
            }
            return Object.assign({}, config, { params : params });
        }
        return {
            params : params
        };
    },

    /**
     * Get the TMS configuration for a given ID.
     *
     * @param {*} id The ID of the TMS configuration to retrieve.
     * @returns {*} The TMS configuration object corresponding to the given ID.
     */
    getTMSConfig : function (id) {
        return TMS[id];
    },

};

export default LayerConfigUtils;
