/**
 * Harness des tests de rendu (module ES chargé par index.html).
 *
 * Les globales `ol` et `Gp` et le bundle du projet (dist/bundle/GpfExtOL.js) sont chargés avant ce module :
 * les widgets testés sont donc ceux construits par le projet, sous `ol.control.*`.
 *
 * Expose `window.Harness.render({ scenario, mode })` :
 *  - mode "alone" : le widget est rendu SEUL, dans un conteneur externe (option `target` d'OpenLayers).
 *                   Une carte sans couche existe en coulisse (hors écran) pour son fonctionnement.
 *  - mode "map"   : le widget est ajouté à une carte sans couche (aucun fond, donc aucun souci de montage/réseau).
 */
import { scenarios } from "/scenarios/index.mjs";

const ol = window.ol;

// Police par défaut des canvas 2D : "10px sans-serif", donc la police générique du système.
// Le profil altimétrique assigne `context.font = "400 10 Arial"` (valeur invalide, sans unité) pour mesurer
// ses graduations : la valeur est ignorée et la mesure dépend de la police système, ce qui décale le tracé
// d'un poste à l'autre. Pour des captures reproductibles, la police par défaut des canvas est figée ici
// sur Arial (alias de Liberation Sans, voir fonts.css). N'affecte que les tests.
const nativeGetContext = HTMLCanvasElement.prototype.getContext;
HTMLCanvasElement.prototype.getContext = function (type, ...args) {
    const context = nativeGetContext.call(this, type, ...args);
    if (context && type === "2d" && !context.__fontPinned) {
        context.font = "10px Arial";
        context.__fontPinned = true;
    }
    return context;
};
// classes des widgets : ol.control.GeoportalZoom, ol.control.LayerSwitcher...
const Gpf = ol.control;

// centre de la carte : Paris, EPSG:3857
const CENTER = [259000, 6250000];
const ZOOM = 8;

/**
 * Boîte à outils pour les scénarios qui ont besoin de couches (option `layers : (kit) => [...]`).
 * Toutes ces couches sont locales (aucun réseau) : grille de tuiles dessinée par OpenLayers et vecteurs.
 * Les propriétés `title` / `description` sont celles lues par le gestionnaire de couches.
 */
const kit = {
    ol,
    CENTER,
    ZOOM,
    /** Trois couches de démonstration : fond (grille), polygone, points. */
    demoLayers () {
        const [cx, cy] = CENTER;
        const base = new ol.layer.Tile({
            title : "Fond (grille de tuiles)",
            description : "Grille locale, sans réseau",
            // grille sans étiquettes : le texte dessiné par OpenLayers dans le canvas utiliserait une police système
            source : new ol.source.TileDebug({ template : " " })
        });
        const zone = new ol.layer.Vector({
            title : "Zone d'étude",
            description : "Polygone de démonstration",
            opacity : 0.7,
            source : new ol.source.Vector({
                features : [new ol.Feature(new ol.geom.Polygon([[
                    [cx - 60000, cy - 40000], [cx + 60000, cy - 40000],
                    [cx + 60000, cy + 40000], [cx - 60000, cy + 40000], [cx - 60000, cy - 40000]
                ]]))]
            }),
            style : new ol.style.Style({
                fill : new ol.style.Fill({ color : "rgba(0, 99, 203, 0.25)" }),
                stroke : new ol.style.Stroke({ color : "#0063cb", width : 2 })
            })
        });
        const points = new ol.layer.Vector({
            title : "Points d'intérêt",
            description : "Points de démonstration",
            source : new ol.source.Vector({
                features : [
                    new ol.Feature(new ol.geom.Point([cx - 30000, cy])),
                    new ol.Feature(new ol.geom.Point([cx, cy + 15000])),
                    new ol.Feature(new ol.geom.Point([cx + 30000, cy - 10000]))
                ]
            }),
            style : new ol.style.Style({
                image : new ol.style.Circle({
                    radius : 7,
                    fill : new ol.style.Fill({ color : "#e1000f" }),
                    stroke : new ol.style.Stroke({ color : "#fff", width : 2 })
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
    return new ol.Map({
        target,
        layers : layers || [],
        // aucun contrôle par défaut : seul le widget testé est visible
        controls : [],
        view : new ol.View({
            center : CENTER,
            zoom : ZOOM,
            constrainResolution : false
        })
    });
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

        const Ctor = scenario.control ? Gpf[scenario.control] : null;
        if (!scenario.create && !Ctor) {
            throw new Error("widget introuvable dans le bundle du projet : ol.control." + scenario.control);
        }
        const control = scenario.create
            ? scenario.create(Gpf, placement, { map })
            : new Ctor(Object.assign({}, scenario.options, placement));

        map.addControl(control);

        // certains widgets ignorent l'option `target` (ex. GeoportalFullScreen) : on garantit
        // que, en mode "alone", le widget est bien rendu dans le conteneur dédié.
        if (mode === "alone" && control.element && !alone.contains(control.element)) {
            alone.appendChild(control.element);
        }
        // Mode "alone" : les widgets sont conçus pour être ancrés dans la carte (top/right/bottom/left
        // du thème). On les ramène à un point d'ancrage unique pour que le bouton et son panneau
        // (qui s'ouvre d'un côté ou de l'autre selon le thème) restent visibles.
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
            // charge explicitement les polices figées utilisées par les thèmes, puis attend leur disponibilité
            await Promise.all(["16px Arial", "bold 16px Arial", "16px 'Helvetica Neue'", "16px 'Times New Roman'"]
                .map((f) => document.fonts.load(f).catch(() => null)));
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
