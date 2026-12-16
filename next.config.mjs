let userConfig = undefined
try {
  userConfig = await import('./v0-user-next.config')
} catch (e) {
  // ignore error
}

/** @type {import('next').NextConfig} */
const nextConfig = {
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
