-- AlterTable
ALTER TABLE "User" ADD COLUMN     "firstName" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "lastName" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "role" TEXT NOT NULL DEFAULT 'MEMBER';


-- Existing company admins keep full access.
UPDATE "User" SET "role" = 'COMPANY_ADMIN' WHERE "isCompanyAdmin" = true;
-- Anyone already running a project becomes a project admin.
UPDATE "User" SET "role" = 'PROJECT_ADMIN' WHERE "role" = 'MEMBER' AND "id" IN (SELECT "userId" FROM "ProjectMember" WHERE "role" = 'ADMIN');
