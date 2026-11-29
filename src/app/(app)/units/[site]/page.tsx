"use client";
import { use, useCallback, useEffect, useMemo, useState } from "react";
import { notFound } from "next/navigation";
import { Button, Chip, ListBox, Select, Switch, Table, ToggleButton, ToggleButtonGroup, toast, useOverlayState } from "@heroui/react";
import { RouteFlow, type FlowData, type Pick as RoutePick } from "@/components/figures/route/RouteFlow";
import { RoutePanel, type PanelUnit } from "@/components/units/RoutePanel";
import { GuiaGroups } from "@/components/units/GuiaGroups";
import { MiniRoute } from "@/components/units/MiniRoute";
import { Sheet, SheetSection } from "@/components/modal/Sheet";
import { DatePicker, pastQuick } from "@/components/modal/DatePicker";
import { ChoiceCards } from "@/components/modal/ChoiceCards";
import { humanDate } from "@/lib/dates";
import type { Key, Selection, SortDescriptor } from "@heroui/react";
import { Bike, CalendarDays, Check as CheckIcon, Copy, FileStack, Layers, Map as MapIcon, MessageSquareWarning, Table2, ChevronLeft, ChevronRight, History, Lock, MoreHorizontal, Search, SlidersHorizontal, X } from "lucide-react";
import { Card, PageTitle } from "@/components/ui";
import { cn } from "@/lib/cn";
import { Check } from "@/components/Check";
import { DATA_EVENT } from "@/components/UploadCenter";
import { ProcessRoute } from "@/components/ProcessRoute";
import { ServiceBadge } from "@/components/Service";
import {
  DELAY_REASONS, MONTHS, SITE_INFO, STATUS_LABEL, STATUS_STEP, daysText, fmtDate, isSite,
  type DateField, type Service, type Site, type Status,
} from "@/lib/hsp";
import { allowedNext, areaOf, isSuper, previousDate, stageLabel, today, type Role, type Stage } from "@/lib/workflow";
import { YurTramos } from "@/components/units/YurTramos";
import { SoftSelect } from "@/components/SoftSelect";

type Unit = {
  id: number; site: Site; chassis: string; motor: string | null; lote: string | null; material: string | null;
  category: string | null; invoice: string | null; guia: string | null; order_sap: string | null; delivery: string | null;
  center: string | null; dealer: string | null; dealer_group: string | null; department: string | null; district: string | null;
  route: string | null; nave: string | null; container: string | null; carrier: string | null; plan_almacen: string | null;
  driver: string | null; gm_com: string | null; observation: string | null; delay_reason: string | null;
  // quién puso el motivo de demora (responsable del tramo)
  reason_at?: string | null; reason_by?: string | null; reason_area?: string | null; reason_role?: string | null;
  billing_date: string | null; zone: string | null; season: string; via_lima: number;
  days_left: number | null; alert: "VENCIDA" | "POR VENCER" | null;
  last_field?: string; last_at?: string; last_by?: string | null; lead_time: number | null; est_date: string | null;
  status: Status; service: Service | null; real_days: number | null;
} & Partial<Record<DateField, string | null>>;

type Meta = { dealers: string[]; zones: string[]; years: number[]; reasons: string[]; naves?: string[] };

const PAGE = 25;
const field = "rounded-xl border border-sb-outline-variant bg-sb-surface-container-low px-2 py-1 text-xs text-sb-on-surface outline-none transition-colors focus:border-sb-primary";

/**
 * Celda de fecha según quién la ve:
 * edit   = super admin: edita y guarda al salir del campo.
 * next   = le toca al encargado: elige la fecha y confirma con ✓ (luego queda bloqueada).
 * locked = ya registrada: solo lectura con candado.
 * wait   = todavía no le toca a esta etapa (o no es del usuario).
 */
