-- AlterTable
ALTER TABLE "RequiredSubmittal" ADD COLUMN     "costCode" TEXT NOT NULL DEFAULT '';

-- CreateTable
CREATE TABLE "Purchaser" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "title" TEXT NOT NULL DEFAULT '',
    "email" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "Purchaser_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CostCode" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "division" TEXT NOT NULL DEFAULT '',
    "divisionTitle" TEXT NOT NULL DEFAULT '',
    "purchaserName" TEXT NOT NULL DEFAULT '',
    "bundle" TEXT NOT NULL DEFAULT '',
    "notes" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "CostCode_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Purchaser_name_key" ON "Purchaser"("name");

-- CreateIndex
CREATE UNIQUE INDEX "CostCode_code_key" ON "CostCode"("code");

-- CreateIndex
CREATE INDEX "CostCode_division_idx" ON "CostCode"("division");
