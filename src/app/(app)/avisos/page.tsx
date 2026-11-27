"use client";
import { Inbox } from "lucide-react";
import { PageTitle } from "@/components/ui";
import { RouteNoteCard, useRouteNotes } from "@/components/RouteNotices";

/** Avisos de ruta: lo que informaron los conductores durante el tránsito (cada cuenta ve solo lo de su carga). */
export default function AvisosPage() {
  const { notes } = useRouteNotes();
  return (
    <div className="flex flex-col gap-4">
      <PageTitle title="Avisos en ruta" sub="Lo que informaron los conductores durante el tránsito (falla mecánica, llanta pinchada, huaico…) y la llegada aproximada de la carga. Se actualiza solo." />
      {!notes && [0, 1].map((i) => <div key={i} className="h-24 animate-pulse rounded-2xl bg-sb-surface-container-low" />)}
      {notes && !notes.length && (
        <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-sb-outline-variant/60 px-4 py-10 text-center text-xs text-sb-on-surface-variant">
          <Inbox className="h-5 w-5 opacity-50" />Sin avisos en ruta.
        </div>
      )}
      {notes?.map((n) => <RouteNoteCard key={n.id} n={n} />)}
    </div>
  );
}
