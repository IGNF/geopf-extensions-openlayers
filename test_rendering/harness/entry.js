/**
 * Point d'entrée du bundle navigateur des tests de rendu.
 *
 * Expose `window.Harness.render({ scenario, mode })` qui monte :
 *  - mode "alone" : le widget est rendu SEUL, dans un conteneur externe (option `target` d'OpenLayers).
 *                   Une carte sans couche existe en coulisse (hors écran) pour le fonctionnement du widget.
 *  - mode "map"   : le widget est ajouté à une carte sans couche (aucun fond, donc aucun souci de montage/réseau).
 */
import Map from "ol/Map.js";
import View from "ol/View.js";
import Feature from "ol/Feature.js";
import Point from "ol/geom/Point.js";
import Polygon from "ol/geom/Polygon.js";
import TileLayer from "ol/layer/Tile.js";
import VectorLayer from "ol/layer/Vector.js";
import TileDebug from "ol/source/TileDebug.js";
import VectorSource from "ol/source/Vector.js";
import { Circle as CircleStyle, Fill, Stroke, Style } from "ol/style.js";
import * as Gpf from "../../src/index.js";
// définitions de projections (EPSG:2154...) : chargées par le module CRS dans les samples de la librairie
import "../../src/packages/CRS/AutoLoadCRS.js";
import { scenarios } from "../scenarios/index.mjs";

// centre de la carte : Paris, EPSG:3857
const CENTER = [259000, 6250000];
const ZOOM = 8;

/**
 * Boîte à outils pour les scénarios qui ont besoin de couches (option `layers : (kit) => [...]`).
 * Toutes ces couches sont locales (aucun réseau) : grille de tuiles dessinée par OpenLayers et vecteurs.
 * Les propriétés `title` / `description` sont celles lues par le gestionnaire de couches.
 */
const kit = {
    Map, View, Feature, Point, Polygon, TileLayer, VectorLayer, VectorSource, TileDebug,
    style : { Circle : CircleStyle, Fill, Stroke, Style },
    CENTER,
    ZOOM,
    /** Trois couches de démonstration : fond (grille), polygone, points. */
    demoLayers () {
        const [cx, cy] = CENTER;
        const base = new TileLayer({
            title : "Fond (grille de tuiles)",
            description : "Grille locale, sans réseau",
            source : new TileDebug()
        });
        const zone = new VectorLayer({
            title : "Zone d'étude",
            description : "Polygone de démonstration",
            opacity : 0.7,
            source : new VectorSource({
                features : [new Feature(new Polygon([[
                    [cx - 60000, cy - 40000], [cx + 60000, cy - 40000],
                    [cx + 60000, cy + 40000], [cx - 60000, cy + 40000], [cx - 60000, cy - 40000]
                ]]))]
            }),
            style : new Style({
                fill : new Fill({ color : "rgba(0, 99, 203, 0.25)" }),
                stroke : new Stroke({ color : "#0063cb", width : 2 })
            })
        });
        const points = new VectorLayer({
            title : "Points d'intérêt",
            description : "Points de démonstration",
            source : new VectorSource({
                features : [
                    new Feature(new Point([cx - 30000, cy])),
                    new Feature(new Point([cx, cy + 15000])),
                    new Feature(new Point([cx + 30000, cy - 10000]))
                ]
            }),
            style : new Style({
                image : new CircleStyle({
                    radius : 7,
                    fill : new Fill({ color : "#e1000f" }),
                    stroke : new Stroke({ color : "#fff", width : 2 })
                })
            })
        });
        return [base, zone, points];
    }
};

function byId (id) {
    return scenarios.find((s) => s.id === id);
}

function createMap (target, size, layers) {
    target.style.width = size.width + "px";
    target.style.height = size.height + "px";
    const map = new Map({
        target,
        layers : layers || [],
        // aucun contrôle par défaut : seul le widget testé est visible
        controls : [],
        view : new View({
            center : CENTER,
            zoom : ZOOM,
            // pas d'animation : rendu déterministe
            constrainResolution : false
        })
    });
    return map;
}

function nextFrame () {
    return new Promise((resolve) => requestAnimationFrame(() => resolve()));
}

function mapRendered (map) {
    return new Promise((resolve) => {
        let done = false;
        const finish = () => {
            if (!done) {
                done = true;
                resolve();
            }
        };
        map.once("rendercomplete", finish);
        map.renderSync();
        setTimeout(finish, 1500);
    });
}

async function render ({ scenario : id, mode }) {
    window.__renderState = "pending";
    window.__renderError = null;
    try {
        const scenario = byId(id);
        if (!scenario) {
            throw new Error("scénario inconnu : " + id);
        }
        const stage = document.getElementById("stage");
        const alone = document.getElementById("widget-alone");
        const mapEl = document.getElementById("map");
        const offscreen = document.getElementById("map-offscreen");

        const size = Object.assign({ width : 720, height : 460 }, scenario.mapSize);
        const aloneSize = Object.assign({ width : 720, height : 520 }, scenario.aloneSize);

        const layers = scenario.layers ? scenario.layers(kit) : [];
        let map = null;
        let placement = null;
        if (mode === "alone") {
            stage.style.width = aloneSize.width + "px";
            stage.style.height = aloneSize.height + "px";
            alone.hidden = false;
            mapEl.hidden = true;
            map = createMap(offscreen, size, layers);
            placement = { target : alone };
        } else {
            stage.style.width = size.width + "px";
            stage.style.height = size.height + "px";
            alone.hidden = true;
            mapEl.hidden = false;
            map = createMap(mapEl, size, layers);
            placement = { position : scenario.position || "top-left" };
        }

        const control = scenario.create
            ? scenario.create(Gpf, placement, { map })
            : new Gpf[scenario.control](Object.assign({}, scenario.options, placement));

        map.addControl(control);

        // certains widgets ignorent l'option `target` (ex. GeoportalFullScreen) : on garantit
        // que, en mode "alone", le widget est bien rendu dans le conteneur dédié.
        if (mode === "alone" && control.element && !alone.contains(control.element)) {
            alone.appendChild(control.element);
        }
        // Mode "alone" : les widgets sont conçus pour être ancrés dans la carte (top/right/bottom/left
        // du thème). On les ramène à un point d'ancrage unique, au milieu de la zone, pour que le
        // bouton et son panneau (qui s'ouvre d'un côté ou de l'autre selon le thème) restent visibles.
        if (mode === "alone" && control.element) {
            Object.assign(control.element.style, {
                position : "absolute",
                top : "16px",
                left : (scenario.aloneAnchor || "28%"),
                right : "auto",
                bottom : "auto",
                // les panneaux (dialog) sont ancrés en haut/bas du widget : comme sur une carte, le widget
                // occupe toute la hauteur disponible pour que le panneau ait sa hauteur réelle
                height : scenario.aloneFullHeight === false ? "auto" : "calc(100% - 32px)",
                margin : "0",
                transform : "none"
            });
        }

        window.__map = map;
        window.__control = control;
        window.__Gpf = Gpf;

        if (scenario.setup) {
            await scenario.setup({ Gpf, map, control, mode });
        }

        await mapRendered(map);
        if (document.fonts && document.fonts.ready) {
            await document.fonts.ready;
        }
        await nextFrame();
        await nextFrame();
        window.__renderState = "ready";
    } catch (e) {
        window.__renderError = String(e && e.stack || e);
        window.__renderState = "error";
        console.error(e);
    }
}

window.Harness = { render, scenarios : scenarios.map((s) => s.id) };
