"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { RefreshCw, ChevronDown } from "lucide-react";
import { 
  registrarPagoMantenimiento, 
  getMantenimientoHistorial, 
  eliminarPagoMantenimiento 
} from "@/components/(Kore)/proyectos/lib/actions";
import { toast } from "react-toastify";
import Swal from "sweetalert2";
import { cn } from "@/lib/utils";
import { 
  ModalShell, 
} from "@/components/ui/general-modal";

import { Proyecto, MantenimientoRecord } from "@/components/(Kore)/proyectos/lib/zod";

interface PagoMantenimientoModalProps {
  proyecto: Proyecto;
  onClose: () => void;
  onSuccess: () => void;
}

const getMaintenanceBaseStartDate = (proyecto: Proyecto, paymentsList: MantenimientoRecord[]) => {
  let baseDateStr = proyecto.mantenimiento_fecha_cobro || proyecto.otros_campos?.mantenimiento_fecha_cobro;
  
  if (!baseDateStr) {
    baseDateStr = proyecto.fecha_entrega;
  }
  
  if (!baseDateStr) return null;
  
  let baseDate = new Date(baseDateStr.split("T")[0] + "T00:00:00");
  if (isNaN(baseDate.getTime())) return null;

  for (const p of paymentsList) {
    if (p.periodo_pagado) {
      const parts = p.periodo_pagado.split("-");
      if (parts.length === 2) {
        const year = parseInt(parts[0], 10);
        const month = parseInt(parts[1], 10) - 1; 
        
        if (year < baseDate.getFullYear() || (year === baseDate.getFullYear() && month < baseDate.getMonth())) {
          baseDate = new Date(year, month, baseDate.getDate());
        }
      }
    }
  }
  
  return baseDate;
};

const calculateNextCobroDate = (baseStartDate: Date | null, paidPeriods: string[]) => {
  if (!baseStartDate) return null;

  const current = new Date(baseStartDate);

  for (let i = 0; i < 120; i++) {
    const periodKey = `${current.getFullYear()}-${String(current.getMonth() + 1).padStart(2, "0")}`;
    if (!paidPeriods.includes(periodKey)) {
      const targetDate = new Date(current.getFullYear(), current.getMonth(), baseStartDate.getDate(), 12, 0, 0);
      return targetDate.toISOString();
    }
    current.setMonth(current.getMonth() + 1);
  }
  return null;
};

const formatPaymentDateWithTime = (dateStr: string | null | undefined): string => {
  if (!dateStr) return "—";
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return "—";
    
    const weekdays = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
    const wDay = weekdays[d.getDay()];
    
    const day = String(d.getDate()).padStart(2, "0");
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const year = String(d.getFullYear()).slice(-2);
    
    let hours = d.getHours();
    const minutes = String(d.getMinutes()).padStart(2, "0");
    const ampm = hours >= 12 ? "PM" : "AM";
    hours = hours % 12;
    hours = hours ? hours : 12; 
    const strTime = `${String(hours).padStart(2, "0")}:${minutes}${ampm}`;
    
    return `${wDay} ${day}/${month}/${year} | ${strTime}`;
  } catch {
    return "—";
  }
};

