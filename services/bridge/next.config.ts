import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // El FIT SDK de Garmin es ESM puro y se usa solo en el servidor.
  serverExternalPackages: ["@garmin/fitsdk", "postgres"],
  poweredByHeader: false,
};

export default nextConfig;
