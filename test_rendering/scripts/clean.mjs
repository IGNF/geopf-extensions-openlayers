// Supprime les fichiers générés (results/). Les références (references/) sont conservées.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
fs.rmSync(path.join(root, "results"), { recursive : true, force : true });
console.log("[clean] results");
