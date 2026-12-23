import { expect, test } from "@playwright/test";

async function setup (page, theme, size, options = {}) {
    await page.goto(`/harness/index.html?theme=${theme}&scenario=zoom&mode=map`);
    await page.waitForFunction(() => window.__renderState === "ready");
    await page.evaluate(({ size, options }) => {
        const { ol, Gp } = window;
        const map = window.__map;
        map.getControls().clear();
        const dimensions = { width : size[0] + "px", height : size[1] + "px" };
        Object.assign(document.getElementById("stage").style, dimensions);
        Object.assign(map.getTargetElement().style, dimensions);
        const control = new ol.control.ContextMenu({
            ...options,
            contextMenuItemsOptions : [
                "-",
                {
                    text : "Autres actions",
                    items : [{
                        text : "Action personnalisée",
                        icon : "data:image/svg+xml,%3Csvg%20xmlns=%22http://www.w3.org/2000/svg%22%20viewBox=%220%200%2020%2020%22%3E%3Ccircle%20cx=%2210%22%20cy=%2210%22%20r=%227%22/%3E%3C/svg%3E",
                        data : "exemple",
                        callback : (evt) => { window.customAction = evt; }
                    }]
                }
            ]
        });
        Gp.Services.getAltitude = (request) => { window.altitudeRequest = request; };
        Gp.Services.reverseGeocode = (request) => {
            (window.geocodeRequests ||= {})[request.index] = request;
        };
        window.contextMenuControl = control;
        map.addControl(control);
        map.updateSize();
        map.renderSync();
    }, { size, options });
}

async function expectInside (element, container) {
    const box = await element.boundingBox();
    const bounds = await container.boundingBox();
    expect(box.x).toBeGreaterThanOrEqual(bounds.x);
    expect(box.y).toBeGreaterThanOrEqual(bounds.y);
    expect(box.x + box.width).toBeLessThanOrEqual(bounds.x + bounds.width);
    expect(box.y + box.height).toBeLessThanOrEqual(bounds.y + bounds.height);
}

test("ContextMenu : clic droit et actions existantes dans les deux modes", async ({ page }, testInfo) => {
    const theme = testInfo.project.name;
    await setup(page, theme, [600, 400]);
    const menu = page.locator("div.ol-ctx-menu-container");
    const map = page.locator("#map");
    if (theme === "dsfr") {
        await expect(page.getByRole("button", { name : "Actions au centre de la carte" })).toHaveCount(0);
    }
    await map.click({ button : "right", position : { x : 250, y : 180 } });
    await expect(menu.getByText("Adresse / Coordonnées")).toBeVisible();
    await expect(menu.getByText("Itinéraire depuis ce lieu")).toHaveCount(0);
    await menu.getByText("Adresse / Coordonnées").click();
    await expect(menu).toBeHidden();
    const panel = page.locator("dialog[id^=GPpointInfoPanel]");
    await expect(panel).toBeVisible();
    await expect(panel.getByRole("button", { name : "Copier les coordonnées" })).toBeVisible();
    await panel.getByRole("button", { name : "Fermer le panneau" }).click();
    await expect(panel).toBeHidden();
});

test("ContextMenu Classic : clavier, sous-menu, bords et fermeture", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "classic");
    await setup(page, "classic", [280, 180]);
    const map = page.locator("#map");
    const menu = page.locator("div.ol-ctx-menu-container");
    const trigger = page.getByRole("button", { name : "Actions au centre de la carte" });
    await page.keyboard.press("Tab");
    await expect(trigger).toBeFocused();
    await page.keyboard.press("Enter");
    const point = menu.getByRole("button", { name : "Adresse / Coordonnées" });
    await expect(point).toBeFocused();
    await expect(point).toHaveCSS("outline-style", "solid");
    await point.hover();
    await expect(point.locator("..")).toHaveCSS("color", "rgb(51, 51, 51)");
    await expect(point.locator("..")).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await page.keyboard.press("Tab");
    const submenu = menu.getByRole("button", { name : "Autres actions" });
    await expect(submenu).toBeFocused();
    await page.keyboard.press("Space");
    await expect(submenu).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("Tab");
    const custom = menu.getByRole("button", { name : "Action personnalisée" });
    await expect(custom).toBeFocused();
    await expect(custom.locator("..")).toHaveCSS("background-image", /^url\("data:image\/svg/);
    await page.keyboard.press("Enter");
    await expect(menu).toBeHidden();
    expect(await page.evaluate(() => window.customAction)).toEqual({
        data : "exemple",
        coordinate : [259000, 6250000]
    });

    for (const [x, y] of [[2, 2], [278, 2], [2, 178], [278, 178]]) {
        await map.click({ button : "right", position : { x, y } });
        await expect(point).toBeVisible();
        await expectInside(menu, map);
        await page.keyboard.press("Escape");
        await expect(menu).toBeHidden();
        await expect(trigger).toBeFocused();
    }
    await map.click({ button : "right", position : { x : 160, y : 120 } });
    await expect(point).toBeVisible();
    await page.mouse.click(350, 200);
    await expect(menu).toBeHidden();
});

