/**
 * Réponses simulées des services de la Géoplateforme (le réseau est coupé pendant les tests).
 * Chaque fonction installe un `page.route` sur le service concerné et renvoie une réponse
 * déterministe (calculée à partir de la requête), au format réel du service.
 */

const JSON_HEADERS = { "content-type" : "application/json; charset=utf-8", "access-control-allow-origin" : "*" };

function json (route, body, status = 200) {
    return route.fulfill({ status, headers : JSON_HEADERS, body : JSON.stringify(body) });
}

/**
 * Service d'altimétrie (elevationLine) : renvoie `sampling` points interpolés entre les sommets
 * de la ligne, avec une altitude déterministe (relief sinusoïdal).
 * @param {import("@playwright/test").Page} page - page
 */
export async function mockAltimetry (page) {
    await page.route("**/altimetrie/**/elevationLine.json*", (route) => {
        const url = new URL(route.request().url());
        const lon = (url.searchParams.get("lon") || "").split("|").map(Number);
        const lat = (url.searchParams.get("lat") || "").split("|").map(Number);
        const sampling = Math.max(2, Number(url.searchParams.get("sampling")) || 50);

        const elevations = [];
        const segments = lon.length - 1;
        for (let i = 0; i < sampling; i++) {
            const t = i / (sampling - 1);
            const pos = t * segments;
            const k = Math.min(Math.floor(pos), segments - 1);
            const f = pos - k;
            const z = 180 + 90 * Math.sin(t * Math.PI * 2.5) + 40 * Math.cos(t * Math.PI * 7);
            elevations.push({
                lon : Number((lon[k] + (lon[k + 1] - lon[k]) * f).toFixed(6)),
                lat : Number((lat[k] + (lat[k + 1] - lat[k]) * f).toFixed(6)),
                z : Number(z.toFixed(2)),
                acc : 2.5
            });
        }
        return json(route, { elevations });
    });
}

/**
 * Service d'isochrone / isodistance (navigation/isochrone) : renvoie un polygone irrégulier
 * (cercle déformé, déterministe) centré sur le point demandé. Le rayon dépend de la valeur de coût :
 * durée en secondes (piéton ~1,4 m/s, voiture ~12 m/s) ou distance en mètres.
 * @param {import("@playwright/test").Page} page - page
 */
export async function mockIsochrone (page) {
    await page.route("**/navigation/isochrone*", (route) => {
        const q = new URL(route.request().url()).searchParams;
        const [lon, lat] = (q.get("point") || "2.35,48.85").split(",").map(Number);
        const costType = q.get("costType") || "time";
        const costValue = Number(q.get("costValue")) || 600;
        const speed = q.get("profile") === "car" ? 12 : 1.4;
        // rayon en mètres (une isochrone est plus petite qu'un cercle parfait : facteur 0,8)
        const radius = (costType === "distance" ? costValue : costValue * speed) * 0.8;

        const dLat = radius / 111320;
        const dLon = radius / (111320 * Math.cos(lat * Math.PI / 180));
        const ring = [];
        const n = 48;
        for (let i = 0; i < n; i++) {
            const a = (i / n) * 2 * Math.PI;
            const k = 0.82 + 0.18 * Math.sin(5 * a) + 0.08 * Math.cos(3 * a);
            ring.push([Number((lon + dLon * k * Math.cos(a)).toFixed(6)), Number((lat + dLat * k * Math.sin(a)).toFixed(6))]);
        }
        ring.push(ring[0]);

        return json(route, {
            point : `${lon},${lat}`,
            resource : q.get("resource") || "bdtopo-valhalla",
            profile : q.get("profile") || "pedestrian",
            costType,
            costValue,
            timeUnit : q.get("timeUnit") || "second",
            distanceUnit : q.get("distanceUnit") || "meter",
            direction : q.get("direction") || "departure",
            crs : "EPSG:4326",
            geometry : { type : "Polygon", coordinates : [ring] }
        });
    });
}

/**
 * Service d'itinéraire (navigation/itineraire) : renvoie un parcours déterministe entre `start` et `end`
 * (courbe douce passant par 3 points intermédiaires) avec des instructions pas à pas.
 * @param {import("@playwright/test").Page} page - page
 */
export async function mockRoute (page) {
    await page.route("**/navigation/itineraire*", (route) => {
        const q = new URL(route.request().url()).searchParams;
        const [x0, y0] = (q.get("start") || "2.35,48.85").split(",").map(Number);
        const [x1, y1] = (q.get("end") || "2.45,48.9").split(",").map(Number);
        const car = q.get("profile") === "car";

        // chemin : segment start -> end, avec un décalage perpendiculaire (courbe)
        const dx = x1 - x0;
        const dy = y1 - y0;
        const pts = [];
        const n = 6;
        for (let i = 0; i <= n; i++) {
            const t = i / n;
            const bend = Math.sin(t * Math.PI) * 0.12;
            pts.push([Number((x0 + dx * t - dy * bend).toFixed(6)), Number((y0 + dy * t + dx * bend).toFixed(6))]);
        }
        const length = Math.hypot(dx * 111320 * Math.cos(y0 * Math.PI / 180), dy * 111320) * 1.15;
        const speed = car ? 13 : 1.4;

        const steps = [
            { type : "depart", modifier : "", street : "Rue de la Gare" },
            { type : "turn", modifier : "right", street : "Avenue de la République" },
            { type : "new name", modifier : "", street : "Boulevard Victor Hugo" },
            { type : "turn", modifier : "left", street : "Rue des Écoles" },
            { type : "turn", modifier : "slight right", street : "Chemin du Moulin" },
            { type : "arrive", modifier : "", street : "Place de la Mairie" }
        ].map((s, i) => ({
            duration : Number((length / n / speed).toFixed(1)),
            distance : Number((length / n).toFixed(1)),
            name : s.street,
            geometry : { type : "LineString", coordinates : [pts[i], pts[Math.min(i + 1, n)]] },
            instruction : s.modifier ? { type : s.type, modifier : s.modifier } : { type : s.type },
            attributes : { name : { nom_1_droite : s.street } }
        }));

        const lons = pts.map((p) => p[0]);
        const lats = pts.map((p) => p[1]);
        return json(route, {
            resource : q.get("resource") || "bdtopo-valhalla",
            profile : q.get("profile") || "pedestrian",
            optimization : q.get("optimization") || "fastest",
            start : `${x0},${y0}`,
            end : `${x1},${y1}`,
            distance : Number(length.toFixed(1)),
            duration : Number((length / speed).toFixed(1)),
            timeUnit : "second",
            distanceUnit : "meter",
            crs : "EPSG:4326",
            bbox : [Math.min(...lons), Math.min(...lats), Math.max(...lons), Math.max(...lats)],
            geometry : { type : "LineString", coordinates : pts },
            portions : [{
                start : `${x0},${y0}`,
                end : `${x1},${y1}`,
                distance : Number(length.toFixed(1)),
                duration : Number((length / speed).toFixed(1)),
                steps
            }]
        });
    });
}
