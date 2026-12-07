export async function resolve (specifier, context, nextResolve) {
    if (specifier === "loglevel") {
        return {
            url : "data:text/javascript," + encodeURIComponent(`
                import { createRequire } from "node:module";
                const log = createRequire(${JSON.stringify(import.meta.url)})("loglevel");
                export const { enableAll, disableAll, getLogger, getLoggers } = log;
            `),
            shortCircuit : true
        };
    }
    try {
        return await nextResolve(specifier, context);
    } catch (error) {
        if (!["ERR_MODULE_NOT_FOUND", "ERR_UNSUPPORTED_DIR_IMPORT"].includes(error.code) ||
            (!specifier.startsWith(".") && !specifier.startsWith("ol/"))) {
            throw error;
        }
        return nextResolve(specifier + ".js", context);
    }
}