type CellMode = "edit" | "next" | "locked" | "wait";
function DateCell({ value, onSave, label, mode, min, rich = false }: {
  value?: string | null; onSave: (v: string) => void; label: string; mode: CellMode; min?: string | null;
  /** En el detalle de la unidad: calendario 2D en vez del selector del navegador */
  rich?: boolean;
}) {
  const [draft, setDraft] = useState("");
  if (rich && mode === "next") {
    return (
      <div className="flex items-start gap-1.5">
        <DatePicker className="flex-1" label={label} value={draft} onChange={setDraft} min={min} quick={pastQuick(min, today())} placeholder="Elegir fecha" />
        <Button isIconOnly aria-label={`Guardar ${label} (queda bloqueada)`} isDisabled={!draft} onPress={() => onSave(draft)}><CheckIcon className="h-4 w-4" /></Button>
      </div>
    );
  }
  if (rich && mode === "edit") {
    return <DatePicker label={label} value={value ?? ""} onChange={(v) => v !== (value ?? "") && onSave(v)} clearable placeholder="Sin fecha" />;
  }
  if (mode === "locked") {
    return (
      <span className="inline-flex items-center gap-1 whitespace-nowrap text-xs" title="Registrada · bloqueada">
        <Lock className="h-3 w-3 opacity-40" /> {fmtDate(value)}
      </span>
    );
  }
  if (mode === "wait") return <span className="text-xs text-muted" title="Aún no le toca a esta etapa">{value ? fmtDate(value) : "—"}</span>;
  if (mode === "next") {
    return (
      <div className="flex items-center gap-1">
        <input
          type="date"
          aria-label={label}
          value={draft}
          min={min ?? undefined}
         
          onChange={(e) => setDraft(e.target.value)}
          className={`w-[8.5rem] ${field} border-sb-on-surface/60`}
        />
        <button
          type="button"
          aria-label={`Guardar ${label}`}
          title="Guardar (queda bloqueada)"
          disabled={!draft}
          onClick={() => onSave(draft)}
          className="grid h-6 w-6 place-items-center rounded-full bg-sb-primary text-sb-on-primary transition-opacity disabled:opacity-25"
        >
          <CheckIcon className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }
  return (
    <input
      type="date"
      aria-label={label}
      defaultValue={value ?? ""}
      key={value ?? ""}
      onBlur={(e) => e.target.value !== (value ?? "") && onSave(e.target.value)}
      className={`w-[8.5rem] ${field}`}
    />
  );
}

/**
 * Transporte (de «Embarque y zarpe»): nave y contenedor, y si la nave todavía está cargando o ya zarpó.
 */
function Transport({ u }: { u: Pick<Unit, "nave" | "container" | "d_carga" | "d_zarpe"> }) {
  if (!u.nave && !u.container) return <span className="text-xs text-muted">—</span>;
  return (
    <div className="max-w-[12rem]">
      <span className="block truncate text-xs font-semibold" title={u.nave ?? ""}>{u.nave ?? "—"}</span>
      {u.container && <span className="block truncate font-mono text-[10px] text-muted" title={u.container}>{u.container}</span>}
      {u.d_zarpe
        ? <span className="mt-0.5 inline-block whitespace-nowrap rounded-full bg-sb-primary-soft px-1.5 py-px text-[9px] font-semibold">Zarpó {fmtDate(u.d_zarpe)}</span>
        : u.d_carga
          ? <span className="mt-0.5 inline-block whitespace-nowrap rounded-full bg-sb-surface-container-high px-1.5 py-px text-[9px] font-semibold">Cargando · embarque {fmtDate(u.d_carga)}</span>
          : null}
    </div>
  );
}

/**
 * Motivo de demora como texto: lo registra el responsable de cada tramo (Iquitos, Pucallpa, almacén, Lima…)
 * al poner su fecha. Debajo, quién lo puso, de qué área y cuándo. Si falta y la unidad va fuera de tiempo, se avisa.
 */
function ReasonInfo({ u }: { u: Pick<Unit, "delay_reason" | "service" | "reason_at" | "reason_by" | "reason_area" | "reason_role"> }) {
  if (!u.delay_reason) {
    return u.service === "FUERA DE TIEMPO"
      ? <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-sb-late-soft px-2 py-0.5 text-[10px] font-semibold text-sb-late" title="Lo registra el responsable de la etapa al poner su fecha">Falta motivo</span>
      : <span className="text-xs text-muted">—</span>;
  }
  const who = u.reason_by
    ? [u.reason_by, u.reason_area ? areaOf(u.reason_area)?.label ?? u.reason_area : u.reason_role === "admin" ? "Empresa" : null].filter(Boolean).join(" · ")
    : "Del Excel";
  return (
    <div className="max-w-[13rem]">
      <span className="block truncate text-xs font-semibold" title={u.delay_reason}>{u.delay_reason}</span>
      <span className="block truncate text-[10px] text-muted" title={who}>{who}{u.reason_at ? ` · ${fmtDate(u.reason_at.slice(0, 10))}` : ""}</span>
    </div>
  );
}

function ReasonCell({ value, onSave, reasons, readOnly }: { value: string | null; onSave: (v: string) => void; reasons: string[]; readOnly?: boolean }) {
  if (readOnly) return <span className="text-xs">{value ?? "—"}</span>;
  return (
    <SoftSelect aria-label="Motivo de demora" value={value ?? ""} onChange={(e) => onSave(e.target.value)} className={`w-[11rem] ${field}`}>
      <option value="">— Sin motivo —</option>
      {reasons.map((r) => <option key={r} value={r}>{r}</option>)}
    </SoftSelect>
  );
}

function ServiceChip({ s }: { s: Service | null }) {
  return <ServiceBadge s={s} />;
}

/** Select simple de HeroUI para filtros. */
function Filter({ label, value, onChange, options, className }: {
  label: string; value: string; onChange: (v: string) => void; options: { id: string; label: string }[]; className?: string;
}) {
  return (
    <Select aria-label={label} className={className} placeholder={label} variant="secondary" value={value || null} onChange={(v) => onChange((v as string | null) ?? "")}>
      <Select.Trigger><Select.Value /><Select.Indicator /></Select.Trigger>
      <Select.Popover>
        <ListBox>
          {[{ id: "", label }, ...options].map((o) => (
            <ListBox.Item key={o.id || "__all"} id={o.id} textValue={o.label}>{o.label}<ListBox.ItemIndicator /></ListBox.Item>
          ))}
        </ListBox>
      </Select.Popover>
    </Select>
  );
}

const FILTER_KEYS = ["q", "status", "service", "dealer", "zone", "reason", "year", "month", "mine", "pending", "alert", "nave"] as const;

/**
 * La tabla selecciona solo con la casilla: un clic en el resto de la fila no la marca,
 * y así se puede seleccionar texto (guía, factura, chasis) para copiarlo.
 */
function stopRowPress(e: React.PointerEvent | React.MouseEvent) {
  const t = e.target as HTMLElement;
  if (!t.closest('[role="row"]') || t.closest('[role="columnheader"]')) return;
  if (t.closest('button, a, input, select, textarea, label, [role="checkbox"], [slot="selection"]')) return;
  e.stopPropagation();
}

/** Texto que se copia con un clic (guía, factura) */
function CopyText({ value, className }: { value: string | null; className?: string }) {
  if (!value) return <div className={className}>—</div>;
  const copy = () => navigator.clipboard.writeText(value).then(() => toast.success(`Copiado: ${value}`, { timeout: 1800 }), () => toast.danger("No se pudo copiar"));
  return (
    <div className={`group/copy flex items-center gap-1 ${className ?? ""}`}>
      <span className="select-text">{value}</span>
      <button type="button" aria-label={`Copiar ${value}`} title="Copiar"
        onPointerDown={(e) => e.stopPropagation()} onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => { e.stopPropagation(); copy(); }}
        className="rounded p-0.5 text-sb-on-surface-variant opacity-0 transition-opacity hover:bg-sb-surface-container hover:text-sb-on-surface focus:opacity-100 group-hover/copy:opacity-100">
        <Copy className="h-3 w-3" />
      </button>
    </div>
  );
}

