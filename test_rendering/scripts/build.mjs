/**
 * Construit tout ce dont les tests de rendu ont besoin dans test_rendering/dist :
 *
 *  - harness.js / harness.css : la librairie (src/) + OpenLayers + les scénarios,
 *    CSS "communes" importées par le JS des widgets (fichiers GPF<widget>.css).
 *  - classic.css : thème Classic  (liste issue de build/webpack/extend.themes.webpack.js)
 *  - dsfr.css    : thème DSFR     (idem, hors dsfr.css du DSFR servi depuis node_modules)
 *  - ol.css      : feuille de style d'OpenLayers
 *
 * Le build est volontairement indépendant de celui de la librairie (webpack) :
 * `npm install` dans test_rendering suffit.
 */
import { build } from "esbuild";
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..");
const repo = path.resolve(root, "..");
const dist = path.join(root, "dist");
const gen = path.join(dist, ".gen");

const log = (...args) => console.log("[build]", ...args);

// ---------------------------------------------------------------------------
// 0. Contrôle de cohérence des versions avec le package.json de la librairie
// ---------------------------------------------------------------------------
function checkDependencies () {
    const libPkg = JSON.parse(fs.readFileSync(path.join(repo, "package.json"), "utf8"));
    const ownPkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
    const diffs = [];
    for (const [name, version] of Object.entries(ownPkg.dependencies || {})) {
        const expected = libPkg.dependencies && libPkg.dependencies[name];
        if (expected && expected !== version) {
            diffs.push(`${name}: test_rendering=${version} / librairie=${expected}`);
        }
    }
    if (diffs.length) {
        console.warn("[build] ATTENTION versions différentes de la librairie (package.json) :\n  - " + diffs.join("\n  - "));
    }
}

// ---------------------------------------------------------------------------
// 1. Liste des CSS par thème (source de vérité : la config webpack de la librairie)
// ---------------------------------------------------------------------------
function themeFiles () {
    const themes = require(path.join(repo, "build", "webpack", "extend.themes.webpack.js"))({}, {});
    const entries = themes.entry;
    return {
        classic : entries.Classic,
        dsfr : entries.Dsfr
    };
}

function writeImportList (name, files) {
    const missing = files.filter((f) => !fs.existsSync(f));
    if (missing.length) {
        throw new Error("CSS introuvables pour le thème " + name + " :\n" + missing.join("\n"));
    }
    const out = path.join(gen, name + ".css");
    const content = files.map((f) => `@import ${JSON.stringify(f)};`).join("\n") + "\n";
    fs.writeFileSync(out, content);
    return out;
}

const loaders = {
    ".png" : "dataurl",
    ".jpg" : "dataurl",
    ".gif" : "dataurl",
    ".svg" : "dataurl",
    ".woff" : "dataurl",
    ".woff2" : "dataurl",
    ".json" : "json"
};

async function main () {
    checkDependencies();

    fs.rmSync(dist, { recursive : true, force : true });
    fs.mkdirSync(gen, { recursive : true });

    // -- thèmes
    const themes = themeFiles();
    const classicEntry = writeImportList("classic", themes.classic);
    const dsfrEntry = writeImportList("dsfr", themes.dsfr);

    await build({
        entryPoints : { classic : classicEntry, dsfr : dsfrEntry },
        outdir : dist,
        bundle : true,
        loader : loaders,
        logLevel : "warning",
        target : "chrome120"
    });
    log("thèmes CSS : classic.css, dsfr.css");

    // -- librairie + OpenLayers + scénarios
    await build({
        entryPoints : { harness : path.join(root, "harness", "entry.js") },
        outdir : dist,
        bundle : true,
        format : "iife",
        platform : "browser",
        target : "chrome120",
        sourcemap : false,
        loader : loaders,
        // les sources de la librairie (../src) doivent résoudre leurs dépendances
        // dans test_rendering/node_modules
        nodePaths : [path.join(root, "node_modules")],
        define : {
            "process.env.VERBOSE" : "false",
            "process.env.NODE_ENV" : "\"production\""
        },
        // le eval de Services/Search.js (code de la librairie) n'est pas l'objet de ces tests
        logOverride : { "direct-eval" : "silent" },
        logLevel : "warning"
    });
    log("librairie : harness.js, harness.css");

    // -- OpenLayers
    fs.copyFileSync(path.join(root, "node_modules", "ol", "ol.css"), path.join(dist, "ol.css"));
    log("ol.css");
}

main().catch((err) => {
    console.error(err);
    process.exit(1);
});
