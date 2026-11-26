import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatPrice } from "@/lib/format";
import type { VehicleRevenueReport } from "@/types/types";

// Los mismos números que las barras de ingresos, en filas, con el total al pie.
export default function RevenueTable({
  report,
}: {
  report: VehicleRevenueReport;
}) {
  const money = (n: number) => formatPrice(n, report.currency);
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="pl-0">Vehículo</TableHead>
          <TableHead>Placa</TableHead>
          <TableHead className="text-right">Reservas</TableHead>
          <TableHead className="text-right">Días</TableHead>
          <TableHead className="text-right">Promedio</TableHead>
          <TableHead className="pr-0 text-right">Ingresos</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {report.rows.map((row) => (
          <TableRow key={row.vehicleId}>
            <TableCell className="pl-0 font-semibold whitespace-nowrap">
              {row.brand} {row.model}
            </TableCell>
            <TableCell className="whitespace-nowrap text-muted-foreground">
              {row.plate}
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {row.reservations}
            </TableCell>
            <TableCell className="text-right tabular-nums">
              {row.days}
            </TableCell>
            <TableCell className="text-right whitespace-nowrap tabular-nums">
              {money(row.averageAmount)}
            </TableCell>
            <TableCell className="pr-0 text-right font-semibold whitespace-nowrap tabular-nums">
              {money(row.totalAmount)}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
      <TableFooter className="bg-transparent">
        <TableRow>
          <TableCell className="pl-0" colSpan={2}>
            Total
          </TableCell>
          <TableCell className="text-right tabular-nums">
            {report.totals.reservations}
          </TableCell>
          <TableCell className="text-right tabular-nums">
            {report.totals.days}
          </TableCell>
          <TableCell />
          <TableCell className="pr-0 text-right whitespace-nowrap tabular-nums">
            {money(report.totals.totalAmount)}
          </TableCell>
        </TableRow>
      </TableFooter>
    </Table>
  );
}
