import { test, expect } from "@playwright/test";
import { scenarios } from "../scenarios/index.mjs";

const MODES = [
    { mode : "alone", title : "widget seul" },
    { mode : "map", title : "widget sur une carte" }
];

/** 
 * Aucune requête hors serveur local : les tests ne dépendent pas du réseau.
 */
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

                await page.goto(`/harness/index.html?theme=${theme}&scenario=${scenario.id}&mode=${mode}`);
                await page.waitForFunction(() => ["ready", "error"].includes(window.__renderState));
                const error = await page.evaluate(() => window.__renderError);
                expect(error, "erreur de rendu du harness").toBeNull();

                const stage = page.locator("#stage");
                await expect(stage).toHaveScreenshot(`${scenario.id}-${mode}.png`);

                if (scenario.interact) {
                    await scenario.interact({ page, stage, mode });
                    // écarte le pointeur (sinon infobulle de survol) sauf si le scénario en a besoin
                    if (!scenario.keepPointer) {
                        await page.mouse.move(990, 690);
                    }
                    // laisse les transitions / rendus se terminer
                    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
                    await expect(stage).toHaveScreenshot(`${scenario.id}-${mode}-${scenario.interactionName || "interaction"}.png`);
                }

                expect(errors, "exceptions JavaScript dans la page").toEqual([]);
            });
        }
    });
}
