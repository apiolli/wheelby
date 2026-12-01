import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { PermissionRequestsReportRow } from "@/types/types";
import { byMonth, totalsByStatus } from "../permissions";
import { formatPeriod } from "../range";

// Los mismos números que la barra segmentada: una fila por mes y una columna por estado.
export default function PermissionTable({
  rows,
}: {
  rows: PermissionRequestsReportRow[];
}) {
  const columns = totalsByStatus(rows);
  const months = byMonth(rows);
  const countOf = (month: (typeof months)[number], key: string) =>
    month.segments.find((s) => s.group.key === key)?.count ?? 0;

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="pl-0">Mes</TableHead>
          {columns.map(({ group }) => (
            <TableHead key={group.key} className="text-right">
              {group.label}
            </TableHead>
          ))}
          <TableHead className="pr-0 text-right">Total</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {months.map((month) => (
          <TableRow key={month.period}>
            <TableCell className="pl-0 font-semibold whitespace-nowrap">
              {formatPeriod(month.period)}
            </TableCell>
            {columns.map(({ group }) => (
              <TableCell key={group.key} className="text-right tabular-nums">
                {countOf(month, group.key)}
              </TableCell>
            ))}
            <TableCell className="pr-0 text-right font-semibold tabular-nums">
              {month.total}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
      <TableFooter className="bg-transparent">
        <TableRow>
          <TableCell className="pl-0">Total</TableCell>
          {columns.map(({ group, count }) => (
            <TableCell key={group.key} className="text-right tabular-nums">
              {count}
            </TableCell>
          ))}
          <TableCell className="pr-0 text-right tabular-nums">
            {columns.reduce((sum, c) => sum + c.count, 0)}
          </TableCell>
        </TableRow>
      </TableFooter>
    </Table>
  );
}
