import { test, expect } from "@playwright/test";

for (const optimisation of ["none", "on-demand", "clusterize"]) {
    for (const sectionsOpen of [false, true]) {
        test(`Catalogue : sections ${sectionsOpen ? "ouvertes" : "fermées"} (${optimisation})`, async ({ page }, testInfo) => {
            await page.route((url) => !["127.0.0.1", "localhost"].includes(url.hostname), (route) => route.abort());
            const errors = [];
            page.on("pageerror", (error) => errors.push(String(error)));
            const theme = testInfo.project.metadata.theme;
            await page.goto(`/harness/index.html?theme=${theme}&scenario=catalog-base-thematic&mode=map`);
            await page.waitForFunction(() => ["ready", "error"].includes(window.__renderState));
            expect(await page.evaluate(() => window.__renderError)).toBeNull();

            await page.evaluate(async ({ mode, open }) => {
                const { scenarios } = await import("/scenarios/index.mjs");
                const options = structuredClone(scenarios.find((scenario) => scenario.id === "catalog-base-thematic").options);
                options.optimisation = mode;
                options.categories[0].filter = null;
                options.categories[0].items[0].cluster = true;
                if (open) {
                    options.categories[0].items[0].sectionsOpen = true;
                    options.categories[0].items[0].clusterOptions = { rows_in_block : 1, blocks_in_cluster : 2 };
                }
                options.categories[1].items = [{
                    title : "Thématiques",
                    id : "later-thematic",
                    section : true,
                    sectionsOpen : open,
                    sectionsCollapsible : true,
                    cluster : true,
                    clusterOptions : open ? { rows_in_block : 1, blocks_in_cluster : 2 } : undefined,
                    filter : { field : "thematic", value : "*" }
                }];
                window.__map.removeControl(window.__control);
                window.__control = new window.__Gpf.Catalog(options);
                window.__map.addControl(window.__control);
            }, { mode : optimisation, open : sectionsOpen });

            const stage = page.locator("#stage");
            await stage.locator("button.GPshowOpen").click();
            const base = stage.locator("#tabcontent-base-thematic");
            const sections = base.locator(".fr-accordion");
            const buttons = sections.locator(".GPcatalogButtonSection");
            await expect(buttons).toHaveCount(2);
            await expect(buttons.nth(0)).toHaveAttribute("aria-expanded", String(sectionsOpen));
            await expect(buttons.nth(1)).toHaveAttribute("aria-expanded", String(sectionsOpen));

            if (sectionsOpen) {
                if (theme === "dsfr") {
                    await expect(sections.nth(0).locator(".fr-collapse")).toHaveCSS("padding-top", "16px");
                }
                await expect(sections.nth(0).locator("input[type=checkbox]")).toHaveCount(1);
                await expect(sections.nth(1).locator("input[type=checkbox]")).toHaveCount(3);
                await buttons.nth(0).click();
                await expect(buttons.nth(0)).toHaveAttribute("aria-expanded", "false");
                await expect(sections.nth(1)).toBeVisible();
                await buttons.nth(0).click();
                await expect(buttons.nth(0)).toHaveAttribute("aria-expanded", "true");
                await expect(sections.nth(0).locator("input[type=checkbox]")).toHaveCount(1);
                await expect(sections.nth(1)).toBeVisible();
                await stage.locator("button.GPtabButton[data-category=data]").click();
                const later = stage.locator("#tabcontent-later-thematic .fr-accordion");
                await expect(later).toHaveCount(2);
                await expect(later.nth(0).locator("input[type=checkbox]")).toHaveCount(1);
                await expect(later.nth(1).locator("input[type=checkbox]")).toHaveCount(3);
                await stage.locator("button.GPtabButton[data-category=base]").click();
                await expect(buttons.nth(0)).toHaveAttribute("aria-expanded", "true");
                await expect(buttons.nth(1)).toHaveAttribute("aria-expanded", "true");
                const search = stage.locator("#catalog-input-search-global");
                await search.fill("Bâtiments");
                await expect(sections.nth(0)).toBeVisible();
                await expect(sections.nth(1)).toBeHidden();
                await search.fill("");
                await expect(sections.nth(1)).toBeVisible();
            } else {
                await expect(sections.nth(0).locator(".fr-collapse")).toBeHidden();
                await buttons.nth(0).click();
                await expect(buttons.nth(0)).toHaveAttribute("aria-expanded", "true");
                await expect(sections.nth(0).locator("input[type=checkbox]")).toHaveCount(1);
                await expect(sections.nth(1)).toBeHidden();
            }

            expect(errors).toEqual([]);
        });
    }
}

