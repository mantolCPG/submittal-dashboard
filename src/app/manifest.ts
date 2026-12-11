import type { MetadataRoute } from "next";
import { APP_NAME, APP_TAGLINE } from "@/lib/brand";

// Lets Edge and Chrome install the site as a desktop app with its own window and icon.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: `${APP_NAME} ${APP_TAGLINE}`,
    short_name: APP_NAME,
    description: "Center Park's company hub: submittals and more",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#000000",
    theme_color: "#000000",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
