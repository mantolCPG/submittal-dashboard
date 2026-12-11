-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT,
    "isCompanyAdmin" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSignInAt" TIMESTAMP(3),

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CsiSection" (
    "id" TEXT NOT NULL,
    "division" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "scope" TEXT NOT NULL DEFAULT '',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "CsiSection_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SubmittalType" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "formaName" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "defaultOn" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "SubmittalType_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CostCodeCsi" (
    "id" TEXT NOT NULL,
    "costCode" TEXT NOT NULL,
    "csiCode" TEXT NOT NULL,

    CONSTRAINT "CostCodeCsi_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Project" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "number" TEXT NOT NULL DEFAULT '',
    "market" TEXT NOT NULL DEFAULT '',
    "preparedBy" TEXT NOT NULL DEFAULT '',
    "targetStart" TIMESTAMP(3),
    "reviewCycleDays" INTEGER NOT NULL DEFAULT 14,
    "defaultPriority" TEXT NOT NULL DEFAULT 'Normal',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "coverTemplateId" TEXT,

    CONSTRAINT "Project_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProjectMember" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'MEMBER',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProjectMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CostCodeAssignment" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "costCode" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "agentName" TEXT NOT NULL DEFAULT '',
    "agentEmail" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "CostCodeAssignment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RequiredSubmittal" (
    "id" TEXT NOT NULL,
    "projectId" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "specSection" TEXT NOT NULL,
    "specSectionName" TEXT NOT NULL DEFAULT '',
    "subSpecSection" TEXT NOT NULL DEFAULT '',
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL DEFAULT '',
    "type" TEXT NOT NULL DEFAULT '',
    "priority" TEXT NOT NULL DEFAULT 'Normal',
    "responsibleContractor" TEXT NOT NULL DEFAULT '',
    "submitterDueDate" TIMESTAMP(3),
    "manager" TEXT NOT NULL DEFAULT '',
    "managerDueDate" TIMESTAMP(3),
    "watchers" TEXT NOT NULL DEFAULT '',
    "requiredDate" TIMESTAMP(3),
    "requiredApprovalDate" TIMESTAMP(3),
    "requiredOnJobSiteDate" TIMESTAMP(3),
    "leadTimeDays" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RequiredSubmittal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "CoverTemplate" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "fileKey" TEXT NOT NULL,
    "fieldMap" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "CoverTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Package" (
    "id" TEXT NOT NULL,
    "submittalId" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "vendor" TEXT NOT NULL DEFAULT '',
    "remarks" TEXT NOT NULL DEFAULT '',
    "changeSummary" TEXT NOT NULL DEFAULT '',
    "mergedFileKey" TEXT,
    "pageCount" INTEGER NOT NULL DEFAULT 0,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Package_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PackageFile" (
    "id" TEXT NOT NULL,
    "packageId" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "fileKey" TEXT NOT NULL,
    "pdfKey" TEXT,
    "sha256" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "PackageFile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PackagePage" (
    "id" TEXT NOT NULL,
    "packageId" TEXT NOT NULL,
    "pageNumber" INTEGER NOT NULL,
    "sourceFile" TEXT NOT NULL,
    "textHash" TEXT NOT NULL,
    "text" TEXT NOT NULL DEFAULT '',
    "status" TEXT NOT NULL DEFAULT 'new',
    "matchedPage" INTEGER,

    CONSTRAINT "PackagePage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "CsiSection_code_key" ON "CsiSection"("code");

-- CreateIndex
CREATE UNIQUE INDEX "SubmittalType_name_key" ON "SubmittalType"("name");

-- CreateIndex
CREATE INDEX "CostCodeCsi_csiCode_idx" ON "CostCodeCsi"("csiCode");

-- CreateIndex
CREATE UNIQUE INDEX "CostCodeCsi_costCode_csiCode_key" ON "CostCodeCsi"("costCode", "csiCode");

-- CreateIndex
CREATE UNIQUE INDEX "ProjectMember_projectId_userId_key" ON "ProjectMember"("projectId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "CostCodeAssignment_projectId_costCode_key" ON "CostCodeAssignment"("projectId", "costCode");

-- CreateIndex
CREATE INDEX "RequiredSubmittal_projectId_idx" ON "RequiredSubmittal"("projectId");

-- CreateIndex
CREATE UNIQUE INDEX "Package_submittalId_revision_key" ON "Package"("submittalId", "revision");

-- AddForeignKey
ALTER TABLE "Project" ADD CONSTRAINT "Project_coverTemplateId_fkey" FOREIGN KEY ("coverTemplateId") REFERENCES "CoverTemplate"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectMember" ADD CONSTRAINT "ProjectMember_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ProjectMember" ADD CONSTRAINT "ProjectMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CostCodeAssignment" ADD CONSTRAINT "CostCodeAssignment_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RequiredSubmittal" ADD CONSTRAINT "RequiredSubmittal_projectId_fkey" FOREIGN KEY ("projectId") REFERENCES "Project"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Package" ADD CONSTRAINT "Package_submittalId_fkey" FOREIGN KEY ("submittalId") REFERENCES "RequiredSubmittal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Package" ADD CONSTRAINT "Package_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PackageFile" ADD CONSTRAINT "PackageFile_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES "Package"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PackagePage" ADD CONSTRAINT "PackagePage_packageId_fkey" FOREIGN KEY ("packageId") REFERENCES "Package"("id") ON DELETE CASCADE ON UPDATE CASCADE;
