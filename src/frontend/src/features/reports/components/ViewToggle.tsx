import { ChartBarBig, Table2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useChartView } from "../view";

// Alterna un gráfico y una tabla con los mismos datos.
export default function ViewToggle() {
  const { table, toggle } = useChartView();
  return (
    <Button
      variant="outline"
      size="sm"
      className="rounded-full"
      aria-pressed={table}
      onClick={toggle}
    >
      {table ? <ChartBarBig /> : <Table2 />}
      {table ? "Ver como barras" : "Ver como tabla"}
    </Button>
  );
}
