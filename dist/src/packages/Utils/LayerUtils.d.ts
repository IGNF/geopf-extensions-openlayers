export default LayerUtils;
declare namespace LayerUtils {
    function getScaleDenominatorFromGroundResolution(metersPerPixel: number): number;
    function getGroundResolutionFromScaleDenominator(scaleDenominator: number): number;
    function getZoomLevelFromScaleDenominator(scaleDenominator: number, crs: string): Integer;
    function getAttributions(params: {
        extent: Array<Float>;
        zoom: number;
        crs: string;
        visibility: boolean;
        originators: Gp.Services.Config.Originator;
    }): any;
    function intersects(extent1: Array<Float>, extent2: Array<Float>): boolean;
}
//# sourceMappingURL=LayerUtils.d.ts.map