import type { MetadataRoute } from "next";

// Lets Edge and Chrome install the site as a desktop app with its own window and icon.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Submittals",
    short_name: "Submittals",
    description: "Build submittal packages and Autodesk Forma import files",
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
