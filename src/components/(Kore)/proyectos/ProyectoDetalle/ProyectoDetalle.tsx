"use client";

import { useUserContext } from "@/components/(base)/providers/UserProvider";
import {
  getEstadoProyectoBadgeClass,
  getProyectoCode,
  getProyectoEditarPath,
  getProyectoPathSegment,
  getProyectoQrPath,
  getProyectoVerPath,
  matchProyectoFromPathSegment,
} from "@/components/(Kore)/proyectos/lib/helpers";
import {
  useDeleteProyecto,
  useMantenimientoHistorial,
  useProyectos,
} from "@/components/(Kore)/proyectos/lib/hooks";
import {
  DeduccionItemConUsuario,
  MantenimientoRecord,
  normalizeEstadoProyecto,
  Proyecto,
} from "@/components/(Kore)/proyectos/lib/zod";
import { PagoMantenimientoModal } from "@/components/(Kore)/proyectos/forms/PagoMantenimientoModal";
import { useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { Pencil, PenLine, QrCode, ScanLine, Trash, Trash2, Plus, CirclePlus, ShieldAlert, AlertTriangle } from "lucide";
import { ChevronDown, RefreshCw } from "lucide-react";
import { MorphIcon } from "morphicons/react";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Cell, Pie, PieChart, ResponsiveContainer } from "recharts";
import { RippleButton } from "@/components/ui/ripple-button";
import { cn } from "@/lib/utils";
import Swal from "sweetalert2";

interface ProyectoDetalleProps {
  proyecto?: Proyecto;
}

const DETALLE_PANEL_CLASS =
  "overflow-hidden rounded-2xl border border-zinc-200/50 bg-zinc-50/80 shadow-none backdrop-blur-xl dark:border-zinc-700/50 dark:bg-zinc-800/60";

const DETALLE_SECTION_PAD = "px-5 py-5 sm:px-6 sm:py-6";

function DetalleSectionTitle({ children }: { children: ReactNode }) {
  return (
    <h2 className="text-[11px] font-bold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
      {children}
    </h2>
  );
}

const MESES_LARGOS = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

function formatDetalleMoney(val: number) {
  return new Intl.NumberFormat("es-GT", {
    style: "currency",
    currency: "GTQ",
  }).format(val);
}

