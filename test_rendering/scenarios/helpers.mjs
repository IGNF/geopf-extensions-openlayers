/**
 * Aides partagées par les scénarios (côté Node / Playwright uniquement).
 *
 * Un scénario peut définir `interact({ page, stage, mode })` : une interaction simple
 * (ouvrir le panneau, cliquer sur un bouton...) après laquelle une seconde capture
 * "<id>-<mode>-<state>" est prise.
 */

/** Racine du widget testé (le 1er élément `.gpf-widget` de la zone photographiée). */
export function widget (stage) {
    return stage.locator(".gpf-widget, .GPwidget").first();
}

/**
 * Clique sur le bouton d'ouverture du widget (classe GPshowOpen, commune à tous les widgets
 * à panneau) puis attend l'ouverture du panneau s'il y en a un.
 */
export async function openPanel (stage, { button = "button.GPshowOpen", panel = "dialog.GPpanel[open], dialog.gpf-panel[open], .GPpanel:visible" } = {}) {
    await stage.locator(button).first().click();
    await stage.locator(panel).first().waitFor({ state : "visible", timeout : 5000 }).catch(() => {});
}

/** Déplace la souris à une position relative à la zone photographiée. */
export async function moveMouseInStage (page, stage, x, y) {
    const box = await stage.boundingBox();
    await page.mouse.move(box.x + x, box.y + y, { steps : 4 });
}

/**
 * Fabrique un scénario "widget à bouton + panneau" :
 * rendu fermé, puis rendu après un clic sur le bouton d'ouverture.
 *
 * @param {Object} def - id, label, control, options, position, mapSize, aloneSize, skip, create, setup
 * @returns {Object} scénario
 */
export function panelWidget (def) {
    return Object.assign({
        position : "top-left",
        interactionName : "open",
        async interact ({ stage }) {
            await openPanel(stage);
        }
    }, def);
}

/** Coordonnées page d'un point exprimé dans la zone photographiée. */
export async function stagePoint (stage, x, y) {
    const box = await stage.boundingBox();
    return [box.x + x, box.y + y];
}

/** Clic à une position relative à la zone photographiée (le pointeur s'y déplace d'abord). */
export async function clickInStage (page, stage, x, y) {
    const [px, py] = await stagePoint(stage, x, y);
    await page.mouse.move(px, py, { steps : 4 });
    await page.mouse.click(px, py);
}

/** Double-clic à une position relative à la zone photographiée. */
export async function dblclickInStage (page, stage, x, y) {
    const [px, py] = await stagePoint(stage, x, y);
    await page.mouse.dblclick(px, py);
}

/** Attend que la vue de la carte ne bouge plus (animation, recentrage...). */
export async function settleView (page) {
    await page.waitForFunction(() => !window.__map || (!window.__map.getView().getAnimating() && !window.__map.getView().getInteracting()));
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

/**
 * Saisie d'un point sur la carte : clic sur le picto "pointer un lieu sur la carte" puis clic sur la carte,
 * puis attente de la stabilité de la vue (la carte peut se recentrer après la saisie).
 */
export async function pickOnMap (page, stage, buttonSelector, x, y) {
    await stage.locator(buttonSelector).first().click();
    await clickInStage(page, stage, x, y);
    await settleView(page);
}
