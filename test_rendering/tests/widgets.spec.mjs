import { test, expect } from "@playwright/test";
import { scenarios } from "../scenarios/index.mjs";

const MODES = [
    { mode : "alone", title : "widget seul" },
    { mode : "map", title : "widget sur une carte" }
];

/** Aucune requête hors serveur local : les tests ne dépendent pas du réseau. */
test.beforeEach(async ({ page }) => {
    await page.route((url) => !["127.0.0.1", "localhost"].includes(url.hostname), (route) => route.abort());
});

for (const scenario of scenarios) {
    test.describe(scenario.label, () => {
        for (const { mode, title } of MODES) {
            test(title, async ({ page }, testInfo) => {
                const skip = scenario.skip && scenario.skip[mode];
                test.skip(!!skip, skip || "");

                const theme = testInfo.project.metadata.theme;
                test.skip(!!scenario.themes && !scenario.themes.includes(theme), `widget non affiché dans le thème ${theme}`);
                const errors = [];
                page.on("pageerror", (e) => errors.push(String(e)));

                // réponses simulées des services (le réseau est coupé) : `mocks : async (page) => {...}`
                if (scenario.mocks) {
                    await scenario.mocks(page);
                }

                await page.goto(`/harness/index.html?theme=${theme}&scenario=${scenario.id}&mode=${mode}`);
                await page.waitForFunction(() => ["ready", "error"].includes(window.__renderState));
                const error = await page.evaluate(() => window.__renderError);
                expect(error, "erreur de rendu du harness").toBeNull();

                const stage = page.locator("#stage");
                await expect(stage).toHaveScreenshot(`${scenario.id}-${mode}.png`);

                // interactions : une liste d'étapes (`steps`, cumulatives) ou une seule (`interact`).
                // Chaque étape est suivie d'une capture "<id>-<mode>-<nom de l'étape>".
                const steps = scenario.steps || (scenario.interact
                    ? [{ name : scenario.interactionName || "interaction", run : scenario.interact }]
                    : []);
                for (const step of steps) {
                    // étape réservée à certains modes (ex. saisie sur la carte : impossible en mode "seul")
                    if (step.modes && !step.modes.includes(mode)) {
                        continue;
                    }
                    await step.run({ page, stage, mode });
                    // écarte le pointeur (sinon infobulle de survol) sauf si le scénario en a besoin
                    if (!(step.keepPointer ?? scenario.keepPointer)) {
                        await page.mouse.move(990, 690);
                    }
                    // attend la fin des animations de la vue (recentrage sur un résultat...) puis du rendu
                    await page.waitForFunction(() => !window.__map || (!window.__map.getView().getAnimating() && !window.__map.getView().getInteracting()));
                    await page.evaluate(() => new Promise((resolve) => {
                        const map = window.__map;
                        const done = () => requestAnimationFrame(() => requestAnimationFrame(resolve));
                        if (!map) {
                            return done();
                        }
                        map.once("rendercomplete", done);
                        map.render();
                        setTimeout(done, 1000);
                    }));
                    await expect(stage).toHaveScreenshot(`${scenario.id}-${mode}-${step.name}.png`);
                }

                expect(errors, "exceptions JavaScript dans la page").toEqual([]);
            });
        }
    });
}
