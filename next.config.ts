import type { NextConfig } from "next";

/**
 * A static export (out/): the site has no server code, so it is plain files,
 * served from Cloudflare (wrangler.jsonc). Cache rules for the 3D assets live
 * in public/_headers (Cloudflare) and vercel.json (Vercel), since a static
 * export cannot set headers itself.
 */
const nextConfig: NextConfig = {
  output: "export",
  reactStrictMode: true,
  experimental: { optimizePackageImports: ["lucide-react", "@react-three/drei"] },
};

export default nextConfig;
