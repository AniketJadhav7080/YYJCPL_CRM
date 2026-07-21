import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
};

// Injected by @sentry/nextjs — wraps with SentryWebpackPlugin
import { withSentryConfig } from "@sentry/nextjs";

const sentryConfig = {
  org: process.env.SENTRY_ORG || "yyjcpl",
  project: process.env.SENTRY_PROJECT || "yyjcpl-crm",
  silent: !process.env.CI,
  widenClientFileUpload: true,
  hideSourceMaps: true,
  disableLogger: true,
  tunnelRoute: "/monitoring",
};

export default process.env.NEXT_PUBLIC_SENTRY_DSN
  ? withSentryConfig(nextConfig, sentryConfig)
  : nextConfig;
