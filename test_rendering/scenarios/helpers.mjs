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
