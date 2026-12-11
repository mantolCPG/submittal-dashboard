import pkg from "../../package.json";

/** Version shown in the footer: release number from package.json plus the exact build (git commit). */
export const APP_VERSION = pkg.version;
export const BUILD = (process.env.RENDER_GIT_COMMIT || process.env.GIT_COMMIT || process.env.GITHUB_SHA || "").slice(0, 7);
/** "production" or "staging" (set APP_ENV=staging on the staging copy). */
export const APP_ENV = process.env.APP_ENV === "staging" ? "staging" : process.env.NODE_ENV === "production" ? "production" : "development";
