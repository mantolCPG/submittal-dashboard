import { redirect } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/db";
import { currentUser } from "@/lib/session";

/** Where a package QR code lands: sign in if needed, then open the package in its project library. */
export default async function PackageByCode({ params }: { params: Promise<{ code: string }> }) {
  const { code: raw } = await params;
  const code = decodeURIComponent(raw).trim().toUpperCase();
  const user = await currentUser();
  if (!user) redirect(`/signin?next=${encodeURIComponent(`/p/${code}`)}`);
  const pkg = await prisma.package.findUnique({ where: { code }, include: { submittal: { select: { projectId: true } } } });
  if (pkg) {
    const ok = user.isCompanyAdmin || (await prisma.projectMember.findUnique({ where: { projectId_userId: { projectId: pkg.submittal.projectId, userId: user.id } } }));
    if (ok) redirect(`/projects/${pkg.submittal.projectId}/library/${pkg.id}`);
  }
  return (
    <div className="mx-auto mt-16 max-w-md card p-8 text-center">
      <div className="text-lg font-semibold text-white">{pkg ? "No access to this project" : "Package not found"}</div>
      <p className="mt-2 text-sm text-slate-500">
        {pkg ? `Package ${code} belongs to a project you are not a member of. Ask a project admin to add you.` : `No package has the ID ${code}.`}
      </p>
      <Link href="/find" className="btn mt-5 inline-block">Search packages</Link>
    </div>
  );
}
