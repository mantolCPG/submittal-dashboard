import NextAuth from "next-auth";
import type { Provider } from "next-auth/providers";
import MicrosoftEntraID from "next-auth/providers/microsoft-entra-id";
import Credentials from "next-auth/providers/credentials";
import { prisma } from "@/lib/db";

const providers: Provider[] = [];

if (process.env.AUTH_MICROSOFT_ENTRA_ID_ID) {
  // Microsoft 365 sign-in. Issuer is https://login.microsoftonline.com/<tenant-id>/v2.0
  providers.push(MicrosoftEntraID({ issuer: process.env.AUTH_MICROSOFT_ENTRA_ID_ISSUER }));
}

/**
 * Demo sign-in: any email plus a chosen role, no Microsoft registration needed.
 * For local dev and test previews only. Turn AUTH_DEMO_MODE off before real project data goes in.
 */
export const demoMode = process.env.AUTH_DEMO_MODE === "1";

if (demoMode) {
  providers.push(
    Credentials({
      id: "demo",
      name: "Demo sign-in",
      credentials: { email: { label: "Email", type: "email" }, role: { label: "Role", type: "text" } },
      authorize: async (creds) => {
        const email = String(creds?.email ?? "").trim().toLowerCase();
        if (!/^[^@\s]+@[^@\s]+$/.test(email)) return null;
        const role = String(creds?.role ?? "MEMBER");
        const user = await prisma.user.upsert({
          where: { email },
          update: { isCompanyAdmin: role === "COMPANY_ADMIN", role },
          create: { email, name: email.split("@")[0], isCompanyAdmin: role === "COMPANY_ADMIN", role },
        });
        // Project roles: join every project with the chosen role so each role can be tried right away.
        if (role !== "COMPANY_ADMIN") {
          const projects = await prisma.project.findMany({ select: { id: true } });
          for (const p of projects) {
            await prisma.projectMember.upsert({
              where: { projectId_userId: { projectId: p.id, userId: user.id } },
              update: { role: role === "PROJECT_ADMIN" ? "ADMIN" : "MEMBER" },
              create: { projectId: p.id, userId: user.id, role: role === "PROJECT_ADMIN" ? "ADMIN" : "MEMBER" },
            });
          }
        }
        return { id: user.id, email, name: user.name ?? email };
      },
    }),
  );
}

function adminEmails() {
  return (process.env.COMPANY_ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers,
  session: { strategy: "jwt" },
  pages: { signIn: "/signin" },
  callbacks: {
    // Every sign-in creates or refreshes the app's own user row, keyed by email.
    async signIn({ user }) {
      const email = user.email?.toLowerCase();
      if (!email) return false;
      const isAdmin = adminEmails().includes(email);
      await prisma.user.upsert({
        where: { email },
        update: { name: user.name ?? undefined, lastSignInAt: new Date(), ...(isAdmin ? { isCompanyAdmin: true, role: "COMPANY_ADMIN" } : {}) },
        create: { email, name: user.name ?? null, isCompanyAdmin: isAdmin, role: isAdmin ? "COMPANY_ADMIN" : "MEMBER", lastSignInAt: new Date() },
      });
      return true;
    },
    async jwt({ token, user }) {
      if (user?.email) token.email = user.email.toLowerCase();
      return token;
    },
  },
});
