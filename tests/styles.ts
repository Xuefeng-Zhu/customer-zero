import { createRequire } from "node:module";
// Atlaskit's CommonJS SSR entry loads compiled styles as side effects.
// Playwright checks the real CSS from the bundle in a browser.
const requireForTests = createRequire(import.meta.url);
requireForTests.extensions[".css"] = () => {};
