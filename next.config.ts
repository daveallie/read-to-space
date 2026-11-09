import type { NextConfig } from "next";

if (process.env.VERCEL_ENV === "production" && !process.env.NEXT_PUBLIC_CONTACT_EMAIL) {
  throw new Error(
    "NEXT_PUBLIC_CONTACT_EMAIL must be set for Vercel production builds: the footer's DMCA/takedown contact is required.",
  );
}

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
};

export default nextConfig;
