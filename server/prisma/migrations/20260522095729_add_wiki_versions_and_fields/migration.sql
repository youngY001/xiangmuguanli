-- AlterTable
ALTER TABLE "wiki_pages" ADD COLUMN     "is_pinned" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "view_count" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "wiki_versions" (
    "id" TEXT NOT NULL,
    "page_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "content_html" TEXT,
    "version" INTEGER NOT NULL,
    "created_by_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "wiki_versions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "wiki_versions_page_id_version_idx" ON "wiki_versions"("page_id", "version");

-- CreateIndex
CREATE INDEX "wiki_pages_project_id_title_idx" ON "wiki_pages"("project_id", "title");

-- AddForeignKey
ALTER TABLE "wiki_versions" ADD CONSTRAINT "wiki_versions_page_id_fkey" FOREIGN KEY ("page_id") REFERENCES "wiki_pages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wiki_versions" ADD CONSTRAINT "wiki_versions_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
