import { afterEach, describe, expect, it, vi } from "vitest";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("Storybook URL helpers", () => {
  it("uses the local Storybook server by default", async () => {
    vi.stubEnv("VITE_STORYBOOK_URL", "");
    const { getStorybookStoryUrl } = await import("./storybook");

    expect(getStorybookStoryUrl("layout-appheader--application-form-variant")).toBe(
      "http://localhost:6006/?path=/story/layout-appheader--application-form-variant",
    );
  });

  it("removes trailing slashes from the configured base URL", async () => {
    vi.stubEnv("VITE_STORYBOOK_URL", "https://example-storybook.netlify.app///");
    const { getStorybookDocsUrl, getStorybookUrl } = await import("./storybook");

    expect(getStorybookUrl("/?path=/story/foundations-colors--colors")).toBe(
      "https://example-storybook.netlify.app/?path=/story/foundations-colors--colors",
    );
    expect(getStorybookDocsUrl("foundations-colors")).toBe(
      "https://example-storybook.netlify.app/?path=/docs/foundations-colors--docs",
    );
  });

  it("keeps the manager, story, and docs links in the standalone document", async () => {
    vi.stubEnv("VITE_STANDALONE_HTML", "true");
    const { getStorybookUrl, getStorybookStoryUrl, getStorybookDocsUrl } = await import("./storybook");
    const original = new URL(window.location.href);
    const manager = new URL(getStorybookUrl());
    expect(manager.pathname).toBe(original.pathname);
    expect(manager.searchParams.get("offline-storybook")).toBe("manager");
    expect(manager.hash).toBe("#/");
    expect(new URL(getStorybookStoryUrl("example--interactive")).hash).toBe("#/?path=/story/example--interactive");
    expect(new URL(getStorybookDocsUrl("example")).hash).toBe("#/?path=/docs/example--docs");
  });

  it("opens a Library preview directly in the same file", async () => {
    const { standaloneStorybookUrl } = await import("./standaloneStorybook");
    const url = new URL(standaloneStorybookUrl(
      'file:///Downloads/Project%20Review.html?site=asce#/admin-center/library/fields',
      'iframe.html?id=example--interactive&viewMode=story',
    ));
    expect(url.pathname).toBe('/Downloads/Project%20Review.html');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      id: "example--interactive", viewMode: "story", "offline-storybook": "preview",
    });
    expect(url.hash).toBe("");
  });
});
