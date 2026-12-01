import { useSearchParams } from "react-router";

// "Ver como tabla" vive en la URL (?vista=tabla), como todo lo visible: se puede recargar y
// compartir. Afecta a todos los gráficos de la página.
export function useChartView() {
  const [params, setParams] = useSearchParams();
  const table = params.get("vista") === "tabla";
  const toggle = () =>
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        if (table) next.delete("vista");
        else next.set("vista", "tabla");
        return next;
      },
      { replace: true },
    );
  return { table, toggle };
}
