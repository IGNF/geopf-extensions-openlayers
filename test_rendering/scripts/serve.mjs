/**
 * Serveur statique minimal (aucune dépendance) pour les tests de rendu.
 * Racine : test_rendering/  (harness/, dist/, node_modules/@gouvfr/dsfr/...)
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const port = Number(process.env.RENDERING_PORT || 4173);

const mime = {
    ".html" : "text/html; charset=utf-8",
    ".js" : "text/javascript; charset=utf-8",
    ".mjs" : "text/javascript; charset=utf-8",
    ".css" : "text/css; charset=utf-8",
    ".json" : "application/json; charset=utf-8",
    ".svg" : "image/svg+xml",
    ".png" : "image/png",
    ".woff" : "font/woff",
    ".woff2" : "font/woff2",
    ".ttf" : "font/ttf"
};

// seuls ces dossiers sont exposés
const allowed = ["harness", "dist", "node_modules"];

const server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://localhost");
    let rel = decodeURIComponent(url.pathname).replace(/^\/+/, "");
    if (rel === "") {
        rel = "harness/index.html";
    }
    const file = path.resolve(root, rel);
    const top = path.relative(root, file).split(path.sep)[0];
    if (!file.startsWith(root + path.sep) || !allowed.includes(top)) {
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
    console.log(`[serve] http://127.0.0.1:${port}/ (racine : ${root})`);
});
