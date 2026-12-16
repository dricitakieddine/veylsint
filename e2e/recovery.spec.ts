import { test, expect } from "@playwright/test";

test.describe("VEYLSINT recovery — visual verification", () => {
  test("home page renders with hero, map, image investigation, backend status", async ({ page }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");

    // Hero renders
    await expect(page.locator(".hero-title")).toBeVisible();

    // Global map section renders with Leaflet container
    await expect(page.locator(".leaflet-map")).toBeVisible({ timeout: 15_000 });
    await expect(page.locator(".global-map-wrapper")).toBeVisible();

    // Backend status section renders
    await expect(page.locator(".backend-status")).toBeVisible();

    // Image investigation section renders
    await expect(page.locator(".image-investigation")).toBeVisible();

    // Capture desktop screenshot
    await page.screenshot({ path: "artifacts/veylsint-home-desktop.png", fullPage: true });
  });

  test("mobile home renders without horizontal overflow", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    await page.waitForLoadState("networkidle");

    await expect(page.locator(".hero-title")).toBeVisible();
    await expect(page.locator(".leaflet-map")).toBeVisible({ timeout: 15_000 });

    const overflow = await page.evaluate(() => {
      const doc = document.documentElement;
      return { width: doc.scrollWidth, clientWidth: doc.clientWidth };
    });
    // Allow a few px of subpixel rounding but no real horizontal overflow.
    expect(overflow.width).toBeLessThanOrEqual(overflow.clientWidth + 4);

    await page.screenshot({ path: "artifacts/veylsint-home-mobile.png", fullPage: true });
  });

  test("map diagnostics panel shows status", async ({ page }) => {
    await page.goto("/", { waitUntil: "domcontentloaded", timeout: 30_000 });

    const toggle = page.locator(".map-diagnostics-toggle");
    await expect(toggle).toBeVisible({ timeout: 20_000 });
    
    // The toggle should exist - check if diagnostics loaded or shows error
    const buttonText = await toggle.textContent();
    const hasAriaExpanded = await toggle.getAttribute("aria-expanded");
    
    if (hasAriaExpanded !== null) {
      // Diagnostics loaded successfully - test expand/collapse
      await expect(toggle).toHaveAttribute("aria-expanded", "false");
      await toggle.click({ force: true });
      await expect(toggle).toHaveAttribute("aria-expanded", "true", { timeout: 5_000 });
      
      const body = page.locator(".map-diagnostics-body");
      await expect(body).toHaveCount(1, { timeout: 5_000 });
    } else {
      // Diagnostics unavailable (API error) - button shows "Map diagnostics unavailable"
      expect(buttonText).toContain("Map diagnostics unavailable");
    }
  });

  test("image investigation shows external manual links honestly", async ({ page }) => {
    await page.goto("/");
    await page.waitForLoadState("networkidle");

    const section = page.locator(".image-investigation");
    await expect(section).toBeVisible();
    await expect(section.locator(".image-provenance")).toBeVisible();

    const links = section.locator(".image-links a");
    await expect(links).toHaveCount(3);
    const first = await links.first().getAttribute("href");
    expect(first).toContain("google.com");
  });
});
