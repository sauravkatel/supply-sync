import process from "node:process";

/** @type {import('next').NextConfig} */
const nextConfig = {
  devIndicators: false,
  allowedDevOrigins: ["*.trycloudflare.com"],
  async rewrites() {
    const apiOrigin = process.env.SUPPLY_SYNC_API_ORIGIN?.replace(/\/+$/, "");

    return [
      ...(apiOrigin
        ? [
            {
              source: "/api/v1/:path*",
              destination: `${apiOrigin}/api/v1/:path*`,
            },
          ]
        : []),
    ];
  },
};

export default nextConfig;
