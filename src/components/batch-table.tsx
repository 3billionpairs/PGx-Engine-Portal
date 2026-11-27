import Link from "next/link";
import type { BatchSummary } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { batchStatus, NoWrap, StatusPill } from "./ui";

export function BatchTable({ batches }: { batches: BatchSummary[] }) {
  return (
    <div className="panel overflow-x-auto">
      <table className="tbl">
        <thead>
          <tr>
            <th>Batch</th>
            <th>Submitted</th>
            <th>Submitted by</th>
            <th className="text-right">Samples</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {batches.map((b) => {
            const s = batchStatus(b);
            return (
              <tr key={b.id}>
                <td><Link href={`/batches/${b.id}`} className="row-link link font-semibold"><NoWrap>{b.code}</NoWrap></Link></td>
                <td className="whitespace-nowrap text-ink-2">{fmtDateTime(b.created_at)}</td>
                <td className="text-ink-2">{b.created_by}</td>
                <td className="text-right tabular-nums">{b.total}</td>
                <td><StatusPill status={s.status} label={s.label} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
