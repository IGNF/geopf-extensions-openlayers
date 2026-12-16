export default class {

    static disposeLayer () {}

    constructor ({ basemap }) {
        this.basemap = basemap;
        this.layer = null;
    }

    updateSize () {}
    show (layer, view) { this.layer = layer; this.view = view; }
    setView (view) { this.view = view; }
    clearLayer () { this.layer = null; }
    dispose () {}
    whenReady () {
        if (this.layer.pending) {
            return new Promise((resolve, reject) => { this.reject = reject; });
        }
        return this.layer.fail ? Promise.reject({ code : "load" }) : Promise.resolve();
    }

}
