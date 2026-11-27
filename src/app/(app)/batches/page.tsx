import Link from "next/link";
import { Layers, Plus } from "lucide-react";
import { AutoRefresh } from "@/components/auto-refresh";
import { BatchTable } from "@/components/batch-table";
import { Body, Empty, PageHeader } from "@/components/ui";
import { getLab, type BatchSummary } from "@/lib/db";

export const metadata = { title: "Batches" };

export default async function Batches() {
  const { db } = await getLab();
  // ponytail: latest 200 batches, add paging when a lab passes that
  const { data: batches } = await db.from("batch_summary").select("*").order("created_at", { ascending: false }).limit(200).returns<BatchSummary[]>();

  return (
    <>
      <AutoRefresh active={!!batches?.some((b) => b.processing)} />
      <PageHeader title="Batches" />
      <Body>
        {batches?.length ? (
          <BatchTable batches={batches} />
        ) : (
          <Empty icon={<Layers className="size-6" aria-hidden />} title="No batches yet">
            <Link href="/batches/new" className="btn btn-primary mt-3"><Plus className="size-4" aria-hidden /> New batch</Link>
          </Empty>
        )}
      </Body>
    </>
  );
}