export default function SitePage({ params, searchParams }: {
  params: Promise<{ site: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const raw = use(params).site.toUpperCase();
  const sp = use(searchParams); // filtros que llegan desde el dashboard (?year=2026&month=9&service=...)
  if (!isSite(raw)) notFound();
  const site: Site = raw;
  const info = SITE_INFO[site];

  const [rows, setRows] = useState<Unit[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [moreFilters, setMoreFilters] = useState(false);
  const [meta, setMeta] = useState<Meta>({ dealers: [], zones: [], years: [], reasons: [] });
  const [f, setF] = useState(() =>
    Object.fromEntries(FILTER_KEYS.map((k) => [k, typeof sp[k] === "string" ? (sp[k] as string) : ""])) as Record<(typeof FILTER_KEYS)[number], string>,
  );
  const [qInput, setQInput] = useState(f.q);
  const extraActive = !!(f.year || f.month || f.reason || f.service || f.alert || f.pending);
  const [page, setPage] = useState(1);
  // Por defecto, «Últimos cambios»: arriba lo que se acaba de registrar
  const RECENT: SortDescriptor = { column: "recent", direction: "descending" };
  const [sort, setSort] = useState<SortDescriptor>(RECENT);
  const recent = sort.column === "recent";
  const [selected, setSelected] = useState<Selection>(new Set());
  const [reload, setReload] = useState(0);
  const [showFilters, setShowFilters] = useState(false); // en celular los filtros se abren con un botón
  const [updatedAt, setUpdatedAt] = useState("");
  const [flash, setFlash] = useState<Set<number>>(new Set());

  const bulk = useOverlayState();
  const [bulkField, setBulkField] = useState<Key | null>(info.dates[0].key);
  const [bulkValue, setBulkValue] = useState("");
  const [editId, setEditId] = useState<number | null>(null);
  // Unidades abiertas desde la ruta o la vista por guía (pueden no estar en la página actual de la tabla)
  const [extra, setExtra] = useState<Unit[]>([]);
  const editing = rows.find((u) => u.id === editId) ?? extra.find((u) => u.id === editId) ?? null;
  const openUnit = (u: PanelUnit) => { setExtra((x) => [u as unknown as Unit, ...x.filter((y) => y.id !== u.id)].slice(0, 50)); setEditId(u.id); };

  // Vista: Ruta (animada), Por guía o Tabla; la tabla puede ser Compacta (columna Recorrido) o Completa (todas las fechas). Se recuerda.
  type View = "route" | "guias" | "table";
  const [view, setViewState] = useState<View>("route");
  const [dense, setDenseState] = useState(true);
  useEffect(() => {
    try {
      const v = localStorage.getItem("sb-units-view"); if (v === "route" || v === "guias" || v === "table") setViewState(v); // eslint-disable-line react-hooks/set-state-in-effect
      if (localStorage.getItem("sb-units-dense") === "0") setDenseState(false);
    } catch { /* sin almacenamiento */ }
  }, []);
  const setView = (v: View) => { setViewState(v); try { localStorage.setItem("sb-units-view", v); } catch {} };
  const setDense = (v: boolean) => { setDenseState(v); try { localStorage.setItem("sb-units-dense", v ? "1" : "0"); } catch {} };
  const [flow, setFlow] = useState<FlowData | null>(null);
  const [pick, setPick] = useState<RoutePick | null>(null);

  // Usuario actual: la empresa (Leyva) y sus supervisores corrigen todo; el encargado solo la siguiente etapa que le toca.
  // The Iceberg Labs (dev) y Honda solo miran: la operación es de Leyva.
  const [me, setMe] = useState<{ role: Role; stages: Stage[] } | null>(null);
  const sup = me?.role === "admin";
  const dev = me?.role === "dev";
  const viewer = me?.role === "viewer" || dev; // solo lectura: ve todo, no cambia nada
  const seesAllUnits = sup || viewer;
  const myFields = useMemo(() => new Set(me?.stages.filter((st) => st.site === site).map((st) => st.field) ?? []), [me, site]);
  const modeOf = (u: Unit, k: DateField): CellMode => {
    if (!me) return u[k] ? "locked" : "wait";
    if (sup) return "edit";
    if (u[k]) return "locked";
    return myFields.has(k) && allowedNext(site, u).includes(k) ? "next" : "wait";
  };


  const reasons = useMemo(() => [...new Set([...DELAY_REASONS, ...meta.reasons])], [meta.reasons]);

  // Búsqueda con pequeña espera para no consultar en cada tecla
  useEffect(() => {
    const t = setTimeout(() => { setF((p) => ({ ...p, q: qInput })); setPage(1); }, 150);
    return () => clearTimeout(t);
  }, [qInput]);

  const query = useMemo(() => {
    const p = new URLSearchParams({ site, page: String(page), size: String(PAGE), sort: String(sort.column), dir: sort.direction === "ascending" ? "asc" : "desc" });
    for (const [k, v] of Object.entries(f)) if (v) p.set(k, v);
    return p.toString();
  }, [site, page, sort, f]);
  /** Filtros actuales, sin página ni orden (para la ruta y la vista por guía) */
  const filters = useMemo(() => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(f)) if (v) p.set(k, v);
    return p.toString();
  }, [f]);
  useEffect(() => {
    if (view !== "route") return;
    let alive = true;
    fetch(`/api/units/flow?site=${site}${filters ? `&${filters}` : ""}`).then((r) => r.json()).then((j) => alive && !j.error && setFlow(j)).catch(() => {});
    return () => { alive = false; };
  }, [view, site, filters, reload]);

  useEffect(() => {
    let alive = true;
    fetch(`/api/units?${query}`).then(async (r) => {
      const j = await r.json().catch(() => null);
      if (!alive) return;
      if (r.ok && j) {
        // Resalta las filas que cambiaron desde la última actualización (otro usuario registró algo)
        setRows((prev) => {
          const sig = (u: Unit) => `${u.status}|${u.last_at ?? ""}|${u.delay_reason ?? ""}`;
          const old = new Map(prev.map((u) => [u.id, sig(u)]));
          const changed = (j.rows as Unit[]).filter((u) => old.has(u.id) && old.get(u.id) !== sig(u)).map((u) => u.id);
          if (changed.length) { setFlash(new Set(changed)); setTimeout(() => setFlash(new Set()), 3000); }
          return j.rows;
        });
        setTotal(j.total);
        setUpdatedAt(new Date().toLocaleTimeString("es-PE"));
      } else toast.danger(j?.error ?? "No se pudieron cargar las unidades");
      setLoading(false);
    });
    return () => { alive = false; };
  }, [query, reload]);

  const loadMeta = useCallback(() => {
    fetch(`/api/units?site=${site}&meta=1`).then((r) => r.ok && r.json()).then((j) => j && setMeta(j));
  }, [site]);
  useEffect(() => { loadMeta(); }, [loadMeta]);
  // Se guardó un Excel con el botón «Subir Excel»: recargar
  useEffect(() => {
    const again = () => { setReload((n) => n + 1); loadMeta(); };
    window.addEventListener(DATA_EVENT, again);
    return () => window.removeEventListener(DATA_EVENT, again);
  }, [loadMeta]);

  useEffect(() => {
    fetch("/api/me").then((r) => r.ok && r.json()).then((m) => {
      if (!m) return;
      setMe(m);
      // El encargado entra directo a su bandeja (si no llegó con filtros desde otra pantalla)
      const hasStage = (m.stages as Stage[]).some((st) => st.site === site);
      if (!isSuper(m.role) && hasStage && !FILTER_KEYS.some((k) => sp[k])) setF((p) => ({ ...p, mine: "1" }));
    });
  }, [site, sp]);

  // Tiempo real: refresca la tabla cada 10 s (salvo mientras escribes o hay una ventana abierta)
  useEffect(() => {
    const t = setInterval(() => {
      const a = document.activeElement?.tagName;
      if (a === "INPUT" || a === "SELECT" || a === "TEXTAREA" || document.querySelector("[role=dialog]")) return;
      setReload((n) => n + 1);
    }, 10_000);
    return () => clearInterval(t);
  }, []);

  const setFilter = (k: keyof typeof f, v: string) => { setF((p) => ({ ...p, [k]: v })); setPage(1); setSelected(new Set()); };
  const pages = Math.max(1, Math.ceil(total / PAGE));
  const selIds = selected === "all" ? rows.map((u) => u.id) : [...selected].map(Number);

  async function patch(ids: number[], changes: Record<string, string | null>) {
    const r = await fetch("/api/units", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ids, changes }),
    });
    const j = await r.json().catch(() => null);
    if (!r.ok) { toast.danger(j?.error ?? "No se pudo guardar"); return false; }
    const fresh = new Map((j.rows as Unit[]).map((u) => [u.id, u]));
    setRows((prev) => prev.map((u) => fresh.get(u.id) ?? u));
    const dates = Object.keys(changes).some((k) => k.startsWith("d_"));
    if (j.skipped) toast.warning(`${j.count} guardadas · ${j.skipped} omitidas`, { description: j.skipReason });
    else if (dates && !sup) toast.success(ids.length > 1 ? `${j.count} fechas registradas` : "Fecha registrada", { description: "Queda bloqueada; ahora sigue la siguiente etapa." });
    return true;
  }

  const statusChips = [{ key: "", label: "Todos" }, ...info.statuses.map((s) => ({ key: s, label: STATUS_LABEL[s] }))];
  const bulkIsReason = bulkField === "delay_reason";

  return (
    <div className="flex flex-col gap-4">
      <PageTitle title={info.title} sub={`${total.toLocaleString()} unidades${Object.values(f).some(Boolean) ? " con los filtros actuales" : ""}${updatedAt ? ` · en vivo, actualizado ${updatedAt}` : ""}`}>
        {!viewer && <Button size="sm" variant="secondary" className="rounded-full" isDisabled={!selIds.length} onPress={() => {
          setBulkField(sup ? info.dates[0].key : info.dates.find((d) => myFields.has(d.key))?.key ?? "delay_reason");
          setBulkValue("");
          bulk.open();
        }}>
          Cambio masivo ({selIds.length})
        </Button>}
      </PageTitle>

      {/* Cómo ver las unidades: la ruta animada, agrupadas por guía o la tabla (compacta o completa) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ToggleButtonGroup aria-label="Vista" size="sm" disallowEmptySelection selectedKeys={new Set<Key>([view])} onSelectionChange={(k) => { const v = [...k][0]; if (v) setView(v as View); }}>
          <ToggleButton id="route"><MapIcon className="h-4 w-4" /> Ruta</ToggleButton>
          <ToggleButton id="guias"><ToggleButtonGroup.Separator /><FileStack className="h-4 w-4" /> Por guía</ToggleButton>
          <ToggleButton id="table"><ToggleButtonGroup.Separator /><Table2 className="h-4 w-4" /> Tabla</ToggleButton>
        </ToggleButtonGroup>
        {view === "table" && (
          <Switch size="sm" isSelected={dense} onChange={setDense}>
            <Switch.Content className="cursor-pointer gap-2 text-xs">
              <Switch.Control><Switch.Thumb /></Switch.Control>
              {dense ? "Compacta: una columna «Recorrido»" : "Completa: todas las fechas"}
            </Switch.Content>
          </Switch>
        )}
      </div>


      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <label className="sbf-search w-full lg:w-80">
          <Search className="h-4 w-4 opacity-40" />
          <input placeholder="Buscar chasis, motor, lote, factura, guía, pedido…" value={qInput} onChange={(e) => setQInput(e.target.value)} />
          {qInput && <button onClick={() => setQInput("")} className="opacity-40 hover:opacity-100"><X className="h-4 w-4" /></button>}
        </label>
        <button
          type="button"
          className={`sbf-chip flex w-fit items-center gap-1.5 ${recent ? "active" : ""}`}
          title={recent ? "Las unidades con la fecha registrada más reciente van primero" : "Volver a ver primero lo último que se registró"}
          onClick={() => { setSort(recent ? { column: "billing_date", direction: "descending" } : RECENT); setPage(1); }}
        >
          <History className="h-3.5 w-3.5" /> Últimos cambios primero
        </button>
      </div>
      <div className="flex items-center gap-2 lg:hidden">
        <button className={`sbf-chip flex items-center gap-1.5 ${showFilters ? "active" : ""}`} onClick={() => setShowFilters((v) => !v)}>
          <SlidersHorizontal className="h-3.5 w-3.5" />
          Filtros{Object.entries(f).filter(([k, v]) => v && k !== "q" && k !== "status").length ? ` (${Object.entries(f).filter(([k, v]) => v && k !== "q" && k !== "status").length})` : ""}
        </button>
      </div>
      <div className={`${showFilters ? "flex" : "hidden"} flex-col gap-3 lg:flex lg:flex-row lg:flex-wrap lg:items-center`}>
        <Filter label="Todos los dealers" className="lg:w-64" value={f.dealer} onChange={(v) => setFilter("dealer", v)} options={meta.dealers.map((d) => ({ id: d, label: d }))} />
        <Filter label={`${info.zoneLabel}: todos`} className="lg:w-52" value={f.zone} onChange={(v) => setFilter("zone", v)} options={meta.zones.map((d) => ({ id: d, label: d }))} />
        <Filter label="Nave: todas" className="lg:w-44" value={f.nave} onChange={(v) => setFilter("nave", v)} options={(meta.naves ?? []).map((n) => ({ id: n, label: n }))} />
        {/* En PC solo los 3 filtros más usados; el resto en «Más filtros» (siempre visible si alguno está activo) */}
        <div className={cn("contents", !(moreFilters || extraActive) && "lg:hidden")}>
        <Filter label="Año: todos" className="lg:w-36" value={f.year} onChange={(v) => setFilter("year", v)} options={meta.years.map((y) => ({ id: String(y), label: String(y) }))} />
        <Filter label="Mes: todos" className="lg:w-40" value={f.month} onChange={(v) => setFilter("month", v)} options={MONTHS.map((m, i) => ({ id: String(i + 1), label: m }))} />
        <Filter label="Motivo: todos" className="lg:w-56" value={f.reason} onChange={(v) => setFilter("reason", v)} options={[{ id: "__none", label: "Sin motivo" }, ...reasons.map((r) => ({ id: r, label: r }))]} />
        <Filter label="Nivel de servicio: todos" className="lg:w-56" value={f.service} onChange={(v) => setFilter("service", v)} options={[{ id: "A TIEMPO", label: "A tiempo" }, { id: "FUERA DE TIEMPO", label: "Fuera de tiempo" }, { id: "__none", label: "Sin plazo" }]} />
        <Filter label="Alerta: todas" className="lg:w-56" value={f.alert} onChange={(v) => setFilter("alert", v)} options={[
          { id: "VENCIDA", label: "Vencidas (sin entregar)" }, { id: "POR VENCER", label: "Por vencer" }, { id: "SIN_MOTIVO", label: "Fuera de tiempo sin motivo" },
        ]} />
        {seesAllUnits && (
          <Filter label="Esperando etapa: todas" className="lg:w-60" value={f.pending} onChange={(v) => setFilter("pending", v)} options={info.dates.map((d) => ({ id: d.key, label: `Esperando ${stageLabel(site, d.key)}` }))} />
        )}
        </div>
        {!extraActive && (
          <button type="button" className={cn("sbf-chip hidden items-center gap-1.5 lg:flex", moreFilters && "active")} onClick={() => setMoreFilters((v) => !v)}>
            <SlidersHorizontal className="h-3.5 w-3.5" />{moreFilters ? "Menos filtros" : "Más filtros"}
          </button>
        )}
        {Object.entries(f).some(([k, v]) => v && k !== "q" && k !== "status" && k !== "mine") && (
          <button className="sbf-chip" onClick={() => { setF((p) => ({ ...p, dealer: "", zone: "", year: "", month: "", reason: "", service: "", pending: "", alert: "", nave: "" })); setPage(1); }}>Quitar filtros ✕</button>
        )}
      </div>
      {!sup && me && (
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-sb-on-surface-variant">
          {dev ? (
            <span>The Iceberg Labs: solo visualización. Las fechas las registran los encargados y las corrige la empresa (Leyva).</span>
          ) : viewer ? (
            <span>Cuenta de solo lectura: ves todas las unidades en vivo, pero no puedes cambiar fechas ni datos.</span>
          ) : myFields.size ? (
            <>
              <button className={`sbf-chip ${f.mine ? "active" : ""}`} onClick={() => setFilter("mine", f.mine ? "" : "1")}>Mis pendientes</button>
              <span>Tus etapas: {info.dates.filter((d) => myFields.has(d.key)).map((d) => stageLabel(site, d.key)).join(", ")}. Solo puedes registrar la siguiente etapa de cada unidad; al guardar queda bloqueada.</span>
            </>
          ) : (
            <span>No tienes etapas asignadas en {info.title}. Solo puedes consultar.</span>
          )}
        </div>
      )}
      {view === "route" && (
        <Card className="overflow-hidden p-2 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 px-2 pb-2 text-xs text-sb-on-surface-variant">
            <span>Toca una estación o una nave para ver sus motos. La pila de cajas crece con las motos que hay en cada paso; los puntos muestran hacia dónde avanzan.</span>
            {flow && <span>El río tarda ~{Math.round(flow.riverDays)} días (promedio real zarpe → arribo)</span>}
          </div>
          <RouteFlow site={site} data={flow} pick={pick} onPick={setPick} />
        </Card>
      )}
      {view === "guias" && <GuiaGroups site={site} filters={filters} reload={reload} onOpenUnit={openUnit} />}
      <RoutePanel site={site} pick={pick} flow={flow} filters={filters} onClose={() => setPick(null)} onOpenUnit={openUnit} />

      {view === "table" && (<>
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {statusChips.map((c) => (
          <button key={c.key} className={`sbf-chip ${f.status === c.key ? "active" : ""}`} onClick={() => setFilter("status", c.key)}>{c.label}</button>
        ))}
      </div>

      {/* Celular: tarjetas (toca una para ver y registrar sus fechas) */}
      <div className="flex flex-col gap-2 md:hidden">
        {!rows.length && (
          <Card className="px-4 py-10 text-center text-sm text-sb-on-surface-variant/60">
            {loading ? "Cargando…" : Object.values(f).some(Boolean) ? "Ninguna unidad coincide con los filtros." : "Sin unidades."}
          </Card>
        )}
        {rows.map((u) => {
          const on = selected === "all" || (selected as Set<Key>).has(u.id);
          return (
            <Card key={u.id} className={`flex gap-3 p-3 ${on ? "ring-1 ring-sb-on-surface" : ""}`}>
              <input type="checkbox" aria-label={`Seleccionar ${u.chassis}`} checked={on}
                onChange={() => setSelected((p) => { const n = new Set(p === "all" ? rows.map((r) => r.id) : (p as Set<Key>)); if (n.has(u.id)) n.delete(u.id); else n.add(u.id); return n; })}
                className="mt-1 h-5 w-5 shrink-0 accent-[var(--sb-primary)]" />
              <button type="button" onClick={() => setEditId(u.id)} className="min-w-0 flex-1 text-left">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate font-mono text-xs font-semibold">{u.chassis}</div>
                    <div className="truncate text-[11px] text-muted">{u.material} · {u.category}</div>
                  </div>
                  <Chip size="sm" className="shrink-0 whitespace-nowrap" variant={u.status === "ENTREGADO" ? "primary" : "soft"} color={u.status === "ENTREGADO" ? "accent" : "default"}>{STATUS_LABEL[u.status]}</Chip>
                </div>
                <div className="mt-1 truncate text-xs">{u.dealer}</div>
                <div className="text-[11px] text-muted">{u.zone ?? "Sin zona"} · Fact. {fmtDate(u.billing_date) || "—"} · Est. {fmtDate(u.est_date) || "—"}</div>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <ServiceChip s={u.service} />
                  {u.alert && (
                    <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold ${u.alert === "VENCIDA" ? "bg-sb-late text-white" : "bg-sb-late-soft text-sb-on-surface"}`}>{daysText(u.days_left)}</span>
                  )}
                  {u.delay_reason && <span className="text-[10px] text-muted">{u.delay_reason}</span>}
                </div>
              </button>
            </Card>
          );
        })}
        <div className="flex items-center justify-between px-1 text-[11px] text-sb-on-surface-variant">
          <span>{selIds.length ? `${selIds.length} seleccionadas` : `${total.toLocaleString()} resultados`}</span>
          <div className="flex items-center gap-1">
            <button className="rounded-full p-2 hover:bg-sb-surface-container disabled:opacity-30" aria-label="Página anterior" disabled={page <= 1} onClick={() => { setPage(page - 1); setSelected(new Set()); }}><ChevronLeft className="h-4 w-4" /></button>
            <span className="min-w-16 text-center font-medium text-sb-on-surface">{page.toLocaleString()} / {pages.toLocaleString()}</span>
            <button className="rounded-full p-2 hover:bg-sb-surface-container disabled:opacity-30" aria-label="Página siguiente" disabled={page >= pages} onClick={() => { setPage(page + 1); setSelected(new Set()); }}><ChevronRight className="h-4 w-4" /></button>
          </div>
        </div>
      </div>

      <Card className="sb-anim-table-in hidden overflow-hidden md:block">
        <Table>
          <div className="contents [&_[role=gridcell]]:select-text [&_[role=rowheader]]:select-text" onPointerDownCapture={stopRowPress} onMouseDownCapture={stopRowPress} onClickCapture={stopRowPress}>
          <Table.ScrollContainer>
            <Table.Content
              aria-label={`Unidades ${site}`}
              className={dense ? "min-w-[1200px]" : "min-w-[1900px]"}
              selectionMode={viewer ? "none" : "multiple"}
              selectedKeys={selected}
              onSelectionChange={setSelected}
              sortDescriptor={sort}
              onSortChange={(s) => { setSort(s); setPage(1); }}
            >
              <Table.Header>
                <Table.Column className="pe-0"><Check slot="selection" aria-label="Seleccionar todo" /></Table.Column>
                <Table.Column allowsSorting isRowHeader id="chassis" className="after:hidden">
                  {({ sortDirection }) => <Table.SortableColumnHeader sortDirection={sortDirection}>Chasis / Motor</Table.SortableColumnHeader>}
                </Table.Column>
                <Table.Column allowsSorting id="material">
                  {({ sortDirection }) => <Table.SortableColumnHeader sortDirection={sortDirection}>Modelo</Table.SortableColumnHeader>}
                </Table.Column>
                <Table.Column allowsSorting id="guia">
                  {({ sortDirection }) => <Table.SortableColumnHeader sortDirection={sortDirection}>Guía / Factura</Table.SortableColumnHeader>}
                </Table.Column>
                <Table.Column allowsSorting id="nave">
                  {({ sortDirection }) => <Table.SortableColumnHeader sortDirection={sortDirection}>Transporte · nave / contenedor</Table.SortableColumnHeader>}
                </Table.Column>
                <Table.Column allowsSorting id="dealer">
                  {({ sortDirection }) => <Table.SortableColumnHeader sortDirection={sortDirection}>Dealer / {info.zoneLabel}</Table.SortableColumnHeader>}
                </Table.Column>
                <Table.Column allowsSorting id="billing_date">
                  {({ sortDirection }) => <Table.SortableColumnHeader sortDirection={sortDirection}>F. facturación</Table.SortableColumnHeader>}
                </Table.Column>
                {dense ? <Table.Column id="route">Recorrido</Table.Column> : info.dates.map((d) => (
                  <Table.Column key={d.key} id={d.key} allowsSorting>
                    {({ sortDirection }) => <Table.SortableColumnHeader sortDirection={sortDirection}><span title={d.action}>{d.step}<span className="block text-[9px] font-normal normal-case opacity-70">{d.action}</span></span></Table.SortableColumnHeader>}
                  </Table.Column>
                )) as never}
                <Table.Column allowsSorting id="status">
                  {({ sortDirection }) => <Table.SortableColumnHeader sortDirection={sortDirection}>Estado</Table.SortableColumnHeader>}
                </Table.Column>
                <Table.Column allowsSorting id="est_date">
                  {({ sortDirection }) => <Table.SortableColumnHeader sortDirection={sortDirection}>F. estimada</Table.SortableColumnHeader>}
                </Table.Column>
                <Table.Column allowsSorting id="service">
                  {({ sortDirection }) => <Table.SortableColumnHeader sortDirection={sortDirection}>Nivel de servicio</Table.SortableColumnHeader>}
                </Table.Column>
                <Table.Column allowsSorting id="delay_reason">
                  {({ sortDirection }) => <Table.SortableColumnHeader sortDirection={sortDirection}>Motivo de demora</Table.SortableColumnHeader>}
                </Table.Column>
                <Table.Column className="text-end">Acciones</Table.Column>
              </Table.Header>
              <Table.Body renderEmptyState={() => (
                <div className="py-10 text-center text-sb-on-surface-variant/60">
                  {loading ? "Cargando…" : Object.values(f).some(Boolean) ? "Ninguna unidad coincide con los filtros." : "Sin unidades. Carga el Excel HSP-OFICIAL o el PCL-FACT para empezar."}
                </div>
              )}>
                {rows.map((u) => (
                  <Table.Row key={u.id} id={u.id} className={flash.has(u.id) ? "bg-sb-ontime-soft transition-colors duration-1000" : "transition-colors duration-1000"}>
                    <Table.Cell className="pe-0"><Check slot="selection" aria-label={`Seleccionar ${u.chassis}`} /></Table.Cell>
                    <Table.Cell>
                      <div className="font-mono text-xs font-medium">{u.chassis}</div>
                      <div className="font-mono text-[10px] text-muted">{u.motor}</div>
                    </Table.Cell>
                    <Table.Cell>
                      <div className="whitespace-nowrap text-xs">{u.material}</div>
                      <div className="text-[10px] text-muted">{u.category}{u.lote ? ` · Lote ${u.lote}` : ""}</div>
                    </Table.Cell>
                    <Table.Cell>
                      <CopyText value={u.guia} className="whitespace-nowrap font-mono text-xs" />
                      {u.invoice && <CopyText value={u.invoice} className="whitespace-nowrap font-mono text-[10px] text-muted" />}
                    </Table.Cell>
                    <Table.Cell><Transport u={u} /></Table.Cell>
                    <Table.Cell>
                      <div className="max-w-[14rem] truncate text-xs" title={u.dealer ?? ""}>{u.dealer}</div>
                      <div className="text-[10px] text-muted">{u.zone ?? "Sin zona"}{site === "PCL" && u.center ? ` · CL ${u.center}` : ""}</div>
                    </Table.Cell>
                    <Table.Cell className="text-xs">{fmtDate(u.billing_date) || "—"}</Table.Cell>
                    {dense ? (
                      <Table.Cell>
                        <div className="flex items-center gap-2">
                          <MiniRoute site={site} unit={u} />
                          {info.dates.some((d) => modeOf(u, d.key) === "next") && (
                            <Button size="sm" variant="secondary" onPress={() => setEditId(u.id)}>Registrar</Button>
                          )}
                        </div>
                      </Table.Cell>
                    ) : info.dates.map((d) => (
                      <Table.Cell key={d.key}>
                        <span className={u[d.key] ? "whitespace-nowrap text-xs" : "text-xs text-muted"}>{u[d.key] ? fmtDate(u[d.key]) : "—"}</span>
                      </Table.Cell>
                    )) as never}
                    <Table.Cell>
                      <Chip size="sm" className="whitespace-nowrap" variant={u.status === "ENTREGADO" ? "primary" : "soft"} color={u.status === "ENTREGADO" ? "accent" : "default"}>{STATUS_LABEL[u.status]}</Chip>
                      {u.last_at && (
                        <div className="mt-1 flex items-center gap-1 whitespace-nowrap text-[10px] text-muted" title={`Último registro: ${stageLabel(site, u.last_field ?? "")} · ${u.last_at}`}>
                          {u.last_at.slice(0, 10) === today() && <span className="rounded-full bg-sb-primary px-1.5 py-px text-[9px] font-semibold uppercase text-sb-on-primary">Hoy</span>}
                          {u.last_by ?? "—"} · {fmtDate(u.last_at.slice(0, 10))} {u.last_at.slice(11)}
                        </div>
                      )}
                    </Table.Cell>
                    <Table.Cell>
                      <div className="text-xs">{fmtDate(u.est_date) || "—"}</div>
                      <div className="text-[10px] text-muted">
                        {u.lead_time != null ? `${u.lead_time} días${site === "YUR" ? ` · ${u.season.toLowerCase()}` : ""}` : "Sin plazo configurado"}
                      </div>
                      {u.alert && (
                        <span className={`mt-1 inline-block whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-semibold ${u.alert === "VENCIDA" ? "bg-sb-late text-white" : "bg-sb-late-soft text-sb-on-surface"}`}>
                          {daysText(u.days_left)}
                        </span>
                      )}
                    </Table.Cell>
                    <Table.Cell>
                      <ServiceChip s={u.service} />
                      {u.real_days != null && <div className="mt-1 text-[10px] text-muted">Real: {u.real_days} días</div>}
                    </Table.Cell>
                    <Table.Cell><ReasonInfo u={u} /></Table.Cell>
                    <Table.Cell>
                      <div className="flex justify-end">
                        <Button isIconOnly size="sm" variant="tertiary" aria-label={`Más opciones de ${u.chassis}`} onPress={() => setEditId(u.id)}>
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </div>
                    </Table.Cell>
                  </Table.Row>
                ))}
              </Table.Body>
            </Table.Content>
          </Table.ScrollContainer>
          </div>
        </Table>
        <div className="flex items-center justify-between border-t border-sb-outline-variant/40 px-4 py-2.5 text-[11px] text-sb-on-surface-variant">
          <span>{selIds.length ? `${selIds.length} seleccionadas` : `${total.toLocaleString()} resultados`}</span>
          <div className="flex items-center gap-1">
            <button className="rounded-full p-1.5 hover:bg-sb-surface-container disabled:opacity-30" aria-label="Página anterior" disabled={page <= 1} onClick={() => { setPage(page - 1); setSelected(new Set()); }}><ChevronLeft className="h-4 w-4" /></button>
            <span className="min-w-20 text-center font-medium text-sb-on-surface">{page.toLocaleString()} / {pages.toLocaleString()}</span>
            <button className="rounded-full p-1.5 hover:bg-sb-surface-container disabled:opacity-30" aria-label="Página siguiente" disabled={page >= pages} onClick={() => { setPage(page + 1); setSelected(new Set()); }}><ChevronRight className="h-4 w-4" /></button>
          </div>
        </div>
      </Card>
      </>)}

      {/* Cambio masivo: una fecha o el motivo de demora para las unidades seleccionadas */}
      <Sheet open={bulk.isOpen} onClose={bulk.close} size="lg" icon={Layers} title="Cambio masivo"
        sub={`${selIds.length.toLocaleString()} ${selIds.length === 1 ? "unidad seleccionada" : "unidades seleccionadas"} de ${info.title}`}
        summary={bulkField ? <>Se aplicará <b className="text-sb-on-surface">{bulkIsReason ? "Motivo de demora" : stageLabel(site, String(bulkField))}</b> = <b className="text-sb-on-surface">{bulkValue ? (bulkIsReason ? bulkValue : humanDate(bulkValue)) : bulkIsReason ? "sin motivo" : "borrar fecha"}</b> a {selIds.length.toLocaleString()} {selIds.length === 1 ? "unidad" : "unidades"}</> : null}
        footer={<>
          <Button variant="secondary" className="rounded-full" onPress={bulk.close}>Cancelar</Button>
          <Button variant="primary" className="rounded-full" isDisabled={!sup && !bulkIsReason && !bulkValue} onPress={async () => {
            if (await patch(selIds, { [String(bulkField)]: bulkValue || null })) { setSelected(new Set()); bulk.close(); }
          }}>Aplicar a {selIds.length.toLocaleString()}</Button>
        </>}>
        <SheetSection title="¿Qué vas a cambiar?">
          <ChoiceCards id="bulk-field" columns={3} value={String(bulkField ?? "")} onChange={(v) => { setBulkField(v as Key); setBulkValue(""); }}
            options={[...info.dates.filter((d) => sup || myFields.has(d.key)).map((d) => ({ key: d.key as string, label: stageLabel(site, d.key), icon: CalendarDays })), { key: "delay_reason", label: "Motivo de demora", icon: MessageSquareWarning }]} />
        </SheetSection>
        {bulkIsReason ? (
          <SheetSection title="Motivo" hint="Elige «Sin motivo» para quitarlo.">
            <ToggleButtonGroup aria-label="Motivo" size="sm" isDetached className="flex-wrap" disallowEmptySelection selectedKeys={new Set<Key>([bulkValue || "__none"])}
              onSelectionChange={(k) => { const v = String([...k][0] ?? ""); setBulkValue(v === "__none" ? "" : v); }}>
              {["__none", ...reasons].map((r) => <ToggleButton key={r} id={r}>{r === "__none" ? "Sin motivo" : r}</ToggleButton>)}
            </ToggleButtonGroup>
          </SheetSection>
        ) : (
          <SheetSection title="Fecha" hint={sup ? "Vacía = borrar esa fecha en las unidades elegidas." : "Se aplica solo a las unidades que esperan esta etapa."}>
            <DatePicker id="bulk-date" value={bulkValue} onChange={setBulkValue} quick={pastQuick(null, today())} clearable={sup} />
          </SheetSection>
        )}
      </Sheet>

      {/* Detalle / edición de una unidad */}
      <Sheet open={!!editing} onClose={() => setEditId(null)} size="xl" icon={Bike} title={editing ? `Unidad ${editing.chassis}` : ""}
        sub={editing ? `${editing.material ?? "—"} · ${editing.dealer ?? "sin dealer"}${editing.district ? ` · ${editing.district}` : ""}` : ""}
        summary={editing ? <>{STATUS_LABEL[editing.status]} · estimada {fmtDate(editing.est_date) || "—"}{editing.lead_time != null ? ` (${editing.lead_time} días)` : ""}</> : null}
        footer={<Button variant="primary" className="rounded-full" onPress={() => setEditId(null)}>Listo</Button>}>
              {editing && (
                <>
                    <div className="flex flex-wrap items-center gap-2">
                      <Chip size="sm" variant="soft">{STATUS_LABEL[editing.status]}</Chip>
                      <ServiceChip s={editing.service} />
                      <span className="text-xs text-muted">
                        Estimada {fmtDate(editing.est_date) || "—"}{editing.lead_time != null ? ` (${editing.lead_time} días)` : ""}
                      </span>
                    </div>
                    <ProcessRoute site={site} current={STATUS_STEP[editing.status]} dates={editing} viaLima={site === "PCL" ? !!Number(editing.via_lima) || !!editing.d_alm_lima || !!editing.d_sal_lima : undefined} />
                    {site === "YUR" && <YurTramos unit={editing} onUseReason={sup ? (r) => patch([editing.id], { delay_reason: r }) : undefined} />}
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs sm:grid-cols-3">
                      {[
                        ["Motor", editing.motor], ["Modelo", editing.material], ["Tipo", editing.category], ["Lote", editing.lote],
                        ["Dealer", editing.dealer], ...(site === "YUR" ? [["Grupo dealer", editing.dealer_group]] : []),
                        ["Departamento", editing.department], ["Distrito", editing.district], ...(site === "YUR" ? [["Ruta", editing.route]] : []),
                        ["Pedido SAP", editing.order_sap], ["Factura", editing.invoice], ["Guía", editing.guia], ["Entrega", editing.delivery],
                        ["CL", editing.center], ["F. facturación", fmtDate(editing.billing_date)], ...(site === "YUR" ? [["GM/COM", editing.gm_com]] : []),
                      ].map(([k, v]) => (
                        <div key={k as string}><dt className="text-[10px] uppercase tracking-wider text-muted">{k}</dt><dd className="truncate">{v || "—"}</dd></div>
                      ))}
                    </dl>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {info.dates.map((d) => (
                        <div key={d.key} className="flex flex-col gap-1.5 text-xs">
                          <span className="font-medium">{stageLabel(site, d.key)}</span>
                          <DateCell rich key={`${editing.id}-${d.key}`} label={stageLabel(site, d.key)} value={editing[d.key]} mode={modeOf(editing, d.key)} min={previousDate(site, editing, d.key)} onSave={(v) => patch([editing.id], { [d.key]: v || null })} />
                        </div>
                      ))}
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="flex flex-col gap-1 text-xs">
                        Motivo de demora
                        {/* Solo la empresa corrige el motivo; lo registra el responsable de cada tramo */}
                        {sup
                          ? <ReasonCell value={editing.delay_reason} reasons={reasons} onSave={(v) => patch([editing.id], { delay_reason: v || null })} />
                          : <ReasonInfo u={editing} />}
                      </label>
                      {(site === "PCL"
                        ? [["nave", "Nave"], ["container", "Contenedor"], ["carrier", "Tramo final (transportista)"], ["plan_almacen", "Plan almacén"]]
                        : [["nave", "Chata"], ["driver", "Chofer"]]
                      ).map(([k, label]) => (
                        <label key={k} className="flex flex-col gap-1 text-xs">
                          {label}
                          <input
                            key={`${editing.id}-${editing[k as keyof Unit] ?? ""}`}
                            defaultValue={(editing[k as keyof Unit] as string | null) ?? ""}
                            readOnly={!sup}
                            onBlur={(e) => e.target.value !== ((editing[k as keyof Unit] as string | null) ?? "") && patch([editing.id], { [k]: e.target.value || null })}
                            className={`h-8 ${field}`}
                          />
                        </label>
                      ))}
                      <label className="flex flex-col gap-1 text-xs sm:col-span-2">
                        Observación
                        <textarea
                          key={`${editing.id}-${editing.observation ?? ""}`}
                          defaultValue={editing.observation ?? ""}
                          rows={2}
                          readOnly={viewer}
                          onBlur={(e) => e.target.value !== (editing.observation ?? "") && patch([editing.id], { observation: e.target.value || null })}
                          className={field}
                        />
                      </label>
                    </div>
                </>
              )}
      </Sheet>
    </div>
  );
}
