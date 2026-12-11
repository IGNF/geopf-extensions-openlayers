import { defineConfig, devices } from "@playwright/test";

const port = Number(process.env.RENDERING_PORT || 4173);

export default defineConfig({
    testDir : "./tests",
    // tout ce qui est généré par les tests reste dans results/
    outputDir : "./results/artifacts",
    // les scénarios à plusieurs étapes (Isocurve : 5 captures) peuvent dépasser 30 s sur une machine chargée
    timeout : 90_000,
    // images de référence : references/<theme>/<nom>-<plateforme>.png
    snapshotPathTemplate : "{snapshotDir}/{projectName}/{arg}-{platform}{ext}",
    snapshotDir : "./references",
    fullyParallel : true,
    forbidOnly : !!process.env.CI,
    retries : process.env.CI ? 1 : 0,
    reporter : [
        ["list"],
        ["html", { outputFolder : "results/report", open : "never" }]
    ],
    expect : {
        toHaveScreenshot : {
            animations : "disabled",
            caret : "hide",
            scale : "css",
            // petite tolérance pour l'anti-crénelage du texte
            maxDiffPixelRatio : 0.002
        }
    },
    use : {
        baseURL : `http://127.0.0.1:${port}`,
        ...devices["Desktop Chrome"],
        viewport : { width : 1000, height : 700 },
        deviceScaleFactor : 1,
        locale : "fr-FR",
        timezoneId : "Europe/Paris",
        colorScheme : "light",
        reducedMotion : "reduce",
        trace : "retain-on-failure",
        launchOptions : {
            args : ["--font-render-hinting=none", "--disable-lcd-text", "--force-color-profile=srgb"]
        }
    },
    // un projet par thème (le nom du projet est le nom du dossier de références)
    projects : [
        { name : "classic", metadata : { theme : "classic" } },
        { name : "dsfr", metadata : { theme : "dsfr" } }
    ],
    // serveur statique (harness + dist du projet), lancé automatiquement
    webServer : {
        command : "node scripts/serve.mjs",
        url : `http://127.0.0.1:${port}/harness/index.html`,
        reuseExistingServer : false,
        timeout : 120_000,
        stdout : "pipe",
        stderr : "pipe"
    }
});