test("ContextMenu Classic : actions conditionnées par les contrôles présents", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "classic");
    await setup(page, "classic", [600, 400]);
    await page.evaluate(() => {
        const { ol, __map : map } = window;
        const route = new ol.control.Control({ element : document.createElement("div") });
        route.CLASSNAME = "Route";
        route._showRouteButton = document.createElement("button");
        route.setData = ({ points }) => { window.routePoints = points; };
        map.addControl(route);
        const iso = new ol.control.Control({ element : document.createElement("div") });
        iso.CLASSNAME = "Isocurve";
        iso._pictoIsoButton = document.createElement("button");
        iso.getData = () => ({});
        iso.setData = ({ point }) => { window.isoPoint = point; };
        map.addControl(iso);
    });
    const trigger = page.getByRole("button", { name : "Actions au centre de la carte" });
    for (const name of ["Itinéraire depuis ce lieu", "Itinéraire vers ce lieu", "Zone selon temps de trajet"]) {
        await trigger.click();
        await page.getByRole("button", { name }).click();
    }
    const result = await page.evaluate(() => ({
        start : window.routePoints[0], end : window.routePoints[6], iso : window.isoPoint
    }));
    expect(result.start).toHaveLength(2);
    expect(result.end).toEqual(result.start);
    expect(result.iso).toEqual(result.start);
});

test.describe("ContextMenu sur mobile", () => {
    test.use({ isMobile : true, hasTouch : true, viewport : { width : 320, height : 580 } });

    test("Classic : accès tactile, panneau borné et états des services", async ({ page }, testInfo) => {
        test.skip(testInfo.project.name !== "classic");
        await setup(page, "classic", [320, 260], { position : "top-right" });
        expect(await page.locator("link[href*='dsfr'], script[src*='dsfr']").count()).toBe(0);
        const trigger = page.getByRole("button", { name : "Actions au centre de la carte" });
        await trigger.tap();
        await page.getByRole("button", { name : "Adresse / Coordonnées" }).tap();
        const panel = page.getByRole("dialog", { name : "Adresse et coordonnées" });
        const bounds = await panel.boundingBox();
        const viewport = page.viewportSize();
        expect(bounds.x).toBeGreaterThanOrEqual(0);
        expect(bounds.y).toBeGreaterThanOrEqual(0);
        expect(bounds.x + bounds.width).toBeLessThanOrEqual(viewport.width);
        expect(bounds.y + bounds.height).toBeLessThanOrEqual(viewport.height);
        await expect(panel.getByRole("status").filter({ hasText : "recherche en cours" })).toHaveCount(3);
        await page.evaluate(() => {
            window.altitudeRequest.onSuccess({ elevations : [{ z : 123 }] });
            window.geocodeRequests.CadastralParcel.onSuccess({ locations : [] });
            window.geocodeRequests.StreetAddress.onSuccess({ locations : [{ placeAttributes : { label : "Rue de la carte" } }] });
        });

        await expect(panel.getByText("Altitude : 123 m")).toBeVisible();
        await expect(panel.getByText("Parcelle : aucun résultat")).toBeVisible();
        await expect(panel.getByText("Adresse : Rue de la carte")).toBeVisible();
        await page.evaluate(() => window.geocodeRequests.CadastralParcel.onFailure(new Error("Service indisponible")));
        await expect(panel.getByText("Parcelle : service indisponible")).toBeVisible();
        const copy = panel.getByRole("button", { name : "Copier les coordonnées" });
        await expect(copy).toBeVisible();
        await page.evaluate(() => {
            navigator.clipboard.writeText = async (value) => { window.copiedCoordinates = value; };
        });
        await copy.tap();
        expect(await page.evaluate(() => window.copiedCoordinates)).toMatch(/^-?\d+\.\d{6}, -?\d+\.\d{6}$/);
        await expect(copy.getByRole("status")).toHaveText("Coordonnées copiées");
        await panel.getByRole("button", { name : "Fermer le panneau" }).tap();
        await expect(panel).toBeHidden();
        await expect(trigger).toBeFocused();
    });
});

test("ContextMenu : retrait et réajout du contrôle", async ({ page }, testInfo) => {
    await setup(page, testInfo.project.name, [600, 400]);
    await page.evaluate(() => {
        const { __map : map, contextMenuControl : control } = window;
        map.removeControl(control);
        map.addControl(control);
    });
    expect(await page.evaluate(() => {
        const { __map : map, contextMenuControl : control } = window;
        return {
            controls : map.getControls().getArray().filter((item) => item === control.contextmenu).length,
            overlays : map.getOverlays().getArray().filter((item) => item === control._marker).length
        };
    })).toEqual({ controls : 1, overlays : 1 });
    await page.locator("#map").click({ button : "right", position : { x : 250, y : 180 } });
    await expect(page.locator(".ol-ctx-menu-container").getByText("Adresse / Coordonnées")).toBeVisible();
});

test("ContextMenu Classic : bouton et gutter", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "classic");
    await setup(page, "classic", [600, 400], { position : "top-left", gutter : false });
    const trigger = page.getByRole("button", { name : "Actions au centre de la carte" });
    await expect(trigger.locator("..")).toHaveClass(/gpf-widget-button/);
    await expect(trigger.locator("..")).toHaveClass(/gpf-button-no-gutter/);
    await expect(trigger).toHaveCSS("width", "32px");
});

test("ContextMenu : données de service affichées comme texte", async ({ page }, testInfo) => {
    const theme = testInfo.project.name;
    await setup(page, theme, [600, 400]);
    await page.locator("#map").click({ button : "right", position : { x : 250, y : 180 } });
    await page.locator(".ol-ctx-menu-container").getByText("Adresse / Coordonnées").click();
    await page.evaluate(() => window.geocodeRequests.StreetAddress.onSuccess({
        locations : [{ placeAttributes : { label : "<img src=x>" } }]
    }));
    const text = theme === "classic" ? "Adresse : <img src=x>" : "<img src=x>";
    await expect(page.getByText(text, { exact : true })).toBeVisible();
    await expect(page.locator(".point-info-content img")).toHaveCount(0);
});
