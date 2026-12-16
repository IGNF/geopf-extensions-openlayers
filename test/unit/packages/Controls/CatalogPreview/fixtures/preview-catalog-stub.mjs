export const toLonLat = () => {};
export const getPointResolution = () => {};

export default class {

    constructor (options) {
        Object.assign(this, options);
        this.calls = [];
    }

    setMap () {}
    open (...args) { this.calls.push(["open", ...args]); }
    close (...args) { this.calls.push(["close", ...args]); }
    recordLayerAdd (...args) { this.calls.push(["recordLayerAdd", ...args]); }
    dispose () { this.disposed = true; }

}
