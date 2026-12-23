export default ContextMenuDOM;
declare namespace ContextMenuDOM {
    function _addUID(id: string): string;
    function _createMainContainerElement(): HTMLElement;
    function _createClassicContextMenuButton(): HTMLButtonElement;
    function _prepareClassicContextMenu(pixel: number[]): void;
    function _createShowPointInfoPictoElement(): HTMLElement;
    function _createPointInfoPanelElement(): HTMLElement;
    function _createPointInfoPanelDivElement(): HTMLDivElement;
    function _createEntriesElement(): HTMLDivElement;
    function _createCoordinatesElement(coordinate: Array<number>): HTMLElement;
    function _createPinDOMOverlay(ImgURL: any): HTMLDivElement;
}
//# sourceMappingURL=ContextMenuDOM.d.ts.map