import { fileURLToPath } from "node:url"

let userConfig = undefined
try {
  userConfig = await import('./v0-user-next.config')
} catch (e) {
  // ignore error
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  outputFileTracingRoot: fileURLToPath(new URL(".", import.meta.url)),
  outputFileTracingIncludes: {
    "/api/admin/media": ["./node_modules/sharp/**/*", "./node_modules/@img/sharp-*/**/*"],
  },
  ...(process.env.AURA_NEXT_DIST_DIR ? { distDir: process.env.AURA_NEXT_DIST_DIR } : {}),
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
  },
  experimental: {
    webpackBuildWorker: true,
    parallelServerBuildTraces: true,
    parallelServerCompiles: true,
  },
}

mergeConfig(nextConfig, userConfig)

if (process.env.AURA_NEXT_DIST_DIR) {
  const configureWebpack = nextConfig.webpack
  nextConfig.webpack = (config, options) => {
    const result = configureWebpack ? configureWebpack(config, options) : config
    // Keep preview data and local QA browser logs from retriggering HMR.
    if (options.dev) {
      result.watchOptions = {
        ...result.watchOptions,
        ignored: /(?:^|[\\/])(?:node_modules|\.git|\.next|\.cache|\.gstack)(?:[\\/]|$)/,
      }
    }
    return result
  }
}

// Expose only the modern publishable key to the client build.
delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
const publishableKey = nextConfig.env?.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
if (nextConfig.env) {
  delete nextConfig.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  delete nextConfig.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
}
if (typeof publishableKey === 'string' && /^sb_publishable_[A-Za-z0-9_-]+$/.test(publishableKey)) {
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = publishableKey
} else {
  delete process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
}

function mergeConfig(nextConfig, userConfig) {
  if (!userConfig) {
    return
  }

  for (const key in userConfig) {
    if (
      typeof nextConfig[key] === 'object' &&
      !Array.isArray(nextConfig[key])
    ) {
      nextConfig[key] = {
        ...nextConfig[key],
        ...userConfig[key],
      }
    } else {
      nextConfig[key] = userConfig[key]
    }
  }
}

export default nextConfig