function formatDetalleDate(dateStr: string | null | undefined) {
  if (!dateStr) return "—";
  const date = new Date(dateStr.split("T")[0] + "T00:00:00");
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("es-GT", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatPeriodoPagado(periodKey: string) {
  const [year, month] = periodKey.split("-");
  const idx = Number.parseInt(month, 10) - 1;
  if (idx >= 0 && idx < 12) return `${MESES_LARGOS[idx]} ${year}`;
  return periodKey;
}

function MantenimientosPagadosSection({
  proyecto,
  isDeveloper,
  mant,
}: {
  proyecto: Proyecto;
  isDeveloper: boolean;
  mant: number;
}) {
  const queryClient = useQueryClient();
  const { data: pagos = [], isLoading } = useMantenimientoHistorial(proyecto.id);
  const [modalOpen, setModalOpen] = useState(false);
  const [registrarHovered, setRegistrarHovered] = useState(false);

  const proximaCobro =
    proyecto.mantenimiento_fecha_cobro ||
    proyecto.otros_campos?.mantenimiento_fecha_cobro;

  return (
    <>
      <div className={DETALLE_SECTION_PAD}>
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <DetalleSectionTitle>Mantenimientos pagados</DetalleSectionTitle>
            <p className="mt-1.5 text-xs text-zinc-500 dark:text-zinc-400">
              {pagos.length} pago{pagos.length === 1 ? "" : "s"}
              {mant > 0 ? (
                <>
                  {" · "}
                  Cuota {formatDetalleMoney(mant)}
                </>
              ) : null}
              {proximaCobro ? (
                <>
                  {" · "}
                  Próximo {formatDetalleDate(proximaCobro)}
                </>
              ) : null}
            </p>
          </div>

          {!isDeveloper ? (
            <RippleButton
              type="button"
              rippleColor={DETALLE_RIPPLE_COLOR}
              onClick={() => setModalOpen(true)}
              onMouseEnter={() => setRegistrarHovered(true)}
              onMouseLeave={() => setRegistrarHovered(false)}
              className={cn(DETALLE_RIPPLE_BTN_CLASS, "w-full shrink-0 sm:w-auto")}
            >
              Registrar pago
              <MorphIcon
                icon={registrarHovered ? CirclePlus : Plus}
                size={14}
                strokeWidth={2}
                spring="snappy"
                className="text-current"
              />
            </RippleButton>
          ) : null}
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center gap-2 py-8 text-zinc-500">
            <RefreshCw size={16} className="animate-spin text-celeste-kore" />
            <span className="text-xs">Cargando pagos…</span>
          </div>
        ) : pagos.length === 0 ? (
          <p className="py-6 text-center text-sm text-zinc-500 dark:text-zinc-400">
            Sin pagos registrados.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-zinc-200/60 text-[11px] font-semibold uppercase tracking-wide text-zinc-500 dark:border-zinc-700/60 dark:text-zinc-400">
                  <th className="pb-2 pr-3">Periodo</th>
                  <th className="pb-2 pr-3">Fecha</th>
                  <th className="pb-2 pr-3 text-right">Monto</th>
                  <th className="hidden pb-2 sm:table-cell">Nota</th>
                </tr>
              </thead>
              <tbody>
                {pagos.map((pago: MantenimientoRecord) => (
                  <tr
                    key={pago.id}
                    className="border-b border-zinc-200/40 last:border-0 dark:border-zinc-700/40"
                  >
                    <td className="py-2.5 pr-3 font-medium text-zinc-900 dark:text-zinc-100">
                      {formatPeriodoPagado(pago.periodo_pagado)}
                    </td>
                    <td className="py-2.5 pr-3 text-zinc-600 dark:text-zinc-300">
                      {formatDetalleDate(pago.fecha_pago)}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-semibold tabular-nums text-teal-600 dark:text-teal-400">
                      {formatDetalleMoney(Number(pago.monto_cobrado) || 0)}
                    </td>
                    <td className="hidden max-w-[200px] truncate py-2.5 text-zinc-500 dark:text-zinc-400 sm:table-cell">
                      {pago.descripcion?.split("|")[0]?.trim() || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalOpen ? (
        <PagoMantenimientoModal
          proyecto={proyecto}
          onClose={() => setModalOpen(false)}
          onSuccess={() => {
            void queryClient.invalidateQueries({
              queryKey: ["mantenimiento-historial", proyecto.id],
            });
            setModalOpen(false);
          }}
        />
      ) : null}
    </>
  );
}
const DETALLE_RIPPLE_BTN_CLASS =
  "gap-2 leading-none text-foreground transition-colors duration-200 hover:border-celeste-kore hover:bg-celeste-kore/10 hover:text-celeste-kore";

const DETALLE_RIPPLE_COLOR = "#B7494E";

const DASH_TIPO_STYLE: Record<string, string> = {
  IVA: "bg-amber-500/10 text-amber-400 border-amber-500/25",
  Documentación: "bg-purple-500/10 text-purple-400 border-purple-500/25",
  Comisión: "bg-blue-500/10 text-blue-400 border-blue-500/25",
  Vendedor: "bg-blue-500/10 text-blue-400 border-blue-500/25",
  Kore: "bg-red-500/10 text-red-400 border-red-500/25",
  Desarrollador: "bg-sky-500/10 text-sky-400 border-sky-500/25",
};

interface DetalleDed {
  tipo: string;
  porcentaje: number | string;
  descripcion?: string;
  usuario_nombre?: string;
  usuario_id?: string;
}

function DetailDeduccionItem({
  d,
  precio,
}: {
  d: DetalleDed;
  precio: number;
}) {
  const userName = d.usuario_nombre || "";
  const pillClass =
    DASH_TIPO_STYLE[d.tipo] ||
    "bg-zinc-500/10 text-zinc-400 border-zinc-500/25";
  const valorMonetario = (precio * (Number(d.porcentaje) || 0)) / 100;

  return (
    <div className="border-b border-zinc-200/40 py-1.5 last:border-0 dark:border-zinc-700/40">
      <div className="flex flex-col gap-0.5 sm:hidden">
        <div className="flex items-center justify-between gap-2">
          <span
            className={cn(
              "shrink-0 whitespace-nowrap rounded border px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-wide",
              pillClass,
            )}
          >
            {d.tipo}
          </span>
          <div className="shrink-0 text-right text-[10px] tabular-nums">
            <span className="font-bold text-zinc-900 dark:text-zinc-100">
              Q
              {valorMonetario.toLocaleString("en-US", {
                minimumFractionDigits: 2,
              })}
            </span>
            <span className="ml-1 text-zinc-500">{Number(d.porcentaje)}%</span>
          </div>
        </div>
        {userName ? (
          <p className="text-[9px] font-medium leading-tight text-zinc-700 dark:text-zinc-300">
            {userName}
          </p>
        ) : null}
        {d.descripcion ? (
          <p className="text-[9px] leading-tight italic text-zinc-500 dark:text-zinc-400">
            {d.descripcion}
          </p>
        ) : null}
        {!userName && !d.descripcion ? (
          <p className="text-[9px] text-zinc-400">—</p>
        ) : null}
      </div>

      <div className="hidden items-center gap-2 sm:grid sm:grid-cols-[auto_1fr_auto]">
        <span
          className={cn(
            "shrink-0 whitespace-nowrap rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide",
            pillClass,
          )}
        >
          {d.tipo}
        </span>
        <div className="min-w-0 truncate text-[10px] text-zinc-500 dark:text-zinc-400">
          {userName ? (
            <span className="font-medium text-zinc-700 dark:text-zinc-300">{userName}</span>
          ) : null}
          {d.descripcion ? (
            <span className={cn(userName && "ml-1", "italic")}>
              {userName ? "· " : ""}
              {d.descripcion}
            </span>
          ) : null}
          {!userName && !d.descripcion ? <span className="text-zinc-400">—</span> : null}
        </div>
        <div className="shrink-0 text-right text-[10px] tabular-nums">
          <span className="font-bold text-zinc-900 dark:text-zinc-100">
            Q
            {valorMonetario.toLocaleString("en-US", {
              minimumFractionDigits: 2,
            })}
          </span>
          <span className="ml-1 text-zinc-500">{Number(d.porcentaje)}%</span>
        </div>
      </div>
    </div>
  );
}

function DetailDedListWithToggle({
  deds,
  totalPct,
  precio,
}: {
  deds: DetalleDed[];
  totalPct: number;
  precio: number;
}) {
  const [allExpanded, setAllExpanded] = useState(true);
  const totalDeduccionesMonetario = (precio * totalPct) / 100;

  const sortedDeds = [...deds].sort((a, b) => {
    const getOrderScore = (tipo: string) => {
      const t = tipo.toLowerCase();
      if (t === "kore") return 1;
      if (t === "iva") return 2;
      if (t === "documentación" || t === "documentacion") return 3;
      if (
        t === "desarrollador" ||
        t === "desarrolladores" ||
        t === "desarrollo"
      )
        return 4;
      if (
        t === "vendedor" ||
        t === "vendedores" ||
        t === "comisión" ||
        t === "comision"
      )
        return 5;
      return 6;
    };
    return getOrderScore(a.tipo) - getOrderScore(b.tipo);
  });

  return (
    <div className="mt-3 border-t border-zinc-200/50 pt-3 dark:border-zinc-700/50">
      <button
        type="button"
        onClick={() => setAllExpanded((v) => !v)}
        className="flex w-full cursor-pointer items-center gap-2 text-left"
      >
        <span className="text-[10px] font-semibold uppercase tracking-wide text-zinc-600 dark:text-zinc-400">
          Deducciones
        </span>
        <span className="text-[10px] text-zinc-500">({sortedDeds.length})</span>
        <span className="ml-auto text-[10px] font-semibold tabular-nums text-celeste-kore">
          −Q
          {totalDeduccionesMonetario.toLocaleString("en-US", {
            minimumFractionDigits: 2,
          })}
        </span>
        <ChevronDown
          size={12}
          strokeWidth={2.5}
          className={cn(
            "shrink-0 text-zinc-500 transition-transform duration-200",
            allExpanded && "rotate-180",
          )}
        />
      </button>

      <AnimatePresence initial={false}>
        {allExpanded && sortedDeds.length > 0 ? (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.15 }}
            className="mt-1.5 overflow-hidden"
          >
            {sortedDeds.map((d, index) => (
              <DetailDeduccionItem key={index} d={d} precio={precio} />
            ))}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

export default function ProyectoDetalle({
  proyecto: proyectoProp,
}: ProyectoDetalleProps) {
  const params = useParams();
  const pathSegment =
    typeof params?.proyecto === "string" ? params.proyecto : null;
  const router = useRouter();

  const [proyecto, setProyecto] = useState<Proyecto | null>(
    proyectoProp ?? null,
  );
  const [notFound, setNotFound] = useState(false);

  const { effectiveRole } = useUserContext();
  const isDeveloper = effectiveRole === "proyectos";
  const [showRiskZone, setShowRiskZone] = useState(false);
  const [qrHovered, setQrHovered] = useState(false);
  const [editarHovered, setEditarHovered] = useState(false);
  const [eliminarHovered, setEliminarHovered] = useState(false);
  const [riskZoneHovered, setRiskZoneHovered] = useState(false);
  const [hoveredSegment, setHoveredSegment] = useState<{
    name: string;
    value: number;
    color: string;
  } | null>(null);

  const { data: proyectos, isLoading: loadingProyectos } = useProyectos();
  const deleteMutation = useDeleteProyecto();

  useEffect(() => {
    if (proyectoProp) {
      setProyecto(proyectoProp);
      return;
    }
    if (!pathSegment) {
      router.replace("/kore/proyectos");
      return;
    }
    if (!proyectos) return;

    const found = matchProyectoFromPathSegment(proyectos, pathSegment);
    if (found) {
      setProyecto(found);
      setNotFound(false);
      sessionStorage.setItem("selectedProyectoId", found.id);
      if (
        pathSegment !== found.id &&
        pathSegment !== getProyectoCode(found.id) &&
        pathSegment !== getProyectoPathSegment(found)
      ) {
        router.replace(getProyectoVerPath(found));
      }
    } else {
      setNotFound(true);
    }
  }, [pathSegment, proyectoProp, proyectos, router]);

  const loadingProyecto =
    !proyectoProp &&
    !!pathSegment &&
    (loadingProyectos || (!proyecto && !notFound));

  // Role guard
  useEffect(() => {
    if (!["super", "admin", "proyectos"].includes(effectiveRole)) {
      router.replace("/kore");
    }
  }, [effectiveRole, router]);

  // Loading state
  if (loadingProyecto && !notFound) {
    return (
      <div className="flex-1 flex items-center justify-center p-4 pt-4 md:p-8 md:pt-6">
        <div className="flex flex-col items-center gap-4 text-muted-foreground">
          <RefreshCw size={32} className="animate-spin text-celeste-kore" />
          <p className="text-sm font-bold uppercase tracking-widest">
            Cargando proyecto…
          </p>
        </div>
      </div>
    );
  }

  // Not found state
  if (notFound || !proyecto) {
    return (
      <div className="flex-1 flex items-center justify-center p-4 pt-4 md:p-8 md:pt-6">
        <div className="text-center space-y-3">
          <p className="text-lg font-black text-foreground">
            Proyecto no encontrado
          </p>
          <p className="text-sm text-muted-foreground">
            El proyecto que buscas no existe o fue eliminado.
          </p>
        </div>
      </div>
    );
  }

  const formatDate = (dateStr: string) => {
    if (!dateStr) return "";
    const date = new Date(dateStr + "T00:00:00");
    return date.toLocaleDateString("es-GT", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  };

  const formatPhoneDisplay = (phone: string | null | undefined): string => {
    if (!phone) return "";
    const clean = phone.trim();
    if (!clean) return "";
    const cleanNoSpaces = clean.replace(/\s+/g, "");
    const gtMatch = cleanNoSpaces.match(/^(?:\+?502)?(\d{4})(\d{4})$/);
    if (gtMatch) return `${gtMatch[1]}-${gtMatch[2]}`;
    return clean;
  };

  const formatWhatsAppLink = (phone: string | null | undefined): string => {
    if (!phone) return "";
    const clean = phone.replace(/\D/g, "");
    if (clean.length === 8) {
      return `502${clean}`;
    }
    return clean;
  };

  const handleDeleteProyecto = async () => {
    const isDark =
      typeof window !== "undefined" &&
      document.documentElement.classList.contains("dark");
    const deleteDelaySeconds = 7;
    const deleteDelayMs = deleteDelaySeconds * 1000;
    let enableTimeout: ReturnType<typeof setTimeout>;
    let counterInterval: ReturnType<typeof setInterval>;
    const result = await Swal.fire({
      title: "Eliminar Proyecto",
      html: `
        <p style="margin:0;">Esta acción no se puede deshacer.</p>
        <p style="margin:12px 0 4px;font-size:14px;color:${isDark ? "#a1a1aa" : "#52525b"};">
          El botón se habilitará en
          <strong id="swal-delete-counter" style="color:#B7494E;">${deleteDelaySeconds}</strong>
          segundos.
        </p>
      `,
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#ef4444",
      cancelButtonColor: isDark ? "#27272a" : "#71717a",
      confirmButtonText: "Eliminar Proyecto",
      cancelButtonText: "Cancelar",
      background: isDark ? "#09090b" : "#ffffff",
      color: isDark ? "#ffffff" : "#000000",
      didOpen: () => {
        const confirmBtn = Swal.getConfirmButton();
        if (confirmBtn) {
          confirmBtn.setAttribute("disabled", "");
          confirmBtn.setAttribute("aria-disabled", "true");
        }

        const popup = Swal.getPopup();
        const container = Swal.getContainer();
        const counter = Swal.getHtmlContainer()?.querySelector(
          "#swal-delete-counter",
        ) as HTMLElement | null;

        if (container) {
          container.style.setProperty("backdrop-filter", "blur(12px)");
          container.style.setProperty("-webkit-backdrop-filter", "blur(12px)");
          container.style.background = "rgba(0,0,0,0.45)";
        }

        if (popup && !popup.querySelector("#swal-delete-footer")) {
          const actions = popup.querySelector(".swal2-actions") as HTMLElement | null;
          if (actions) {
            actions.style.marginTop = "8px";
            actions.style.marginBottom = "0";
          }

          const footer = document.createElement("div");
          footer.id = "swal-delete-footer";
          footer.style.cssText = "width:100%;padding:16px 24px 20px;margin-top:4px;box-sizing:border-box;";

          const track = document.createElement("div");
          track.id = "swal-delete-track";
          track.style.cssText = `height:4px;border-radius:9999px;overflow:hidden;background:${
            isDark ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.1)"
          };`;

          const progress = document.createElement("div");
          progress.id = "swal-delete-progress";
          progress.style.cssText =
            "height:100%;width:0%;border-radius:9999px;background:#B7494E;";

          track.appendChild(progress);
          footer.appendChild(track);
          popup.appendChild(footer);

          requestAnimationFrame(() => {
            progress.style.transition = `width ${deleteDelayMs}ms linear`;
            progress.style.width = "100%";
          });
        }

        let secondsLeft = deleteDelaySeconds;
        counterInterval = setInterval(() => {
          secondsLeft--;
          if (counter) {
            counter.textContent = String(Math.max(secondsLeft, 0));
          }
          if (secondsLeft <= 0) {
            clearInterval(counterInterval);
          }
        }, 1000);

        enableTimeout = setTimeout(() => {
          if (confirmBtn) {
            confirmBtn.removeAttribute("disabled");
            confirmBtn.setAttribute("aria-disabled", "false");
          }
        }, deleteDelayMs);
      },
      willClose: () => {
        clearTimeout(enableTimeout);
        clearInterval(counterInterval);
      },
    });

    if (result.isConfirmed) {
      deleteMutation.mutate(proyecto.id, {
        onSuccess: (res) => {
          if (!res.error) {
            router.push("/kore/proyectos");
          }
        },
      });
    }
  };

  const precio = Number(proyecto.precio) || 0;
  const mant = Number(proyecto.mantenimiento) || 0;

  const getDedSum = (tipo: string) => {
    return (proyecto.deducciones || [])
      .filter(
        (d: DeduccionItemConUsuario) =>
          d.tipo.toLowerCase() === tipo.toLowerCase() ||
          (tipo === "Vendedor" && d.tipo === "Comisión") ||
          (tipo === "Desarrollador" && d.tipo === "Desarrollo"),
      )
      .reduce(
        (acc: number, curr: DeduccionItemConUsuario) =>
          acc + (precio * (Number(curr.porcentaje) || 0)) / 100,
        0,
      );
  };

  const iva = getDedSum("IVA");
  const doc = getDedSum("Documentación");
  const vendedor = getDedSum("Vendedor");
  const dev = getDedSum("Desarrollador");
  const kore = getDedSum("Kore");

  const totalDeducciones = (proyecto.deducciones || []).reduce(
    (acc: number, curr: DeduccionItemConUsuario) =>
      acc + (precio * (Number(curr.porcentaje) || 0)) / 100,
    0,
  );
  const restante = precio - totalDeducciones;

  const donutData = [
    { name: "Saldo Final", value: restante, color: "#B7494E" },
    { name: "Vendedor", value: vendedor, color: "#3D3C3C" },
    { name: "Desarrollo", value: dev, color: "#0ea5e9" },
    { name: "IVA", value: iva, color: "#52525b" },
    { name: "Doc", value: doc, color: "#a1a1aa" },
    { name: "Kore", value: kore, color: "#f59e0b" },
    { name: "Mantenimiento", value: mant, color: "#14b8a6" },
  ].filter((d) => d.value > 0);

  return (
    <div className="mx-auto w-full max-w-none px-0 pb-8 pt-4 lg:w-[95%] md:px-4 md:pt-6">
      <title>{`Detalle de Proyecto: ${proyecto.nombre} | KOREapp`}</title>

      <div className={DETALLE_PANEL_CLASS}>
        <div
          className={cn(
            DETALLE_SECTION_PAD,
            "flex flex-col gap-4 border-b border-zinc-200/50 dark:border-zinc-700/50 sm:flex-row sm:items-start sm:justify-between",
          )}
        >
          <div className="min-w-0 flex-1">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <code className="rounded-md bg-celeste-kore/10 px-2 py-0.5 font-mono text-[11px] font-bold text-celeste-kore">
                {getProyectoCode(proyecto.id)}
              </code>
              <span
                className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${getEstadoProyectoBadgeClass(proyecto.estado)}`}
              >
                {normalizeEstadoProyecto(proyecto.estado)}
              </span>
            </div>
            <h1 className="text-xl font-black tracking-tight text-zinc-950 dark:text-zinc-50 sm:text-2xl">
              {proyecto.nombre}
            </h1>
            {proyecto.fecha_entrega ? (
              <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
                Entrega {formatDate(proyecto.fecha_entrega)}
              </p>
            ) : null}
          </div>

          {!isDeveloper ? (
            <div className="flex w-full shrink-0 gap-2 sm:w-auto">
              <RippleButton
                type="button"
                rippleColor={DETALLE_RIPPLE_COLOR}
                onClick={() => router.push(getProyectoQrPath(proyecto))}
                onMouseEnter={() => setQrHovered(true)}
                onMouseLeave={() => setQrHovered(false)}
                className={cn(DETALLE_RIPPLE_BTN_CLASS, "min-w-0 flex-1 sm:flex-none")}
              >
                Ver QR
                <MorphIcon
                  icon={qrHovered ? ScanLine : QrCode}
                  size={14}
                  strokeWidth={2}
                  spring="snappy"
                  className="text-current"
                />
              </RippleButton>
              <RippleButton
                type="button"
                rippleColor={DETALLE_RIPPLE_COLOR}
                onClick={() => router.push(getProyectoEditarPath(proyecto))}
                onMouseEnter={() => setEditarHovered(true)}
                onMouseLeave={() => setEditarHovered(false)}
                className={cn(DETALLE_RIPPLE_BTN_CLASS, "min-w-0 flex-1 sm:flex-none")}
              >
                Editar
                <MorphIcon
                  icon={editarHovered ? PenLine : Pencil}
                  size={14}
                  strokeWidth={2}
                  spring="snappy"
                  className="text-current"
                />
              </RippleButton>
            </div>
          ) : null}
        </div>

        <div className="flex flex-col border-b border-zinc-200/50 sm:flex-row dark:border-zinc-700/50">
          <div className="grid w-full shrink-0 grid-cols-2 gap-px bg-zinc-200/50 dark:bg-zinc-700/50 sm:w-[40%]">
            <div className="bg-zinc-50/80 px-4 py-3 dark:bg-zinc-800/60 sm:px-5">
              <p className="text-[11px] font-medium uppercase tracking-wide text-zinc-500">
                Valor total
              </p>
              <p className="mt-0.5 text-lg font-black tabular-nums text-zinc-950 dark:text-zinc-50">
                Q{precio.toLocaleString()}
              </p>
            </div>
            <div className="bg-zinc-50/80 px-4 py-3 dark:bg-zinc-800/60 sm:px-5">
              <p className="text-[11px] font-medium uppercase tracking-wide text-zinc-500">
                Saldo final
              </p>
              <p className="mt-0.5 text-lg font-black tabular-nums text-celeste-kore">
                Q{restante.toLocaleString()}
              </p>
            </div>
            {mant > 0 ? (
              <div className="col-span-2 bg-zinc-50/80 px-4 py-2.5 dark:bg-zinc-800/60 sm:px-5">
                <p className="text-[11px] font-medium uppercase tracking-wide text-zinc-500">
                  Mantenimiento
                </p>
                <p className="mt-0.5 text-base font-black tabular-nums text-teal-600 dark:text-teal-400">
                  Q{mant.toLocaleString()}
                  <span className="text-xs font-semibold text-zinc-500">/mes</span>
                </p>
              </div>
            ) : null}
          </div>

          <div className="flex w-full min-w-0 flex-col justify-center border-t border-zinc-200/50 bg-zinc-50/80 px-4 py-2.5 dark:border-zinc-700/50 dark:bg-zinc-800/60 sm:w-[60%] sm:border-t-0 sm:border-l sm:px-5">
            <div className="grid w-full grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-5 sm:gap-x-3">
              <div className="col-span-2 min-w-0 sm:col-span-1">
                <p className="text-[9px] font-medium uppercase tracking-wide text-zinc-500">
                  Cliente
                </p>
                <p className="truncate text-[11px] font-semibold text-zinc-950 dark:text-zinc-50">
                  {proyecto.cliente_nombre || "N/A"}
                </p>
              </div>
              <div className="min-w-0">
                <p className="text-[9px] font-medium uppercase tracking-wide text-zinc-500">NIT</p>
                <p className="truncate text-[11px] font-medium text-zinc-800 dark:text-zinc-200">
                  {proyecto.cliente_nit || "—"}
                </p>
              </div>
              <div className="min-w-0">
                <p className="text-[9px] font-medium uppercase tracking-wide text-zinc-500">Teléfono</p>
                <p className="truncate text-[11px] font-medium text-zinc-800 dark:text-zinc-200">
                  {proyecto.cliente_telefono ? (
                    <a
                      href={`https://wa.me/${formatWhatsAppLink(proyecto.cliente_telefono)}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-celeste-kore hover:underline"
                    >
                      {formatPhoneDisplay(proyecto.cliente_telefono)}
                    </a>
                  ) : (
                    "—"
                  )}
                </p>
              </div>
              <div className="col-span-2 min-w-0 sm:col-span-1">
                <p className="text-[9px] font-medium uppercase tracking-wide text-zinc-500">Correo</p>
                <p className="truncate text-[11px] font-medium text-zinc-800 dark:text-zinc-200">
                  {proyecto.cliente_correo || "—"}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="grid lg:grid-cols-2 lg:divide-x lg:divide-zinc-200/50 dark:lg:divide-zinc-700/50">
          <div
            className={cn(
              DETALLE_SECTION_PAD,
              "border-b border-zinc-200/50 dark:border-zinc-700/50 lg:border-b-0",
            )}
          >
            <DetalleSectionTitle>Distribución financiera</DetalleSectionTitle>

            {donutData.length > 0 ? (
              <div className="relative mt-4 flex h-40 items-center justify-center sm:h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={donutData}
                      innerRadius="62%"
                      outerRadius="82%"
                      paddingAngle={3}
                      cornerRadius={5}
                      dataKey="value"
                      stroke="none"
                      onMouseEnter={(_: unknown, index: number) =>
                        setHoveredSegment(donutData[index])
                      }
                      onMouseLeave={() => setHoveredSegment(null)}
                    >
                      {donutData.map((entry, index) => (
                        <Cell key={`donut-cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute flex flex-col items-center text-center">
                  <span className="text-[10px] font-medium uppercase tracking-wide text-zinc-500">
                    {hoveredSegment ? hoveredSegment.name : "Total"}
                  </span>
                  <span
                    className="text-base font-black tabular-nums sm:text-lg"
                    style={{
                      color: hoveredSegment ? hoveredSegment.color : undefined,
                    }}
                  >
                    Q
                    {hoveredSegment
                      ? hoveredSegment.value.toLocaleString()
                      : precio.toLocaleString()}
                  </span>
                </div>
              </div>
            ) : (
              <p className="mt-4 py-6 text-center text-sm text-zinc-500">
                Sin datos financieros.
              </p>
            )}

            {donutData.length > 0 ? (
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-zinc-500">
                {donutData.map((item, idx) => (
                  <span key={`legend-${idx}`} className="inline-flex items-center gap-1.5">
                    <span
                      className="size-2 rounded-full"
                      style={{ backgroundColor: item.color }}
                    />
                    {item.name}
                  </span>
                ))}
              </div>
            ) : null}

            {(() => {
              const activeDeds = (proyecto.deducciones || []).filter(
                (d: DeduccionItemConUsuario) => (Number(d.porcentaje) || 0) > 0,
              );
              const totalPct = activeDeds.reduce(
                (acc: number, d: DeduccionItemConUsuario) =>
                  acc + (Number(d.porcentaje) || 0),
                0,
              );
              if (activeDeds.length === 0) return null;

              return (
                <DetailDedListWithToggle
                  deds={activeDeds}
                  totalPct={totalPct}
                  precio={precio}
                />
              );
            })()}
          </div>

          <MantenimientosPagadosSection
            proyecto={proyecto}
            isDeveloper={isDeveloper}
            mant={mant}
          />
        </div>

        {!isDeveloper ? (
          <div className="border-t border-zinc-200/50 dark:border-zinc-700/50">
            <button
              type="button"
              onClick={() => setShowRiskZone(!showRiskZone)}
              onMouseEnter={() => setRiskZoneHovered(true)}
              onMouseLeave={() => setRiskZoneHovered(false)}
              className="flex w-full cursor-pointer items-center justify-between gap-4 px-5 py-4 text-left transition-opacity hover:opacity-80 sm:px-6"
            >
              <span className="inline-flex items-center gap-2">
                <MorphIcon
                  icon={riskZoneHovered ? AlertTriangle : ShieldAlert}
                  size={14}
                  strokeWidth={2}
                  spring="snappy"
                  className="text-celeste-kore"
                />
                <h2 className="text-[11px] font-bold uppercase tracking-wider text-celeste-kore">
                  Zona de riesgo
                </h2>
              </span>
              <ChevronDown
                size={16}
                strokeWidth={2.5}
                className={cn(
                  "shrink-0 text-celeste-kore transition-transform duration-200",
                  showRiskZone && "rotate-180",
                )}
              />
            </button>

            <AnimatePresence initial={false}>
              {showRiskZone ? (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.2, ease: "easeInOut" }}
                  className="overflow-hidden"
                >
                  <div className="flex flex-col items-start justify-between gap-4 border-t border-zinc-200/50 px-5 pb-5 pt-4 dark:border-zinc-700/50 sm:flex-row sm:items-center sm:px-6 sm:pb-6">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-celeste-kore">
                        Eliminar este proyecto
                      </p>
                      <p className="mt-1 text-xs text-celeste-kore/80">
                        No podrás recuperar los datos ni la distribución financiera.
                      </p>
                    </div>
                    <RippleButton
                      type="button"
                      rippleColor="#e8878c"
                      onClick={handleDeleteProyecto}
                      onMouseEnter={() => setEliminarHovered(true)}
                      onMouseLeave={() => setEliminarHovered(false)}
                      className="ripple-button-md w-full shrink-0 gap-2 border-celeste-kore/70 bg-celeste-kore/10 py-2.5 font-bold leading-none text-[#f0a8ab] hover:border-celeste-kore hover:bg-celeste-kore/20 hover:text-[#f8c4c7] sm:w-auto"
                    >
                      Eliminar
                      <MorphIcon
                        icon={eliminarHovered ? Trash : Trash2}
                        size={16}
                        strokeWidth={2}
                        spring="snappy"
                        className="text-current"
                      />
                    </RippleButton>
                  </div>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>
        ) : null}
      </div>
    </div>
  );
}
