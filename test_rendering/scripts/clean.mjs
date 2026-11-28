// Supprime les fichiers générés (dist, results). Les références (references/) sont conservées.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
for (const dir of ["dist", "results"]) {
    fs.rmSync(path.join(root, dir), { recursive : true, force : true });
    console.log("[clean]", dir);
}
