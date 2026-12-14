import { test, expect } from "@playwright/test";

for (const optimisation of ["none", "on-demand", "clusterize"]) {
    test(`Catalogue : filtre parent et sous-catégorie unique (${optimisation})`, async ({ page }, testInfo) => {
        await page.route((url) => !["127.0.0.1", "localhost"].includes(url.hostname), (route) => route.abort());
        const errors = [];
        page.on("pageerror", (error) => errors.push(String(error)));
        const theme = testInfo.project.metadata.theme;
        await page.goto(`/harness/index.html?theme=${theme}&scenario=catalog-base-thematic&mode=map`);
        await page.waitForFunction(() => ["ready", "error"].includes(window.__renderState));
        expect(await page.evaluate(() => window.__renderError)).toBeNull();

        await page.evaluate(async (mode) => {
            const { scenarios } = await import("/scenarios/index.mjs");
            const options = structuredClone(scenarios.find((scenario) => scenario.id === "catalog-base-thematic").options);
            options.optimisation = mode;
            options.categories[0].items[0].cluster = true;
            options.categories.push({
                title : "Choix",
                id : "choice",
                filter : { field : "base", value : "true" },
                items : [
                    { title : "Premier", id : "first", default : true, filter : { field : "service", value : "WMTS" } },
                    { title : "Deuxième", id : "second", cluster : true, filter : { field : "service", value : "WMS" } }
                ]
            }, {
                title : "Liste",
                id : "list",
                filter : { field : "base", value : "true" },
                items : [{ title : "Liste unique", id : "single-list", section : false }]
            });
            window.__map.removeControl(window.__control);
            window.__control = new window.__Gpf.Catalog(options);
            window.__map.addControl(window.__control);
        }, optimisation);

        const stage = page.locator("#stage");
        await stage.locator("button.GPshowOpen").click();
        const base = stage.locator("#tabcontent-base-thematic");
        const section = base.locator(".GPcatalogButtonSection");
        await expect(section).toHaveCount(1);
        await expect(base).toBeVisible();
        await expect(stage.locator("#radio-inline_base")).toHaveCount(0);
        await expect(section).toContainText("Carte de référence de la couverture terrestre");
        await expect(section.locator(".catalog-section-count")).toHaveText("1");
        await section.click();
        await expect(base.locator("input[type=checkbox]")).toHaveCount(1);
        await expect(base.locator("input[type=checkbox]").first()).toHaveAttribute("id", /WMTS/);

        await stage.locator("button.GPtabButton[data-category=data]").click();
        await stage.locator("button.GPtabButton[data-category=base]").click();
        await expect(base).toBeVisible();
        await expect(base.locator("input[type=checkbox]")).toHaveCount(1);

        const search = stage.locator("#catalog-input-search-global");
        await search.fill("Bâtiments");
        await expect(base.locator(".fr-accordion")).toBeHidden();
        await search.fill("");
        await expect(base.locator(".fr-accordion")).toBeVisible();

        await stage.locator("button.GPtabButton[data-category=choice]").click();
        await expect(stage.locator("#radio-inline_choice input[type=radio]")).toHaveCount(2);
        await expect(stage.locator("#tabcontent-first input[type=checkbox]")).toHaveCount(1);
        await stage.locator('label[for="radio-inline_second"]').click();
        await expect(stage.locator("#tabcontent-second")).not.toHaveClass(/gpf-hidden|GPelementHidden/);
        await expect(stage.locator("#tabcontent-second input[type=checkbox]")).toHaveCount(0);

        await stage.locator("button.GPtabButton[data-category=list]").click();
        const list = stage.locator("#tabcontent-single-list");
        await expect(list).toBeVisible();
        await expect(list.locator("input[type=checkbox]")).toHaveCount(1);
        await stage.locator("button.GPtabButton[data-category=data]").click();
        await stage.locator("button.GPtabButton[data-category=list]").click();
        await expect(list.locator("input[type=checkbox]")).toHaveCount(1);
        expect(errors).toEqual([]);
    });
}
