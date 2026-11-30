import { expect, it } from "vitest";
import { isAnalyticsHost } from "./analytics-hosts";

it.each([
  "www.googletagmanager.com",
  "www.google-analytics.com",
  "region1.google-analytics.com",
  "analytics.google.com",
])("%s 는 GA 호스트다", (host) => expect(isAnalyticsHost(host)).toBe(true));

it.each([
  "pabom.app",
  "google-analytics.com.evil.com",
  "www.google.com",
  "notanalytics.google.com",
])("%s 는 아니다", (host) => expect(isAnalyticsHost(host)).toBe(false));
