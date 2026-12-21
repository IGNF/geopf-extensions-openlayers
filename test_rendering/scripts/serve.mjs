/**
 * Serveur statique minimal (aucune dépendance) pour les tests de rendu.
 *
 *  /harness, /scenarios, /data  -> test_rendering/
 *  /node_modules                -> test_rendering/node_modules (ol, dsfr, geoportal-access-lib)
 *  /dist                        -> dist/ DU PROJET (../dist) : bundle et thèmes construits par le projet
 *
 * Prérequis : le build du projet doit avoir été lancé (`npm run build` à la racine).
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const projectDist = path.resolve(root, "..", "dist");
const port = Number(process.env.RENDERING_PORT || 4173);

// ---------------------------------------------------------------------------
// Prérequis : dist/ du projet
// ---------------------------------------------------------------------------
const required = ["bundle/GpfExtOL.js", "bundle/GpfExtOL.css", "bundle/Classic.css", "bundle/Dsfr.css"];
const missing = required.filter((f) => !fs.existsSync(path.join(projectDist, f)));
if (missing.length) {
    console.error([
        "",
        "[serve] ERREUR : le répertoire dist/ du projet est absent ou incomplet.",
        `        dist attendu : ${projectDist}`,
        `        fichiers manquants : ${missing.join(", ")}`,
        "        Les tests de rendu utilisent les artefacts construits par le projet.",
        "        Lancer d'abord, à la racine du projet :  npm install && npm run build",
        ""
    ].join("\n"));
    process.exit(1);
}

const mime = {
    ".html" : "text/html; charset=utf-8",
    ".js" : "text/javascript; charset=utf-8",
    ".mjs" : "text/javascript; charset=utf-8",
    ".css" : "text/css; charset=utf-8",
    ".json" : "application/json; charset=utf-8",
    ".svg" : "image/svg+xml",
    ".png" : "image/png",
    ".gif" : "image/gif",
    ".woff" : "font/woff",
    ".woff2" : "font/woff2",
    ".ttf" : "font/ttf"
};

// préfixe d'URL -> répertoire exposé
const mounts = {
    harness : path.join(root, "harness"),
    scenarios : path.join(root, "scenarios"),
    data : path.join(root, "data"),
    node_modules : path.join(root, "node_modules"),
    dist : projectDist
};

const server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://localhost");
    let rel = decodeURIComponent(url.pathname).replace(/^\/+/, "");
    if (rel === "") {
        rel = "harness/index.html";
    }
    const [top, ...rest] = rel.split("/");
    const base = mounts[top];
    if (!base) {
        res.writeHead(404).end("not found: " + rel);
        return;
    }
    const file = path.resolve(base, rest.join("/"));
    if (file !== base && !file.startsWith(base + path.sep)) {
        res.writeHead(403).end("forbidden");
        return;
    }
    fs.readFile(file, (err, data) => {
        if (err) {
            res.writeHead(404).end("not found: " + rel);
            return;
        }
        res.writeHead(200, {
            "Content-Type" : mime[path.extname(file)] || "application/octet-stream",
            "Cache-Control" : "no-store"
        });
        res.end(data);
    });
});

server.listen(port, "127.0.0.1", () => {
    console.log(`[serve] http://127.0.0.1:${port}/  (dist du projet : ${projectDist})`);
});