for (const optimisation of ["none", "on-demand", "clusterize"]) {
    for (const sectionsOpen of [false, true]) {
        test(`Catalogue : sections non repliables, sectionsOpen=${sectionsOpen} (${optimisation})`, async ({ page }, testInfo) => {
            await page.route((url) => !["127.0.0.1", "localhost"].includes(url.hostname), (route) => route.abort());
            const errors = [];
            page.on("pageerror", (error) => errors.push(String(error)));
            const theme = testInfo.project.metadata.theme;
            await page.goto(`/harness/index.html?theme=${theme}&scenario=catalog-base-thematic&mode=map`);
            await page.waitForFunction(() => ["ready", "error"].includes(window.__renderState));
            expect(await page.evaluate(() => window.__renderError)).toBeNull();

            await page.evaluate(async ({ mode, open }) => {
                const { scenarios } = await import("/scenarios/index.mjs");
                const options = structuredClone(scenarios.find((scenario) => scenario.id === "catalog-base-thematic").options);
                options.optimisation = mode;
                options.categories[0].filter = null;
                Object.assign(options.categories[0].items[0], {
                    sectionsCollapsible : false,
                    sectionsOpen : open,
                    cluster : true,
                    clusterOptions : { rows_in_block : 1, blocks_in_cluster : 2 }
                });
                options.categories[1].items = [{
                    title : "Thématiques",
                    id : "later-thematic",
                    section : true,
                    sectionsCollapsible : false,
                    cluster : true,
                    filter : { field : "thematic", value : "*" }
                }];
                window.__map.removeControl(window.__control);
                window.__control = new window.__Gpf.Catalog(options);
                window.__map.addControl(window.__control);
            }, { mode : optimisation, open : sectionsOpen });

            const stage = page.locator("#stage");
            await stage.locator("button.GPshowOpen").click();
            const base = stage.locator("#tabcontent-base-thematic");
            const sections = base.locator(".fr-accordion");
            await expect(sections).toHaveCount(2);
            await expect(base.locator(".GPcatalogButtonSection, [aria-expanded]")).toHaveCount(0);
            if (theme === "dsfr") {
                await expect(sections.nth(0).locator(".fr-collapse")).toHaveCSS("padding-top", "0px");
            }
            await expect(sections.nth(0).getByRole("heading", { name : /Cadastre, aménagement/ })).toBeVisible();
            await expect(sections.nth(0).locator("input[type=checkbox]")).toHaveCount(1);
            await expect(sections.nth(1).locator("input[type=checkbox]")).toHaveCount(3);
            await sections.nth(0).getByRole("heading").click();
            await expect(sections.nth(0).locator("input[type=checkbox]").first()).toBeVisible();

            const search = stage.locator("#catalog-input-search-global");
            await search.fill("Bâtiments");
            await expect(sections.nth(1)).toBeHidden();
            await search.fill("");
            await expect(sections.nth(1)).toBeVisible();
            await stage.locator("button.GPtabButton[data-category=data]").click();
            const later = stage.locator("#tabcontent-later-thematic .fr-accordion");
            await expect(later).toHaveCount(2);
            await expect(later.nth(0).locator("input[type=checkbox]")).toHaveCount(1);
            await expect(later.nth(1).locator("input[type=checkbox]")).toHaveCount(3);
            await stage.locator("button.GPtabButton[data-category=base]").click();
            await expect(sections.nth(0).locator("input[type=checkbox]").first()).toBeVisible();
            expect(errors).toEqual([]);
        });
    }
}
