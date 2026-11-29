"use client";
import { Fragment, useEffect, useMemo, useState } from "react";
import { XScroll } from "@/components/XScroll";
import Link from "next/link";
import { ListBox, Select } from "@heroui/react";
import { Clock, Download, Gauge, Ship, Target } from "lucide-react";
import { Card, PageTitle } from "@/components/ui";
import { StatGrid } from "@/components/StatCard";
import { ProcessRouteTabs } from "@/components/ProcessRoute";
import { MonthClosing } from "@/components/MonthClosing";
import { Fold } from "@/components/Fold";
import { AnimatedNumber, SERVICE_STYLE, ServiceBadge, ServiceSplitBar } from "@/components/Service";
import { motion } from "framer-motion";
import { cn } from "@/lib/cn";
import { DATA_EVENT } from "@/components/UploadCenter";
import { MONTHS, SITE_INFO, STATUS_LABEL, type Site, type Status } from "@/lib/hsp";

type Cell = { m: number; status: Status; service: "A TIEMPO" | "FUERA DE TIEMPO" | null; n: number };
type Data = {
  year: number; years: number[]; centers: string[]; cl: string[]; target: number;
  pcl: Cell[]; yur: Cell[]; reasons: { site: Site; reason: string | null; n: number }[];
};

const pct = (a: number, n: number) => (n ? Math.round((a / n) * 100) : null);
/** HSP = promedio de PCL y YUR sin redondear antes (como AVERAGE() en el Excel). */
const hspOf = (p: [number, number], y: [number, number]) => {
  const r = [p, y].filter(([, n]) => n).map(([a, n]) => (a / n) * 100);
  return r.length ? Math.round(r.reduce((t, v) => t + v, 0) / r.length) : null;
};
const fmtPct = (v: number | null) => (v === null ? "—" : `${v}%`);

/** Link al módulo con los filtros ya aplicados. */
const drill = (site: Site, year: number, p: Record<string, string | number | undefined>) => {
  const q = new URLSearchParams({ year: String(year) });
  for (const [k, v] of Object.entries(p)) if (v !== undefined && v !== "") q.set(k, String(v));
  return `/units/${site.toLowerCase()}?${q}`;
};

/** Fondo de la celda: más intenso cuanto mayor es el número (azul = a tiempo, rojo = fuera). */
const heat = (sv: "A TIEMPO" | "FUERA DE TIEMPO", v: number, max: number) =>
  v ? { background: `color-mix(in oklab, var(${sv === "A TIEMPO" ? "--sb-ontime" : "--sb-late"}) ${Math.round(12 + 48 * (v / Math.max(1, max)))}%, transparent)` } : undefined;

