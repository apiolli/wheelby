import { m } from "motion/react";

import RevenueReport from "@/features/reports/components/RevenueReport";
import { ENTER } from "@/lib/motion";
import HostSubnav from "../components/HostSubnav";

// Ingresos del anfitrión (RF-REP-02): sus vehículos en el período elegido (?desde=&hasta=). La
// API responde con scope "own" para el rol Estándar.
export default function HostRevenuePage() {
  return (
    <main className="px-gutter pt-6 pb-16">
      <div className="mx-auto grid max-w-240 grid-cols-1 gap-6">
        <HostSubnav />
        <m.header {...ENTER}>
          <h1 className="text-[26px] leading-tight font-bold tracking-tight md:text-[30px]">
            Ingresos
          </h1>
          <p className="mt-1 text-[14.5px] text-muted-foreground">
            Cuánto generó cada uno de tus vehículos y cuántos días estuvo
            alquilado.
          </p>
        </m.header>
        <RevenueReport linkToVehicle />
      </div>
    </main>
  );
}
