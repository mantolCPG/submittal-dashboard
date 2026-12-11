-- AlterTable
ALTER TABLE "Package" ADD COLUMN     "bodyFileKey" TEXT,
ADD COLUMN     "removedPages" JSONB NOT NULL DEFAULT '[]';
