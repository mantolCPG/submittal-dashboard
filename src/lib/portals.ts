/**
 * Portals shown on the home page. Add a new one here when it is built; set href to make it live.
 * Placeholders (no href) show as "Coming soon" so people can see where the hub is going.
 */
export type Portal = { key: string; title: string; blurb: string; href?: string; icon: string; color: string };

export const PORTALS: Portal[] = [
  { key: "purchasing", title: "Purchasing", blurb: "Submittal packages, Center Park cost code assignments and purchasing tools.", href: "/purchasing", icon: "cart", color: "#0a84ff" },
  { key: "directory", title: "Project Directory", blurb: "Owners, architects, engineers and subs for every job.", icon: "people", color: "#ff9f0a" },
  { key: "closeout", title: "Closeout & Warranties", blurb: "O&M manuals, warranties and attic stock, ready at turnover.", icon: "box", color: "#bf5af2" },
  { key: "documents", title: "Company Documents", blurb: "Templates, standards, forms and policies in one place.", icon: "folder", color: "#64d2ff" },
  { key: "safety", title: "Safety", blurb: "Site inspections, toolbox talks and incident reports.", icon: "shield", color: "#ff453a" },
];

/** Tools inside the Purchasing portal. */
export const PURCHASING_TOOLS: Portal[] = [
  { key: "submittals", title: "Submittals", blurb: "Build submittal packages, track revisions and export the Forma log.", href: "/submittals", icon: "doc", color: "#0a84ff" },
  { key: "cost-codes", title: "Cost Code Assignments", blurb: "Every Center Park cost code with its CSI division and assigned purchaser.", href: "/purchasing/cost-codes", icon: "list", color: "#30d158" },
  { key: "buyout", title: "Buyout Tracker", blurb: "Bid leveling, subcontract and PO status by cost code.", icon: "cart", color: "#ff9f0a" },
];

export const ICONS: Record<string, string[]> = {
  list: ["M9 6h11", "M9 12h11", "M9 18h11", "M4 6h.01", "M4 12h.01", "M4 18h.01"],
  doc: ["M7 3h7l5 5v13H7z", "M14 3v5h5", "M10 14l2 2 4-4"],
  cart: ["M3 4h2l2.4 11h10.2L20 7H6.2", "M9 20h.01", "M17 20h.01"],
  people: ["M16 19v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1", "M9.5 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6", "M21 19v-1a4 4 0 0 0-3-3.87", "M15.5 4.13a3 3 0 0 1 0 5.74"],
  box: ["M21 8 12 3 3 8v8l9 5 9-5z", "M3 8l9 5 9-5", "M12 13v8"],
  folder: ["M3 6a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"],
  shield: ["M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6z", "M9 12l2 2 4-4"],
};
