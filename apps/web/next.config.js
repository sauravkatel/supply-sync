import process from "node:process";

/** @type {import('next').NextConfig} */
const nextConfig = {
  devIndicators: false,
  allowedDevOrigins: ["**.*"],
  async rewrites() {
    const apiOrigin = "13.232.79.93" || process.env.SUPPLY_SYNC_API_ORIGIN?.replace(/\/+$/, "");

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
