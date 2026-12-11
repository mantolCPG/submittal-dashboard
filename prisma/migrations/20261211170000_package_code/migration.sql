-- AlterTable
ALTER TABLE "Package" ADD COLUMN     "code" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Package_code_key" ON "Package"("code");