/** Réplica de la tabla dinámica del Excel: mes × estado, con filas A TIEMPO (azul) / FUERA DE TIEMPO (rojo). */
function StatusPivot({ site, cells, months, year }: { site: Site; cells: Cell[]; months: number[]; year: number }) {
  const statuses = SITE_INFO[site].statuses;
  const get = (m: number | null, st: Status | null, sv: string | null) =>
    cells.filter((c) => (m === null || c.m === m) && (st === null || c.status === st) && (sv === null || c.service === sv)).reduce((s, c) => s + c.n, 0);
  const rows = months.filter((m) => get(m, null, null));
  const max = (sv: string) => Math.max(1, ...rows.flatMap((m) => statuses.map((s) => get(m, s, sv))));
  const maxOn = max("A TIEMPO"), maxLate = max("FUERA DE TIEMPO");

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-3 px-4 pt-3 text-[11px] text-sb-on-surface-variant">
        <ServiceBadge s="A TIEMPO" size="xs" /><ServiceBadge s="FUERA DE TIEMPO" size="xs" />
        <span>Color más intenso = más unidades. Pasa el mouse por una celda para ver el detalle; haz clic para ver las unidades.</span>
      </div>
      <XScroll>
        <table className="w-full min-w-[760px] border-separate border-spacing-y-[2px] text-left text-xs">
          <thead>
            <tr className="text-[10px] uppercase tracking-wider text-sb-on-surface-variant/60">
              <th className="px-3 py-2 font-semibold">Mes fact.</th>
              {statuses.map((s) => <th key={s} className="px-2 py-2 text-right font-semibold">{STATUS_LABEL[s]}</th>)}
              <th className="px-3 py-2 text-right font-semibold">Total</th>
            </tr>
          </thead>
          <tbody>
            {!rows.length && <tr><td colSpan={statuses.length + 2} className="px-3 py-8 text-center text-sb-on-surface-variant/60">Sin unidades para estos filtros.</td></tr>}
            {rows.map((m, i) => {
              const on = get(m, null, "A TIEMPO"), late = get(m, null, "FUERA DE TIEMPO");
              return (
                <Fragment key={m}>
                  <motion.tr initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.08 }} className="bg-sb-surface-container-low font-semibold">
                    <td className="rounded-l-xl px-3 py-2">
                      <div>{MONTHS[m - 1]}</div>
                      <ServiceSplitBar onTime={on} late={late} className="mt-1 w-40" />
                    </td>
                    {statuses.map((s) => {
                      const v = get(m, s, null);
                      return <td key={s} className="px-2 py-2 text-right">{v ? <Link href={drill(site, year, { month: m, status: s })} className="hover:underline"><AnimatedNumber value={v} /></Link> : ""}</td>;
                    })}
                    <td className="rounded-r-xl px-3 py-2 text-right"><Link href={drill(site, year, { month: m })} className="hover:underline"><AnimatedNumber value={get(m, null, null)} /></Link></td>
                  </motion.tr>
                  {(["A TIEMPO", "FUERA DE TIEMPO"] as const).map((sv, j) => (
                    <motion.tr key={sv} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.08 + 0.05 * (j + 1) }}>
                      <td className="py-1 pl-5 pr-3"><ServiceBadge s={sv} size="xs" /></td>
                      {statuses.map((s) => {
                        const v = get(m, s, sv), stTotal = get(m, s, null);
                        return (
                          <td key={s} className="px-1 py-1 text-right">
                            {v > 0 && (
                              <Link
                                href={drill(site, year, { month: m, status: s, service: sv })}
                                title={`${MONTHS[m - 1]} · ${STATUS_LABEL[s]} · ${SERVICE_STYLE[sv].label}: ${v.toLocaleString()} (${Math.round((v / stTotal) * 100)}% de esa etapa)`}
                                style={heat(sv, v, sv === "A TIEMPO" ? maxOn : maxLate)}
                                className="block rounded-lg px-2 py-1 font-semibold transition-transform hover:scale-105"
                              >
                                <AnimatedNumber value={v} />
                              </Link>
                            )}
                          </td>
                        );
                      })}
                      <td className="px-3 py-1 text-right">
                        <span className={cn("inline-flex items-center gap-1.5 font-semibold")}>
                          <span className={cn("h-2 w-2 rounded-full", SERVICE_STYLE[sv].dot)} />
                          <AnimatedNumber value={get(m, null, sv)} />
                        </span>
                      </td>
                    </motion.tr>
                  ))}
                </Fragment>
              );
            })}
            {rows.length > 0 && (
              <tr className="font-bold">
                <td className="border-t-2 border-sb-outline-variant/60 px-3 py-2">Total</td>
                {statuses.map((s) => <td key={s} className="border-t-2 border-sb-outline-variant/60 px-2 py-2 text-right">{(rows.reduce((t, m) => t + get(m, s, null), 0) || "").toLocaleString()}</td>)}
                <td className="border-t-2 border-sb-outline-variant/60 px-3 py-2 text-right">{rows.reduce((t, m) => t + get(m, null, null), 0).toLocaleString()}</td>
              </tr>
            )}
          </tbody>
        </table>
      </XScroll>
    </div>
  );
}

