import type { Snapshot, Verdict } from "../contract";
import { checkSnapshot } from "./model";

export class ConnectionError extends Error {}

function inForge() {
  const injected = (window as Window & { __bridge?: { callBridge?: unknown } }).__bridge;
  return window.top !== window && typeof injected?.callBridge === "function";
}

export async function enableTheme() {
  if (inForge()) {
    try {
      const { view } = await import("@forge/bridge");
      await view.theme.enable();
      return;
    } catch {
      // An unavailable host theme should never block the sample.
    }
  }
  const { setGlobalTheme } = await import("@atlaskit/tokens/set-global-theme");
  await setGlobalTheme({ colorMode: "auto", light: "light", dark: "dark" });
}

async function connect(project?: string) {
  if (!inForge()) {
    throw new ConnectionError("Live cases are available in the installed Customer Zero page in Jira. You can use the sample offline.");
  }
  const bridge = await import("@forge/bridge");
  const context = await bridge.view.getContext();
  const key = context.extension?.project?.key;
  if (typeof key !== "string" || !key || (project && key !== project)) {
    throw new ConnectionError("Open Customer Zero again from the current Jira project.");
  }
  return { ...bridge, projectKey: key };
}

export async function fetchCases(project?: string) {
  const { invoke, projectKey } = await connect(project);
  const result = await invoke<Snapshot | { problem: string }>("getSnapshot", { projectKey });
  if ("problem" in result) throw new ConnectionError(result.problem + " Showing the sample.");
  if (!("suite" in result)) throw new Error("Missing suite");
  return checkSnapshot(result, projectKey);
}

export async function saveReport(project: string, version: string, reportJson: string) {
  const { invoke, projectKey } = await connect(project);
  const verdict = await invoke<Verdict>("report", { projectKey, reportJson });
  if (!("version" in verdict) || verdict.version !== version || !Array.isArray(verdict.rows)) throw new Error("Suite changed");
  return verdict;
}

export async function openIssue(project: string, key: string) {
  const { router } = await connect(project);
  await router.open("/browse/" + encodeURIComponent(key));
}
