/** @type {import('next').NextConfig} */
const nextConfig = {
  images: { unoptimized: true },
  poweredByHeader: false,
  // Same origin API proxy (v3.2.2): the browser only ever talks to this
  // Next.js server, which forwards /api/* to the live Render API. That
  // removes the CORS failure that blocked signup from a local run, where
  // the browser called the Render API directly from localhost and the
  // API only allows the Vercel origin. NEXT_PUBLIC_API_BASE_URL still
  // wins when it is set (for example on Vercel), so the proxy is only
  // the fallback for local runs without an env var.
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination: "https://bloodaxis-api.onrender.com/api/:path*",
      },
    ];
  },
};

module.exports = nextConfig;
