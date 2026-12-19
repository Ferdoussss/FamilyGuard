import { THEME_CSS } from "./theme.js";
import { APP_CORE } from "./app-core.js";
import { APP_PAGES_A } from "./app-pages-a.js";
import { APP_PAGES_B } from "./app-pages-b.js";

/**
 * The parent console, assembled from plain strings so the Worker needs no build step.
 * Pages load before the core; both only touch the DOM once the core boots.
 */
export const DASHBOARD_HTML =
  '<!doctype html><html lang="en" dir="ltr" data-theme="dark"><head>' +
  '<meta charset="utf-8">' +
  '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">' +
  '<meta name="color-scheme" content="dark light">' +
  '<meta name="robots" content="noindex">' +
  '<title>FamilyGuard — Parent Console</title>' +
  '<style>' + THEME_CSS + '</style>' +
  '</head><body><div id="app"></div>' +
  '<script>' + APP_PAGES_A + '</script>' +
  '<script>' + APP_PAGES_B + '</script>' +
  '<script>' + APP_CORE + '</script>' +
  '</body></html>';