export function PagoMantenimientoModal({ proyecto, onClose, onSuccess }: PagoMantenimientoModalProps) {
  const pct = Number(proyecto.monto_mantenimiento) || Number(proyecto.mantenimiento) || 0;
  const sugerido = proyecto.monto_mensual_fijo 
    ? Number(proyecto.monto_mensual_fijo) 
    : ((Number(proyecto.precio) || 0) * pct / 100);

  const [loading, setLoading] = useState(false);
  const [payments, setPayments] = useState<MantenimientoRecord[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [selectedYear, setSelectedYear] = useState<number>(new Date().getFullYear());
  const [showYearDropdown, setShowYearDropdown] = useState(false);

  const months = [
    "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
    "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"
  ];

  const baseStartDate = getMaintenanceBaseStartDate(proyecto, payments);
  const startYear = baseStartDate ? baseStartDate.getFullYear() : null;
  const startMonth = baseStartDate ? baseStartDate.getMonth() : null;

  const fetchHistory = async () => {
    setLoadingHistory(true);
    try {
      const hist = await getMantenimientoHistorial(proyecto.id);
      setPayments(hist || []);
    } catch (err) {
      console.error("Error loading payments:", err);
    } finally {
      setLoadingHistory(false);
    }
  };

  useEffect(() => {
    fetchHistory();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [proyecto.id, selectedYear]);

  const handleToggleMonth = async (monthIndex: number, monthName: string) => {
    if (loading) return;

    const periodKey = `${selectedYear}-${String(monthIndex + 1).padStart(2, "0")}`;
    const existingPayment = payments.find(p => p.periodo_pagado === periodKey);
    const isDark = typeof window !== "undefined" && document.documentElement.classList.contains("dark");

    if (existingPayment) {
      // Confirm Delete
      const result = await Swal.fire({
        title: "¿Anular pago?",
        html: `¿Deseas anular el registro de pago para ${monthName} de ${selectedYear}?`,
        icon: "warning",
        showCancelButton: true,
        confirmButtonColor: "#ef4444",
        cancelButtonColor: isDark ? "#27272a" : "#71717a",
        background: isDark ? "#161618" : "#ffffff",
        color: isDark ? "#ffffff" : "#1e293b",
        confirmButtonText: "Sí, anular",
        cancelButtonText: "Cancelar",
      });

      if (result.isConfirmed) {
        setLoading(true);
        const otherPayments = payments.filter(p => p.id !== existingPayment.id).map(p => p.periodo_pagado);
        const newProximaFecha = calculateNextCobroDate(baseStartDate, otherPayments);
        
        const res = await eliminarPagoMantenimiento(existingPayment.id, proyecto.id, newProximaFecha);
        setLoading(false);

        if (res?.error) {
          toast.error(res.error);
        } else {
          toast.success("Pago anulado correctamente");
          fetchHistory();
          onSuccess();
        }
      }
    } else {
      // Confirm Register
      const result = await Swal.fire({
        title: "¿Registrar pago?",
        html: `Se marcará como pagado <strong>${monthName} de ${selectedYear}</strong> por <strong>${formatMoney(sugerido)}</strong>.`,
        icon: "question",
        showCancelButton: true,
        confirmButtonColor: "#22c55e", // green-500 equivalent color
        cancelButtonColor: isDark ? "#27272a" : "#71717a",
        background: isDark ? "#161618" : "#ffffff",
        color: isDark ? "#ffffff" : "#1e293b",
        confirmButtonText: "Sí, registrar",
        cancelButtonText: "Cancelar",
      });

      if (result.isConfirmed) {
        setLoading(true);
        const allPayments = [...payments.map(p => p.periodo_pagado), periodKey];
        const newProximaFecha = calculateNextCobroDate(baseStartDate, allPayments);

        const res = await registrarPagoMantenimiento(
          proyecto.id,
          sugerido,
          new Date().toISOString(),
          periodKey,
          `Pago de mantenimiento de ${monthName} ${selectedYear}`,
          newProximaFecha
        );
        setLoading(false);

        if (res?.error) {
          toast.error(res.error);
        } else {
          toast.success("Pago registrado correctamente");
          fetchHistory();
          onSuccess();
        }
      }
    }
  };

  const formatMoney = (val: number) => {
    return new Intl.NumberFormat("es-GT", { style: "currency", currency: "GTQ" }).format(val);
  };

  return (
    <ModalShell
      isOpen={true}
      onClose={onClose}
      title="Registrar pago"
      subtitle={proyecto.nombre}
      maxWidth="3xl"
    >
      <div className="flex flex-col gap-3 pb-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
              Año
            </span>
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowYearDropdown(!showYearDropdown)}
                className="flex h-8 cursor-pointer items-center gap-1 rounded-lg border border-border/40 bg-muted/20 px-3 text-xs font-bold text-foreground transition-colors hover:bg-muted/30"
              >
                <span>{selectedYear}</span>
                <ChevronDown size={12} className="shrink-0 text-muted-foreground" />
              </button>

              <AnimatePresence>
                {showYearDropdown && (
                  <>
                    <motion.div
                      className="fixed inset-0 z-40 bg-transparent"
                      onClick={() => setShowYearDropdown(false)}
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                    />
                    <motion.div
                      className="absolute left-0 top-full z-50 mt-1 flex w-[120px] flex-col gap-1 rounded-xl border border-border/10 bg-zinc-100 p-2 shadow-lg dark:bg-zinc-800"
                      initial={{ opacity: 0, scale: 0.95, y: -4 }}
                      animate={{ opacity: 1, scale: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.95, y: -4 }}
                      transition={{ duration: 0.15 }}
                    >
                      {[2024, 2025, 2026, 2027, 2028].map((y) => (
                        <button
                          key={y}
                          type="button"
                          onClick={() => {
                            setSelectedYear(y);
                            setShowYearDropdown(false);
                          }}
                          className={cn(
                            "w-full cursor-pointer rounded-md py-1 text-center text-xs font-bold transition-colors",
                            selectedYear === y
                              ? "bg-celeste-kore text-white"
                              : "text-muted-foreground hover:bg-muted/50 hover:text-foreground",
                          )}
                        >
                          {y}
                        </button>
                      ))}
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[9px] font-semibold uppercase tracking-wide text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <span className="size-2 rounded border border-red-500/40 bg-red-500/10" />
              N/A
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="size-2 rounded border border-green-500 bg-green-500/20" />
              Pagado
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="size-2 rounded border border-yellow-500 bg-yellow-500/20" />
              Pendiente
            </span>
          </div>
        </div>

        {loadingHistory ? (
          <div className="flex flex-col items-center justify-center gap-2 py-8 text-muted-foreground">
            <RefreshCw size={20} className="animate-spin text-celeste-kore" />
            <span className="text-xs">Cargando historial…</span>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-6">
            {months.map((m, idx) => {
              const periodKey = `${selectedYear}-${String(idx + 1).padStart(2, "0")}`;
              const isBeforeStart = startYear !== null && startMonth !== null && (
                selectedYear < startYear || (selectedYear === startYear && idx < startMonth)
              );
              const payment = payments.find(p => p.periodo_pagado === periodKey);
              const isPaid = !!payment;

              return (
                <motion.button
                  key={m}
                  type="button"
                  disabled={isBeforeStart || loading}
                  onClick={() => handleToggleMonth(idx, m)}
                  whileHover={{ scale: isBeforeStart ? 1 : 1.03 }}
                  whileTap={{ scale: isBeforeStart ? 1 : 0.97 }}
                  className={cn(
                    "flex min-h-[76px] flex-col items-center justify-center rounded-lg border px-1 py-2 text-center transition-all select-none",
                    isBeforeStart
                      ? "cursor-not-allowed border-red-200 bg-red-500/5 text-red-400 dark:border-red-900/30 dark:bg-red-900/10 dark:text-red-500"
                      : isPaid
                        ? "border-green-500/40 bg-green-500/10 font-bold text-green-600 dark:text-green-500"
                        : "cursor-pointer border-yellow-500/30 bg-yellow-500/10 text-yellow-600 hover:border-yellow-500/50 hover:bg-yellow-500/20 dark:text-yellow-500",
                  )}
                >
                  <span className="text-xs font-black uppercase leading-none sm:text-sm">
                    {m.slice(0, 3)}
                  </span>
                  {isBeforeStart ? (
                    <span className="mt-1 text-[9px] font-semibold uppercase text-red-400/80">
                      N/A
                    </span>
                  ) : isPaid ? (
                    <>
                      <span className="mt-1 text-[9px] font-bold uppercase text-green-600 dark:text-green-500">
                        Pagado
                      </span>
                      <span className="mt-1 max-w-full truncate px-0.5 text-[8px] leading-tight text-muted-foreground">
                        {formatPaymentDateWithTime(payment.fecha_pago)}
                      </span>
                    </>
                  ) : (
                    <span className="mt-1 text-[9px] font-semibold uppercase text-yellow-600 dark:text-yellow-500">
                      Pendiente
                    </span>
                  )}
                </motion.button>
              );
            })}
          </div>
        )}

        <p className="text-center text-[10px] text-muted-foreground">
          Cuota sugerida: <span className="font-bold text-foreground">{formatMoney(sugerido)}</span>
          {" · "}
          Toca un mes para registrar o anular
        </p>
      </div>
    </ModalShell>
  );
}
