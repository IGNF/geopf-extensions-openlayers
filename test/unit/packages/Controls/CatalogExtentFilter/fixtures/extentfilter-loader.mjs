// Neutralise les imports CSS du contrôle ; les autres résolutions passent au loader suivant.
export async function resolve (specifier, context, nextResolve) {
    if (specifier.endsWith(".css")) {
        return { url : "data:text/javascript,export default {};", shortCircuit : true };
    }
    return nextResolve(specifier, context);
}