export default function DashboardPage() {
  const [data, setData] = useState<Data | null>(null);
  const [year, setYear] = useState<number | null>(null);
  const [tick, setTick] = useState(0);
  const [cl, setCl] = useState<string[] | null>(null); // null = por defecto (todos menos 3114, como la TABLA)
  const [months, setMonths] = useState<number[] | null>(null);
  const [alerts, setAlerts] = useState<{ overdue: number; soon: number; days: number } | null>(null);
  useEffect(() => {
    fetch("/api/alerts").then((r) => (r.ok ? r.json() : null)).then((a) => {
      if (!a) return;
      const sum = (k: string) => (a.bySite as { alert: string; n: number }[]).filter((r) => r.alert === k).reduce((t, r) => t + Number(r.n), 0);
      setAlerts({ overdue: sum("VENCIDA"), soon: sum("POR VENCER"), days: a.alertDays });
    });
  }, []);

  useEffect(() => {
    const p = new URLSearchParams();
    if (year) p.set("year", String(year));
    if (cl) p.set("cl", cl.join(","));
    else p.set("cl", "default");
    let alive = true;
    // Sin CL elegido, el servidor usa el filtro de la TABLA del Excel: PCL sin CL 3114
    fetch(`/api/dashboard?${p}`).then((r) => r.json()).then((d: Data) => { if (alive) setData(d); });
    return () => { alive = false; };
  }, [year, cl, tick]);
  // Se guardó un Excel con «Subir Excel» del menú: recargar
  useEffect(() => {
    const again = () => setTick((n) => n + 1);
    window.addEventListener(DATA_EVENT, again);
    return () => window.removeEventListener(DATA_EVENT, again);
  }, []);

  const monthStats = useMemo(() => {
    if (!data) return [];
    return MONTHS.map((_, i) => {
      const m = i + 1;
      const s = (cells: Cell[]) => {
        const all = cells.filter((c) => c.m === m);
        const n = all.reduce((t, c) => t + c.n, 0);
        const a = all.filter((c) => c.service === "A TIEMPO").reduce((t, c) => t + c.n, 0);
        return { n, a, p: pct(a, n) };
      };
      const p = s(data.pcl), y = s(data.yur);
      const hsp = hspOf([p.a, p.n], [y.a, y.n]);
      return { m, p, y, hsp };
    }).filter((r) => r.p.n || r.y.n);
  }, [data]);

  const activeMonths = useMemo(() => monthStats.map((r) => r.m), [monthStats]);
  const shownMonths = months ?? activeMonths.slice(-2);

  if (!data) return <div className="p-6 text-sm text-sb-on-surface-variant">Cargando dashboard…</div>;

  const tot = (cells: Cell[], f?: (c: Cell) => boolean) => cells.filter((c) => !f || f(c)).reduce((t, c) => t + c.n, 0);
  const all = [...data.pcl, ...data.yur];
  const pclPct = pct(tot(data.pcl, (c) => c.service === "A TIEMPO"), tot(data.pcl));
  const yurPct = pct(tot(data.yur, (c) => c.service === "A TIEMPO"), tot(data.yur));
  const hspPct = hspOf(
    [tot(data.pcl, (c) => c.service === "A TIEMPO"), tot(data.pcl)],
    [tot(data.yur, (c) => c.service === "A TIEMPO"), tot(data.yur)],
  );

  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  // Lo que más pesa en los motivos de demora (para el resumen de una línea)
  const topReason = (site: Site) => {
    const list = data.reasons.filter((r) => r.site === site);
    const sum = list.reduce((t, r) => t + r.n, 0);
    const top = [...list].sort((a, b) => b.n - a.n)[0];
    return top ? `${site}: ${top.reason ?? "sin motivo"} (${pct(top.n, sum)}%)` : `${site}: sin demoras`;
  };
  const hspOk = hspPct !== null && hspPct >= data.target;
  const delivered = tot(all, (c) => c.status === "ENTREGADO");

  return (
    <div className="flex flex-col gap-4">
      <PageTitle title="Dashboard" sub="Cómo va el año: unidades entregadas a tiempo (o aún en camino) hasta su fecha estimada, igual que la hoja TABLA del HSP-OFICIAL. Abre cada sección para ver el detalle.">
        {/* Reporte de estados en Excel: el que Leyva le pasa a Honda (o Honda descarga con su usuario) */}
        <a href="/api/report" className="sbf-chip flex items-center gap-1.5" title="Resumen por mes y estado, unidades sin entregar (FIFO) y por cliente">
          <Download className="h-3.5 w-3.5" /> Descargar reporte
        </a>
        <Select aria-label="Año" className="w-32" variant="secondary" value={String(data.year)} onChange={(v) => { setYear(Number(v)); setMonths(null); }}>
          <Select.Trigger><Select.Value /><Select.Indicator /></Select.Trigger>
          <Select.Popover>
            <ListBox>
              {data.years.map((y) => <ListBox.Item key={y} id={String(y)} textValue={String(y)}>{y}<ListBox.ItemIndicator /></ListBox.Item>)}
            </ListBox>
          </Select.Popover>
        </Select>
      </PageTitle>

      {/* Lo esencial en 4 números */}
      <StatGrid
        className="grid-cols-2 xl:grid-cols-4"
        items={[
          { label: `Unidades ${data.year}`, value: tot(all).toLocaleString(), hint: `${delivered.toLocaleString()} entregadas · ${(tot(all) - delivered).toLocaleString()} en camino`, icon: Ship },
          { label: `A tiempo · meta ${data.target}%`, value: fmtPct(hspPct), hint: hspPct === null ? "Sin datos" : hspOk ? "Cumple la meta" : `Faltan ${data.target - hspPct} puntos`, icon: hspOk ? Target : Gauge },
          { label: "Pucallpa a tiempo", value: fmtPct(pclPct), hint: `${tot(data.pcl).toLocaleString()} unidades`, icon: Clock },
          { label: "Yurimaguas a tiempo", value: fmtPct(yurPct), hint: `${tot(data.yur).toLocaleString()} unidades`, icon: Clock },
        ]}
      />

      {alerts && (alerts.overdue > 0 || alerts.soon > 0) && (
        <Link href="/alerts" className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-sb-primary px-4 py-3 text-sm text-sb-on-primary">
          <span><b>{alerts.overdue.toLocaleString()}</b> unidades vencidas sin entregar · <b>{alerts.soon.toLocaleString()}</b> por vencer en {alerts.days} días o menos</span>
          <span className="text-xs underline underline-offset-2">Ver alertas →</span>
        </Link>
      )}

      {/* Nivel de servicio: una barra por mes frente a la meta; la tabla completa, al abrir el detalle */}
      <Card className="sb-anim-item-in p-4 sm:p-5">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-sm font-semibold">A tiempo por mes</h3>
          <span className="flex items-center gap-3 text-[11px] text-sb-on-surface-variant">
            <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-sb-ontime" />cumple</span>
            <span className="flex items-center gap-1"><i className="h-2 w-2 rounded-full bg-sb-late" />bajo la meta</span>
            <span className="flex items-center gap-1"><i className="w-3 border-t border-dashed border-sb-on-surface-variant" />meta {data.target}%</span>
          </span>
        </div>
        <div className="relative flex h-40 items-end gap-1.5 sm:gap-3">
          <div className="pointer-events-none absolute inset-x-0 border-t border-dashed border-sb-on-surface-variant/50" style={{ bottom: `calc(${data.target}% * 0.78 + 22px)` }} />
          {monthStats.map(({ m, hsp }) => (
            <div key={m} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1">
              <span className="text-[11px] font-semibold tabular-nums">{fmtPct(hsp)}</span>
              <motion.div initial={{ height: 0 }} animate={{ height: `${(hsp ?? 0) * 0.78}%` }} transition={{ duration: 0.7, delay: m * 0.03, ease: [0.22, 1, 0.36, 1] }}
                className={cn("w-full max-w-12 rounded-t-lg", hsp !== null && hsp >= data.target ? "bg-sb-ontime" : "bg-sb-late/80")} />
              <span className="text-[10px] text-sb-on-surface-variant">{MONTHS[m - 1].slice(0, 3)}</span>
            </div>
          ))}
        </div>
      </Card>

      <MonthClosing />

      <Fold id="dash-servicio" title="Nivel de servicio por ruta y mes" summary={`Pucallpa ${fmtPct(pclPct)} · Yurimaguas ${fmtPct(yurPct)} · las dos rutas ${fmtPct(hspPct)}`}>
        <div className="flex flex-wrap items-center gap-1.5 px-4 py-3 text-[11px] text-sb-on-surface-variant">
          CL de PCL:
          {data.centers.map((c) => (
            <button key={c} className={`sbf-chip ${(cl ?? data.cl).includes(c) ? "active" : ""}`} onClick={() => setCl(toggle(cl ?? data.cl, c).sort())}>{c}</button>
          ))}
        </div>
        <XScroll>
          <table className="w-full min-w-[760px] text-left text-xs">
            <thead>
              <tr className="border-y border-sb-outline-variant/40 text-[10px] uppercase tracking-wider text-sb-on-surface-variant/60">
                <th className="px-3 py-2.5 font-semibold">Mes</th>
                <th className="px-3 py-2.5 text-right font-semibold">PCL a tiempo</th>
                <th className="px-3 py-2.5 text-right font-semibold">PCL fuera</th>
                <th className="px-3 py-2.5 text-right font-semibold">YUR a tiempo</th>
                <th className="px-3 py-2.5 text-right font-semibold">YUR fuera</th>
                <th className="px-3 py-2.5 text-right font-semibold">HSP a tiempo</th>
                <th className="px-3 py-2.5 text-right font-semibold">HSP fuera</th>
                <th className="px-3 py-2.5 text-right font-semibold">Meta</th>
              </tr>
            </thead>
            <tbody>
              {monthStats.map(({ m, p, y, hsp }) => {
                const ok = hsp !== null && hsp >= data.target;
                return (
                  <tr key={m} className="border-b border-sb-outline-variant/25 last:border-0 hover:bg-sb-surface-container-low">
                    <td className="px-3 py-2 font-medium">{MONTHS[m - 1]}</td>
                    <td className="px-3 py-2 text-right">{p.n ? <Link className="hover:underline" href={drill("PCL", data.year, { month: m, service: "A TIEMPO" })}><span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-sb-ontime" />{fmtPct(p.p)}</Link> : "—"}</td>
                    <td className="px-3 py-2 text-right text-sb-on-surface-variant">{p.n ? <Link className="hover:underline" href={drill("PCL", data.year, { month: m, service: "FUERA DE TIEMPO" })}><span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-sb-late" />{fmtPct(100 - (p.p ?? 0))}</Link> : "—"}</td>
                    <td className="px-3 py-2 text-right">{y.n ? <Link className="hover:underline" href={drill("YUR", data.year, { month: m, service: "A TIEMPO" })}><span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-sb-ontime" />{fmtPct(y.p)}</Link> : "—"}</td>
                    <td className="px-3 py-2 text-right text-sb-on-surface-variant">{y.n ? <Link className="hover:underline" href={drill("YUR", data.year, { month: m, service: "FUERA DE TIEMPO" })}><span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-sb-late" />{fmtPct(100 - (y.p ?? 0))}</Link> : "—"}</td>
                    <td className="px-3 py-2 text-right">
                      <div className="ml-auto flex w-32 flex-col items-end gap-1">
                        <span className={cn("inline-flex min-w-12 justify-end rounded-full px-2 py-0.5 font-semibold", ok ? "bg-sb-ontime text-white" : "")}>{fmtPct(hsp)}{ok ? " ✓" : ""}</span>
                        {hsp !== null && <ServiceSplitBar onTime={hsp} late={100 - hsp} labels={false} className="w-full" />}
                      </div>
                    </td>
                    <td className="px-3 py-2 text-right text-sb-on-surface-variant">{hsp === null ? "—" : fmtPct(100 - hsp)}</td>
                    <td className="px-3 py-2 text-right text-sb-on-surface-variant">{data.target}%</td>
                  </tr>
                );
              })}
              <tr className="border-t-2 border-sb-outline-variant/60 font-bold">
                <td className="px-3 py-2">Total general</td>
                <td className="px-3 py-2 text-right">{fmtPct(pclPct)}</td>
                <td className="px-3 py-2 text-right">{pclPct === null ? "—" : fmtPct(100 - pclPct)}</td>
                <td className="px-3 py-2 text-right">{fmtPct(yurPct)}</td>
                <td className="px-3 py-2 text-right">{yurPct === null ? "—" : fmtPct(100 - yurPct)}</td>
                <td className="px-3 py-2 text-right">{fmtPct(hspPct)}</td>
                <td className="px-3 py-2 text-right">{hspPct === null ? "—" : fmtPct(100 - hspPct)}</td>
                <td className="px-3 py-2 text-right">{data.target}%</td>
              </tr>
            </tbody>
          </table>
        </XScroll>
        <p className="border-t border-sb-outline-variant/40 px-4 py-2 text-[11px] text-sb-on-surface-variant/70">
          HSP = promedio de PCL y YUR. Haz clic en un % para ver esas unidades.
        </p>
      </Fold>

      <Fold id="dash-estados" title="Unidades por estado" summary="Cuántas hay en cada etapa por mes de facturación, en cada ruta">
        <div className="flex flex-wrap items-center gap-1.5 px-4 py-3 text-[11px] text-sb-on-surface-variant">
          Meses:
          {activeMonths.map((m) => (
            <button key={m} className={`sbf-chip ${shownMonths.includes(m) ? "active" : ""}`} onClick={() => setMonths(toggle(shownMonths, m).sort((a, b) => a - b))}>
              {MONTHS[m - 1]}
            </button>
          ))}
          <button className="sbf-chip" onClick={() => setMonths(activeMonths)}>Todos</button>
        </div>
        <div className="grid gap-4 border-t border-sb-outline-variant/40 p-3 2xl:grid-cols-2">
          {(["PCL", "YUR"] as const).map((site) => (
            <div key={site} className="overflow-hidden rounded-2xl border border-sb-outline-variant/40">
              <div className="flex items-center justify-between border-b border-sb-outline-variant/40 px-4 py-2.5">
                <h4 className="text-xs font-semibold">{SITE_INFO[site].title}</h4>
                <Link href={`/units/${site.toLowerCase()}`} className="text-[11px] underline underline-offset-2">Ver módulo</Link>
              </div>
              <StatusPivot site={site} year={data.year} cells={site === "PCL" ? data.pcl : data.yur} months={shownMonths} />
            </div>
          ))}
        </div>
      </Fold>

      <Fold id="dash-motivos" title="Motivos de demora" summary={`${topReason("PCL")} · ${topReason("YUR")}`}>
        <div className="grid gap-6 p-4 sm:p-5 lg:grid-cols-2">
          {(["PCL", "YUR"] as const).map((site) => {
            const list = data.reasons.filter((r) => r.site === site);
            const max = Math.max(1, ...list.map((r) => r.n));
            const sum = list.reduce((t, r) => t + r.n, 0);
            return (
              <div key={site}>
                <p className="mb-3 text-xs font-semibold">{SITE_INFO[site].title} <span className="font-normal text-sb-on-surface-variant">· {sum.toLocaleString()} fuera de tiempo</span></p>
                {!list.length && <p className="text-xs text-sb-on-surface-variant/60">Sin unidades fuera de tiempo.</p>}
                <div className="flex flex-col gap-2.5">
                  {list.map((r) => (
                    <Link key={r.reason ?? "none"} href={drill(site, data.year, { service: "FUERA DE TIEMPO", reason: r.reason ?? "__none" })} className="group block">
                      <div className="mb-1 flex justify-between text-xs">
                        <span className="group-hover:underline">{r.reason ?? "Sin motivo"}</span>
                        <span className="text-sb-on-surface-variant">{r.n.toLocaleString()} · {pct(r.n, sum)}%</span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-sb-surface-container-highest">
                        <div className="h-full rounded-full bg-sb-primary" style={{ width: `${(r.n / max) * 100}%` }} />
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </Fold>

      <Fold id="dash-recorrido" title="Recorrido de una unidad" summary="Las etapas de cada moto, desde Iquitos hasta el dealer">
        <div className="px-4 py-4"><ProcessRouteTabs /></div>
      </Fold>
    </div>
  );
}
