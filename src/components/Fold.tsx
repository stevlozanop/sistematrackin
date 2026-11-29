"use client";
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown } from "lucide-react";
import { Card } from "@/components/ui";
import { cn } from "@/lib/cn";

/**
 * Sección plegable: el título y un resumen de una línea siempre a la vista; el detalle se abre con un clic.
 * Así cada pantalla muestra primero lo importante y no satura. Se recuerda abierta o cerrada en este equipo.
 */
export function Fold({ id, title, summary, right, defaultOpen = false, className, children }: {
  /** Clave para recordar si quedó abierta (por pantalla y sección) */
  id: string; title: React.ReactNode; summary?: React.ReactNode; right?: React.ReactNode;
  defaultOpen?: boolean; className?: string; children: React.ReactNode;
}) {
  const key = `sb-fold:${id}`;
  // Se muestra cuando la pantalla ya cargó sus datos (solo en el navegador), así que se puede leer lo guardado al iniciar
  const [open, setOpen] = useState(() => {
    try { const v = typeof window !== "undefined" ? localStorage.getItem(key) : null; return v === null ? defaultOpen : v === "1"; } catch { return defaultOpen; }
  });
  const toggle = () => setOpen((o) => { try { localStorage.setItem(key, o ? "0" : "1"); } catch {} return !o; });
  return (
    <Card className={cn("overflow-hidden p-0", className)}>
      <div className="flex items-center gap-3 px-4 py-3">
        <button type="button" onClick={toggle} aria-expanded={open} className="flex min-w-0 flex-1 items-center gap-3 text-left">
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-semibold">{title}</span>
            {summary && <span className="mt-0.5 block truncate text-[11px] text-sb-on-surface-variant">{summary}</span>}
          </span>
          <span className="flex shrink-0 items-center gap-1 text-[11px] font-medium text-sb-on-surface-variant">
            <span className="hidden sm:inline">{open ? "Ocultar" : "Ver detalle"}</span>
            <ChevronDown className={cn("h-4 w-4 transition-transform duration-300", open && "rotate-180")} />
          </span>
        </button>
        {right && <div className="shrink-0">{right}</div>}
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }} className="overflow-hidden">
            <div className="border-t border-sb-outline-variant/40">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </Card>
  );
}
