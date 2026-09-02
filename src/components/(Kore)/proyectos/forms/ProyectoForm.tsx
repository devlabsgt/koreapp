"use client";

import { CrearClienteModal } from "@/components/(Kore)/clientes/forms/CrearClienteModal";
import {
  getProyectoCode,
  getProyectoEditarPath,
  getProyectoPathSegment,
  matchProyectoFromPathSegment,
} from "@/components/(Kore)/proyectos/lib/helpers";
import {
  useCreateProyecto,
  useProyectos,
  useUpdateProyecto,
} from "@/components/(Kore)/proyectos/lib/hooks";
import {
  Cliente,
  DeduccionItem,
  ESTADOS_PROYECTO,
  Profile,
  Proyecto,
  ProyectoFormValues,
  TIPOS_DEDUCCION,
  TipoDeduccion,
  normalizeEstadoProyecto,
  proyectoSchema,
} from "@/components/(Kore)/proyectos/lib/zod";
import { useUserContext } from "@/components/(base)/providers/UserProvider";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { createClient } from "@/utils/supabase/client";
import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Trash2,
} from "lucide-react";
import {
  Briefcase,
  BriefcaseBusiness,
  ArrowRight,
  ChevronRight as ChevronRightLucide,
} from "lucide";
import { MorphIcon } from "morphicons/react";
import { useParams, usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  FieldErrors,
  Resolver,
  UseFormRegister,
  UseFormSetValue,
  useFieldArray,
  useForm,
} from "react-hook-form";
import Swal from "sweetalert2";
import QRProyecto from "../QRProyecto/QRProyecto";

interface ProyectoFormProps {
  proyecto?: Proyecto | null;
}

// ── Small shared components ──────────────────────────────────────────────────

const PROYECTO_FORM_SHELL_CLASS =
  "relative flex w-full flex-col gap-6 overflow-visible rounded-3xl border border-zinc-200/30 bg-transparent p-4 shadow-none backdrop-blur-xl dark:border-zinc-700/30 sm:p-6 lg:p-8";

const Label = ({
  className,
  ...props
}: React.LabelHTMLAttributes<HTMLLabelElement>) => (
  <label
    {...props}
    className={cn(
      "text-xs font-semibold leading-none text-foreground/70 uppercase tracking-wider",
      className,
    )}
  />
);

const Input = ({
  className,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement>) => (
  <input
    {...props}
    className={cn(
      "flex h-10 w-full rounded-lg border border-input bg-background/50 px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600/50 transition-all outline-none disabled:opacity-50 disabled:bg-muted/30 disabled:cursor-not-allowed",
      className,
    )}
  />
);

// ── Color palette por tipo de deducción ──────────────────────────────────────

const TIPO_STYLE: Record<string, { pill: string; dot: string }> = {
  Vendedor: {
    pill: "bg-blue-500/10 text-blue-400 border-blue-500/25",
    dot: "bg-blue-400",
  },
  Documentación: {
    pill: "bg-purple-500/10 text-purple-400 border-purple-500/25",
    dot: "bg-purple-400",
  },
  IVA: {
    pill: "bg-amber-500/10 text-amber-400 border-amber-500/25",
    dot: "bg-amber-400",
  },
  Desarrollador: {
    pill: "bg-celeste-kore/10 text-celeste-kore border-celeste-kore/25",
    dot: "bg-celeste-kore",
  },
  Kore: {
    pill: "bg-red-500/10 text-red-400 border-red-500/25",
    dot: "bg-red-400",
  },
};

const DEFAULT_PCT: Record<string, number> = {
  Kore: 10,
  Vendedor: 10,
  Documentación: 10,
  IVA: 12,
  Desarrollador: 0,
};

// ── AccordionDeduccion ──────────────────────────────────────────────────────────────────────────────

function DeduccionRow({
  field,
  idx,
  style,
  users,
  setValue,
  register,
  onRemove,
  forceOpen,
}: {
  field: DeduccionItem & { id?: string };
  idx: number;
  style: { pill: string; dot: string };
  users: Profile[] | undefined;
  setValue: UseFormSetValue<ProyectoFormValues>;
  register: UseFormRegister<ProyectoFormValues>;
  onRemove: () => void;
  forceOpen: boolean;
}) {
  const [open, setOpen] = useState(false);

  // Autocomplete state
  const currentUserId = field.usuario_id || "";
  const initialUserName =
    users?.find((u: Profile) => u.id === currentUserId)?.nombre || "";
  const [searchQuery, setSearchQuery] = useState(initialUserName);
  const [showSuggestions, setShowSuggestions] = useState(false);

  // Sync searchQuery when users list loads or field initial state changes
  useEffect(() => {
    if (users && field.usuario_id) {
      const user = users.find((u: Profile) => u.id === field.usuario_id);
      if (user) {
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setSearchQuery(user.nombre || "");
      }
    }
  }, [users, field.usuario_id]);

  const canExpand = field.tipo !== "IVA";
  const isOpen = forceOpen || (canExpand && open);

  const handleSearchChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setSearchQuery(value);
    setShowSuggestions(value.trim().length >= 2);
    if (value.trim() === "") {
      setValue(`deducciones.${idx}.usuario_id`, "");
    }
  };

  const filteredSuggestions = useMemo(() => {
    if (searchQuery.trim().length < 2) return [];
    return (users || []).filter((u: Profile) =>
      u.nombre?.toLowerCase().includes(searchQuery.toLowerCase()),
    );
  }, [users, searchQuery]);

  const handleSelectUser = (u: Profile) => {
    setValue(`deducciones.${idx}.usuario_id`, u.id);
    setSearchQuery(u.nombre || "");
    setShowSuggestions(false);
  };

  return (
    <motion.div
      key={field.id}
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      layout
      className="rounded-xl border border-border/30 bg-muted/10 group hover:border-border/50 transition-all relative z-10"
    >
      {/* Fila 1: Etiqueta + % + Acciones (siempre visible, clickable para expandir) */}
      <div
        className={cn(
          "flex items-center gap-2 px-3 py-2.5",
          canExpand && "cursor-pointer",
        )}
        onClick={() => canExpand && setOpen((o) => !o)}
      >
        {/* Pill */}
        <span
          className={cn(
            "text-[9px] font-black uppercase tracking-widest px-2 py-1 rounded-lg border shrink-0",
            style.pill,
          )}
        >
          {field.tipo}
        </span>

        {/* Spacer */}
        <div className="flex-1" />

        {/* Porcentaje editable */}
        <div
          className="flex items-center gap-0.5"
          onClick={(e) => e.stopPropagation()}
        >
          <input
            type="number"
            step="0.01"
            inputMode="decimal"
            {...register(`deducciones.${idx}.porcentaje`, {
              valueAsNumber: true,
            })}
            className="w-10 bg-transparent border-b border-border/50 focus:border-celeste-kore/50 outline-none text-sm font-black tabular-nums text-foreground text-right"
          />
          <span className="text-[10px] font-bold text-muted-foreground">%</span>
        </div>

        {/* Chevron para indicar que es expandible */}
        {canExpand ? (
          <ChevronDown
            size={12}
            className={cn(
              "text-muted-foreground/40 transition-transform duration-200 shrink-0",
              isOpen && "rotate-180",
            )}
          />
        ) : (
          <div className="w-3 h-3 shrink-0" />
        )}

        {/* Botón de Acciones */}
        <div
          className="relative ml-1 shrink-0"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={onRemove}
            className="flex items-center justify-center p-1.5 rounded-lg hover:bg-red-500/10 text-muted-foreground/30 hover:text-red-500 transition-all cursor-pointer shrink-0"
            title="Eliminar deducción"
          >
            <Trash2 size={14} />
          </button>
        </div>
      </div>

      {/* Filas colapsables para edición directa */}
      <AnimatePresence initial={false}>
        {isOpen && canExpand && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="overflow-hidden"
          >
            <div className="px-3 pb-3 pt-2.5 space-y-3 border-t border-border/20 bg-muted/5 flex flex-col gap-2 rounded-b-xl">
              {/* Asignar Usuario (Autocomplete) */}
              {["Vendedor", "Desarrollador", "Documentación"].includes(
                field.tipo,
              ) && (
                <div
                  className="flex flex-col gap-1.5 text-left relative"
                  onClick={(e) => e.stopPropagation()}
                >
                  <label className="text-[9px] font-black text-muted-foreground uppercase tracking-wider">
                    Asignado a:
                  </label>
                  <input
                    type="text"
                    placeholder="Buscar..."
                    value={searchQuery}
                    onChange={handleSearchChange}
                    onFocus={() => {
                      if (searchQuery.trim().length >= 2) {
                        setShowSuggestions(true);
                      }
                    }}
                    className="w-full bg-background dark:bg-zinc-900 border border-border dark:border-white/10 rounded-xl px-3 py-2 text-xs text-foreground dark:text-white focus:border-celeste-kore/50 outline-none transition-all"
                  />

                  {/* Campo oculto para react-hook-form */}
                  <input
                    type="hidden"
                    {...register(`deducciones.${idx}.usuario_id`)}
                  />

                  {/* Suggestions List */}
                  <AnimatePresence>
                    {showSuggestions && (
                      <>
                        <div
                          className="fixed inset-0 z-40 cursor-default"
                          onClick={() => setShowSuggestions(false)}
                        />
                        <ul className="absolute top-full left-0 right-0 z-50 mt-1 rounded-xl border border-border/60 bg-popover text-popover-foreground shadow-2xl shadow-black/40 overflow-hidden max-h-48 overflow-y-auto">
                          {filteredSuggestions.map((u: Profile) => (
                            <li
                              key={u.id}
                              onClick={() => handleSelectUser(u)}
                              className="flex flex-col px-3 py-2 cursor-pointer hover:bg-celeste-kore/10 transition-colors border-b border-border/30 last:border-0 group text-left"
                            >
                              <span className="text-sm font-bold text-foreground group-hover:text-celeste-kore transition-colors">
                                {u.nombre || "Sin nombre"}
                              </span>
                            </li>
                          ))}
                          {filteredSuggestions.length === 0 && (
                            <li className="px-3 py-2 text-xs text-muted-foreground italic text-left">
                              No se encontraron resultados
                            </li>
                          )}
                        </ul>
                      </>
                    )}
                  </AnimatePresence>
                </div>
              )}

              {/* Descripción */}
              <div
                className="flex flex-col gap-1.5 text-left"
                onClick={(e) => e.stopPropagation()}
              >
                <label className="text-[9px] font-black text-muted-foreground uppercase tracking-wider">
                  Descripción:
                </label>
                <textarea
                  {...register(`deducciones.${idx}.descripcion`)}
                  placeholder="Detalles opcionales..."
                  rows={2}
                  className="w-full bg-background dark:bg-zinc-900 border border-border dark:border-white/10 rounded-xl px-3 py-2 text-xs text-foreground dark:text-white focus:border-celeste-kore/50 outline-none transition-all resize-y"
                />
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────

const getCode = (id: string) => {
  if (!id) return "";
  const clean = id.replace(/-/g, "").slice(0, 6).toUpperCase();
  return clean.slice(0, 3) + "-" + clean.slice(3, 6);
};

export default function ProyectoForm({
  proyecto: proyectoProp,
}: ProyectoFormProps) {
  const pathname = usePathname();
  const params = useParams();
  const pathSegment =
    typeof params?.proyecto === "string" ? params.proyecto : null;
  const isEditRoute = pathname?.includes("/editar");
  const router = useRouter();

  const [proyecto, setProyecto] = useState<Proyecto | null>(
    proyectoProp ?? null,
  );
  const [notFound, setNotFound] = useState(false);

  const isEditing = !!(proyecto || pathSegment || isEditRoute);
  const { effectiveRole } = useUserContext();
  const isDeveloper = effectiveRole === "proyectos";

  // Role guard
  useEffect(() => {
    if (!["super", "admin", "proyectos"].includes(effectiveRole)) {
      router.replace("/kore");
    }
  }, [effectiveRole, router]);

  const { data: proyectos, isLoading: loadingProyectos } = useProyectos();

  // Update proyecto state when data is loaded
  useEffect(() => {
    if (proyectoProp) {
      setProyecto(proyectoProp);
      return;
    }
    if (!isEditRoute) return;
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
      const canonicalSegment = getProyectoPathSegment(found);
      if (
        pathSegment !== found.id &&
        pathSegment !== getProyectoCode(found.id) &&
        pathSegment !== canonicalSegment
      ) {
        router.replace(getProyectoEditarPath(found));
      }
    } else {
      setNotFound(true);
    }
  }, [pathSegment, proyectoProp, proyectos, router, isEditRoute]);

  const loadingProyecto =
    isEditRoute &&
    !proyectoProp &&
    !!pathSegment &&
    (loadingProyectos || (!proyecto && !notFound));

  const { mutate: createMutation } = useCreateProyecto();
  const { mutate: updateMutation } = useUpdateProyecto();

  // ── All remaining hooks must be declared before any early return ──
  const supabase = createClient();
  const [qrProyecto, setQrProyecto] = useState<Proyecto | null>(null);

  const [isCreatingClient, setIsCreatingClient] = useState(false);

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
    const gtMatch = cleanNoSpaces.match(/^\+502(\d{4})(\d{4})$/);
    if (gtMatch) return `${gtMatch[1]}-${gtMatch[2]}`;
    const gtShortMatch = cleanNoSpaces.match(/^(\d{4})(\d{4})$/);
    if (gtShortMatch) return `${gtShortMatch[1]}-${gtShortMatch[2]}`;
    return clean;
  };

  const handleRemoveClient = async () => {
    const isDark =
      typeof window !== "undefined" &&
      document.documentElement.classList.contains("dark");
    const result = await Swal.fire({
      title: "¿Quitar cliente?",
      text: "Esto quitará al cliente del proyecto. No se eliminará al cliente del sistema.",
      icon: "warning",
      showCancelButton: true,
      confirmButtonColor: "#ef4444",
      cancelButtonColor: isDark ? "#27272a" : "#71717a",
      confirmButtonText: "Sí, quitar",
      cancelButtonText: "Cancelar",
      background: isDark ? "#18181b" : "#ffffff",
      color: isDark ? "#ffffff" : "#000000",
    });

    if (result.isConfirmed) {
      setValue("cliente_nombre", "", { shouldValidate: true });
      setValue("cliente_nit", "");
      setValue("cliente_telefono", "");
      setValue("cliente_correo", "");
    }
  };

  // ── React Hook Form ──
  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    control,
    formState: { errors, isSubmitting },
  } = useForm<ProyectoFormValues>({
    resolver: zodResolver(
      proyectoSchema,
    ) as unknown as Resolver<ProyectoFormValues>,
    defaultValues: {
      nombre: "",
      cliente_nombre: "",
      cliente_nit: "",
      cliente_telefono: "",
      cliente_correo: "",
      fecha_entrega: "",
      precio: 0,
      monto_mensual_fijo: 0,
      mantenimiento_fecha_cobro: "",
      estado: "En progreso",
      vendedor_id: "",
      deducciones: [],
    },
  });

  // Field array para la lista de deducciones
  const { fields, append, remove } = useFieldArray({
    control,
    name: "deducciones",
  });

  // Estado del formulario de "agregar deducción"
  const [step, setStep] = useState<1 | 2>(1);
  const [headerHovered, setHeaderHovered] = useState(false);
  const [siguienteHovered, setSiguienteHovered] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);

  const [showMonthYearPicker, setShowMonthYearPicker] = useState(false);
  const watchFechaCobro = watch("mantenimiento_fecha_cobro");
  const [pickerYear, setPickerYear] = useState<number>(() => {
    if (watchFechaCobro) {
      const d = new Date(watchFechaCobro + "T00:00:00");
      if (!isNaN(d.getTime())) return d.getFullYear();
    }
    return new Date().getFullYear();
  });

  useEffect(() => {
    if (watchFechaCobro) {
      const d = new Date(watchFechaCobro + "T00:00:00");
      if (!isNaN(d.getTime())) {
        setPickerYear(d.getFullYear());
      }
    }
  }, [watchFechaCobro]);

  const [showEntregaPicker, setShowEntregaPicker] = useState(false);
  const watchFechaEntrega = watch("fecha_entrega");

  const months = [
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

  const [viewingMonth, setViewingMonth] = useState<number>(() => {
    if (watchFechaEntrega) {
      const d = new Date(watchFechaEntrega + "T00:00:00");
      if (!isNaN(d.getTime())) return d.getMonth();
    }
    return new Date().getMonth();
  });
  const [viewingYear, setViewingYear] = useState<number>(() => {
    if (watchFechaEntrega) {
      const d = new Date(watchFechaEntrega + "T00:00:00");
      if (!isNaN(d.getTime())) return d.getFullYear();
    }
    return new Date().getFullYear();
  });

  useEffect(() => {
    if (watchFechaEntrega) {
      const d = new Date(watchFechaEntrega + "T00:00:00");
      if (!isNaN(d.getTime())) {
        setViewingMonth(d.getMonth());
        setViewingYear(d.getFullYear());
      }
    }
  }, [watchFechaEntrega]);

  const getDaysInMonthGrid = (year: number, month: number) => {
    const startOfMonth = new Date(year, month, 1);
    const endOfMonth = new Date(year, month + 1, 0);
    const daysInMonth = endOfMonth.getDate();

    const startDayOfWeek = startOfMonth.getDay();
    const grid = [];

    for (let i = 0; i < startDayOfWeek; i++) {
      grid.push(null);
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      grid.push({ dayNum: d, dateStr });
    }

    return grid;
  };

  const handlePrevMonth = () => {
    if (viewingMonth === 0) {
      setViewingMonth(11);
      setViewingYear((y) => y - 1);
    } else {
      setViewingMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewingMonth === 11) {
      setViewingMonth(0);
      setViewingYear((y) => y + 1);
    } else {
      setViewingMonth((m) => m + 1);
    }
  };

  const getFechaCobroDisplay = (dateStr: string | null | undefined) => {
    if (!dateStr) return "Seleccionar Mes/Año";
    try {
      const d = new Date(dateStr.split("T")[0] + "T00:00:00");
      if (isNaN(d.getTime())) return "Seleccionar Mes/Año";
      const months = [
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
      return `${months[d.getMonth()]} de ${d.getFullYear()}`;
    } catch {
      return "Seleccionar Mes/Año";
    }
  };
  const totalDeduccionesPct = fields.reduce(
    (acc, curr) => acc + (Number(curr.porcentaje) || 0),
    0,
  );

  const [newDed, setNewDed] = useState<{
    tipo: TipoDeduccion;
    porcentaje: number | string;
    descripcion: string;
    usuario_id: string;
  }>({
    tipo: "Vendedor",
    porcentaje: 10,
    descripcion: "",
    usuario_id: "",
  });

  const handleTipoChange = (tipo: string) => {
    setNewDed((p) => ({
      ...p,
      tipo: tipo as TipoDeduccion,
      porcentaje: DEFAULT_PCT[tipo] ?? 0,
    }));
  };

  const handleAddDed = () => {
    append({
      tipo: newDed.tipo,
      porcentaje: Number(newDed.porcentaje) || 0,
      descripcion: newDed.descripcion || "",
      usuario_id: newDed.usuario_id || "",
    });
    setNewDed({
      tipo: "Vendedor",
      porcentaje: DEFAULT_PCT["Vendedor"],
      descripcion: "",
      usuario_id: "",
    });
    setUserSearchQuery("");
    setShowAddForm(false);
  };

  // ── Usuarios (para asignación en deducciones y vendedor) ──
  const { data: users } = useQuery({
    queryKey: ["profiles-list"],
    queryFn: async () => {
      const { data } = await supabase
        .from("profiles")
        .select("id, nombre")
        .eq("activo", true)
        .order("nombre", { ascending: true });
      return data || [];
    },
    staleTime: 5 * 60 * 1000,
  });

  // ── Autocomplete de usuarios ──
  const [allDedExpanded, setAllDedExpanded] = useState(false);
  const [userSearchQuery, setUserSearchQuery] = useState("");
  const [showUserSuggestions, setShowUserSuggestions] = useState(false);
  const [justSelectedUser, setJustSelectedUser] = useState(false);
  const userAutocompleteRef = useRef<HTMLDivElement>(null);

  const filteredUsers = useMemo(() => {
    if (!userSearchQuery || userSearchQuery.trim().length < 1) return [];
    return ((users as Profile[]) || []).filter((u: Profile) =>
      u.nombre?.toLowerCase().includes(userSearchQuery.toLowerCase()),
    );
  }, [users, userSearchQuery]);

  // ── Sincronización de Vendedor con Deducción de Comisión ──
  const currentDeducciones = watch("deducciones") || [];
  const vendedorId = watch("vendedor_id");
  const firstComision =
    currentDeducciones.find(
      (d: DeduccionItem) =>
        (d.tipo === "Vendedor" ||
          d.tipo === "Comisión" ||
          d.tipo === "vendedor") &&
        d.usuario_id,
    ) ||
    currentDeducciones.find(
      (d: DeduccionItem) =>
        d.tipo === "Vendedor" || d.tipo === "Comisión" || d.tipo === "vendedor",
    );
  const firstComisionUsuarioId = firstComision?.usuario_id || "";

  useEffect(() => {
    if (firstComisionUsuarioId !== vendedorId) {
      setValue("vendedor_id", firstComisionUsuarioId);
    }
  }, [firstComisionUsuarioId, vendedorId, setValue]);

  // ── Lista de clientes ──
  const { data: clientes } = useQuery({
    queryKey: ["pro-clientes-list"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("pro_clientes")
        .select("id, nombre, nit, telefono, correo")
        .order("nombre", { ascending: true });
      if (error) return [];
      return data || [];
    },
    staleTime: 5 * 60 * 1000,
  });

  // ── Autocomplete de clientes ──
  const [showClientSuggestions, setShowClientSuggestions] = useState(false);
  const [justSelectedClient, setJustSelectedClient] = useState(false);
  const clientAutocompleteRef = useRef<HTMLDivElement>(null);

  const clientSearchQuery = watch("cliente_nombre") || "";

  const filteredClientes = useMemo(() => {
    if (!clientSearchQuery || clientSearchQuery.trim().length < 2) return [];
    return ((clientes as Cliente[]) || []).filter((c: Cliente) =>
      c.nombre?.toLowerCase().includes(clientSearchQuery.toLowerCase()),
    );
  }, [clientes, clientSearchQuery]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        userAutocompleteRef.current &&
        !userAutocompleteRef.current.contains(e.target as Node)
      ) {
        setShowUserSuggestions(false);
      }
      if (
        clientAutocompleteRef.current &&
        !clientAutocompleteRef.current.contains(e.target as Node)
      ) {
        setShowClientSuggestions(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // ── Cargar datos al editar o resetear al crear ──
  useEffect(() => {
    if (proyecto) {
      reset({
        nombre: proyecto.nombre || "",
        cliente_nombre: proyecto.cliente_nombre || "",
        cliente_nit: proyecto.cliente_nit || "",
        cliente_telefono: proyecto.cliente_telefono || "",
        cliente_correo: proyecto.cliente_correo || "",
        fecha_entrega: proyecto.fecha_entrega
          ? proyecto.fecha_entrega.split("T")[0]
          : "",
        precio: Number(proyecto.precio) || 0,
        monto_mensual_fijo: Number(proyecto.monto_mensual_fijo) || 0,
        mantenimiento_fecha_cobro: proyecto.mantenimiento_fecha_cobro
          ? proyecto.mantenimiento_fecha_cobro.split("T")[0]
          : "",
        estado: normalizeEstadoProyecto(proyecto.estado),
        vendedor_id: proyecto.vendedor_id || "",
        deducciones: (proyecto.deducciones || []).map((d) => ({
          tipo: d.tipo,
          porcentaje: Number(d.porcentaje) || 0,
          descripcion: d.descripcion || "",
          usuario_id: d.usuario_id || "",
        })),
      });
    } else if (!isEditRoute) {
      reset({
        nombre: "",
        cliente_nombre: "",
        cliente_nit: "",
        cliente_telefono: "",
        cliente_correo: "",
        fecha_entrega: "",
        precio: 0,
        monto_mensual_fijo: 0,
        mantenimiento_fecha_cobro: "",
        estado: "En progreso",
        vendedor_id: "",
        deducciones: [
          {
            tipo: "Vendedor",
            porcentaje: 10,
            descripcion: "Comisión Vendedor",
            usuario_id: "",
          },
          {
            tipo: "Desarrollador",
            porcentaje: 25,
            descripcion: "Desarrollo",
            usuario_id: "",
          },
          {
            tipo: "IVA",
            porcentaje: 12,
            descripcion: "Impuesto al Valor Agregado",
            usuario_id: "",
          },
          {
            tipo: "Documentación",
            porcentaje: 3,
            descripcion: "Documentación",
            usuario_id: "",
          },
          {
            tipo: "Kore",
            porcentaje: 50,
            descripcion: "Retención Kore",
            usuario_id: "",
          },
        ],
      });
    }
  }, [proyecto, isEditRoute, reset]);

  // ── Early returns — after ALL hooks ──
  if (loadingProyecto) {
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

  if (notFound) {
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

  // ── Submit ──
  const onSubmit = (data: ProyectoFormValues) => {
    if (isEditing && proyecto?.id) {
      updateMutation(
        { id: proyecto.id, data },
        {
          onSuccess: (res) => {
            if (!res.error) router.push("/kore/proyectos");
          },
        },
      );
    } else {
      createMutation(data, {
        onSuccess: (res) => {
          if (!res.error) router.push("/kore/proyectos");
        },
      });
    }
  };

  const onInvalid = (errs: FieldErrors<ProyectoFormValues>) =>
    console.error("❌ Validación fallida:", errs);

  // ── Render ──
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
      className="relative mx-auto flex w-full flex-col gap-6 px-0 pb-8 pt-4 text-foreground lg:w-[95%] md:pt-6"
    >
      <title>
        {isEditing
          ? `Editar Proyecto: ${proyecto?.nombre || ""} | KOREapp`
          : "Nuevo Proyecto | KOREapp"}
      </title>

      {/* Decorative Glows */}
      <div className="absolute top-[-10%] left-[-5%] w-[40%] h-[40%] bg-celeste-kore/10 rounded-full blur-[120px] pointer-events-none -z-10 animate-pulse" />

      {/* CARD WRAPPER CONTAINING HEADER AND FORM */}
      <div className={PROYECTO_FORM_SHELL_CLASS}>
        {/* Header bar */}
        <div className="flex shrink-0 flex-col gap-4 border-b border-border/40 pb-6">
          <div
            className="flex items-center gap-3"
            onMouseEnter={() => setHeaderHovered(true)}
            onMouseLeave={() => setHeaderHovered(false)}
          >
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl border border-celeste-kore/20 bg-celeste-kore/10">
              <MorphIcon
                icon={headerHovered ? BriefcaseBusiness : Briefcase}
                size={22}
                strokeWidth={2}
                spring="snappy"
                className="text-celeste-kore"
              />
            </div>
            <div>
              <h2 className="text-[9px] sm:text-xs font-black uppercase tracking-widest text-primary/80">
                {isEditing ? "Modificando información" : "Registro de datos"}
              </h2>
              <h1 className="text-xl sm:text-4xl font-black tracking-tight mt-0.5 sm:mt-1 leading-none uppercase text-black dark:text-white">
                {isEditing ? "Editar" : "Nuevo"}{" "}
                <span className="text-celeste-kore">Proyecto</span>
              </h1>
            </div>
          </div>
        </div>

        {/* Form body */}
        <form id="proyecto-form" onSubmit={handleSubmit(onSubmit, onInvalid)}>
          <div
            className={cn(
              "max-lg:grid max-lg:[grid-template-areas:'stack']",
              !isDeveloper &&
                "lg:grid lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-start lg:gap-8 xl:gap-10",
            )}
          >
          <div
            className={cn(
              "space-y-8 lg:min-w-0",
              "max-lg:[grid-area:stack] max-lg:transition-opacity max-lg:duration-300 max-lg:ease-in-out",
              step === 1
                ? "max-lg:z-10 max-lg:opacity-100"
                : "max-lg:pointer-events-none max-lg:z-0 max-lg:opacity-0",
              "lg:pointer-events-auto lg:z-auto lg:opacity-100",
            )}
            aria-hidden={step !== 1}
          >
            {/* ── Información General ── */}
            <div className="space-y-4">
              <h4 className="text-xs font-black text-celeste-kore uppercase tracking-widest border-b border-border/50 pb-2">
                Información General
              </h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="grid gap-2">
                  <Label htmlFor="nombre">Nombre del Proyecto *</Label>
                  <Input
                    id="nombre"
                    {...register("nombre")}
                    placeholder="Ej. Sistema de Inventario"
                    className={
                      errors.nombre
                        ? "border-destructive ring-1 ring-destructive"
                        : ""
                    }
                  />
                  {errors.nombre && (
                    <p className="text-[10px] text-destructive">
                      {errors.nombre.message}
                    </p>
                  )}
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="estado">Estado</Label>
                  <Select
                    value={watch("estado")}
                    onValueChange={(val) =>
                      setValue("estado", val, { shouldValidate: true })
                    }
                  >
                    <SelectTrigger className="h-10 w-full rounded-lg border-input bg-background/50 outline-none focus:ring-2 focus:ring-red-600/50">
                      <SelectValue placeholder="Seleccione el estado" />
                    </SelectTrigger>
                    <SelectContent position="popper" sideOffset={4}>
                      {ESTADOS_PROYECTO.map((estado) => (
                        <SelectItem key={estado} value={estado}>
                          {estado}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>

            {/* ── Información del Cliente ── */}
            <div className="space-y-4">
              <h4 className="text-xs font-black text-celeste-kore uppercase tracking-widest border-b border-border/50 pb-2">
                Información del Cliente
              </h4>
              <div className="grid grid-cols-1 gap-4">
                {/* Search Box */}
                <div
                  className="grid gap-2 relative"
                  ref={clientAutocompleteRef}
                >
                  <Label htmlFor="cliente_nombre">Nombre Cliente</Label>
                  <div className="flex gap-2">
                    <Input
                      id="cliente_nombre"
                      type="text"
                      placeholder="Escribe el nombre del cliente para buscar..."
                      autoComplete="off"
                      value={clientSearchQuery}
                      onFocus={() => {
                        if (!justSelectedClient) {
                          setShowClientSuggestions(true);
                        }
                      }}
                      onBlur={() => {
                        setTimeout(() => {
                          const val = clientSearchQuery.trim().toLowerCase();
                          const matched = ((clientes as Cliente[]) || []).find(
                            (c: Cliente) => c.nombre?.toLowerCase() === val,
                          );
                          if (!matched && !justSelectedClient) {
                            setValue("cliente_nombre", "");
                            setValue("cliente_nit", "");
                            setValue("cliente_telefono", "");
                            setValue("cliente_correo", "");
                          }
                        }, 200);
                      }}
                      onChange={(e) => {
                        const val = e.target.value;
                        setValue("cliente_nombre", val, {
                          shouldValidate: true,
                        });
                        setJustSelectedClient(false);
                        setShowClientSuggestions(true);

                        // Clear standard form values until they strictly select or match one
                        const matched = ((clientes as Cliente[]) || []).find(
                          (c: Cliente) =>
                            c.nombre?.toLowerCase() ===
                            val.trim().toLowerCase(),
                        );
                        if (matched) {
                          setValue("cliente_nit", matched.nit || "");
                          setValue("cliente_telefono", matched.telefono || "");
                          setValue("cliente_correo", matched.correo || "");
                        } else {
                          setValue("cliente_nit", "");
                          setValue("cliente_telefono", "");
                          setValue("cliente_correo", "");
                        }
                      }}
                      className={
                        errors.cliente_nombre
                          ? "border-destructive ring-1 ring-destructive"
                          : ""
                      }
                    />
                    <button
                      type="button"
                      onClick={() => setIsCreatingClient(true)}
                      className="shrink-0 flex items-center justify-center bg-muted/20 hover:bg-muted/50 border border-border/50 text-foreground px-4 rounded-lg transition-colors"
                      title="Crear nuevo cliente"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                  <AnimatePresence>
                    {showClientSuggestions && (
                      <motion.ul
                        initial={{ opacity: 0, y: -6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.15 }}
                        className="absolute top-full left-0 right-0 z-50 mt-1 rounded-xl border border-border/60 bg-popover text-popover-foreground shadow-2xl shadow-black/40 overflow-hidden max-h-48 overflow-y-auto"
                      >
                        {filteredClientes.length > 0 ? (
                          filteredClientes.map((c: Cliente) => (
                            <li
                              key={c.id}
                              onMouseDown={(e) => {
                                e.preventDefault();
                                setJustSelectedClient(true);
                                setValue("cliente_nombre", c.nombre, {
                                  shouldValidate: true,
                                });
                                setValue("cliente_nit", c.nit || "");
                                setValue("cliente_telefono", c.telefono || "");
                                setValue("cliente_correo", c.correo || "");
                                setShowClientSuggestions(false);
                              }}
                              className="px-4 py-2 text-sm hover:bg-muted cursor-pointer transition-colors text-left border-b border-border/30 last:border-0"
                            >
                              <p className="font-bold text-foreground">
                                {c.nombre}
                              </p>
                              {c.nit && (
                                <p className="text-[10px] text-muted-foreground">
                                  NIT: {c.nit}
                                </p>
                              )}
                            </li>
                          ))
                        ) : (
                          <li className="px-4 py-4 text-sm text-center text-muted-foreground">
                            <p>No se encontraron clientes.</p>
                            <button
                              type="button"
                              onClick={() => {
                                setShowClientSuggestions(false);
                                setIsCreatingClient(true);
                              }}
                              className="mt-2 text-celeste-kore font-bold flex items-center justify-center gap-1 w-full p-2 rounded-lg hover:bg-celeste-kore/10"
                            >
                              <Plus className="h-4 w-4" /> Crear Cliente
                            </button>
                          </li>
                        )}
                      </motion.ul>
                    )}
                  </AnimatePresence>
                  {errors.cliente_nombre && (
                    <p className="text-[10px] text-destructive">
                      {errors.cliente_nombre.message}
                    </p>
                  )}
                </div>

                {/* Unified Client Details Card */}
                {watch("cliente_nombre") && (
                  <div className="rounded-2xl border border-border/40 bg-muted/10 p-5 space-y-3 relative overflow-hidden backdrop-blur-sm">
                    <div className="flex items-center justify-between">
                      <p className="text-[9px] sm:text-[10px] font-black uppercase text-celeste-kore tracking-widest">
                        Datos del Cliente
                      </p>
                      <div className="flex items-center gap-3">
                        <button
                          type="button"
                          onClick={handleRemoveClient}
                          className="text-muted-foreground/60 hover:text-destructive hover:bg-destructive/10 rounded-md p-1.5 transition-all"
                          title="Quitar cliente del proyecto"
                        >
                          <Trash2 size={13} />
                        </button>
                        <div className="w-1.5 h-1.5 rounded-full bg-celeste-kore animate-pulse" />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                      <div className="space-y-1">
                        <p className="text-[8px] sm:text-[9px] font-black text-muted-foreground uppercase tracking-widest">
                          Nombre
                        </p>
                        <p className="text-xs sm:text-sm font-black text-foreground uppercase">
                          {watch("cliente_nombre")}
                        </p>
                      </div>

                      <div className="space-y-1">
                        <p className="text-[8px] sm:text-[9px] font-black text-muted-foreground uppercase tracking-widest">
                          NIT
                        </p>
                        <p className="text-xs sm:text-sm font-black text-foreground uppercase">
                          {watch("cliente_nit") || "C/F"}
                        </p>
                      </div>

                      <div className="space-y-1">
                        <p className="text-[8px] sm:text-[9px] font-black text-muted-foreground uppercase tracking-widest">
                          Teléfono
                        </p>
                        <p className="text-xs sm:text-sm font-black text-foreground">
                          {formatPhoneDisplay(watch("cliente_telefono")) || "—"}
                        </p>
                      </div>

                      <div className="space-y-1">
                        <p className="text-[8px] sm:text-[9px] font-black text-muted-foreground uppercase tracking-widest">
                          Correo Electrónico
                        </p>
                        <p className="text-xs sm:text-sm font-black text-foreground break-all">
                          {watch("cliente_correo") || "—"}
                        </p>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* ── Finanzas y Ventas (solo no-desarrolladores) ── */}
            {!isDeveloper && (
              <div className="space-y-6">
                <h4 className="text-xs font-black text-celeste-kore uppercase tracking-widest border-b border-border/50 pb-2">
                  Finanzas y Ventas
                </h4>

                {/* Precio + Fecha + Vendedor + Desarrollador */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="grid gap-2">
                    <Label htmlFor="precio">Precio Total (Q) *</Label>
                    <Input
                      id="precio"
                      type="number"
                      step="0.01"
                      inputMode="decimal"
                      {...register("precio", { valueAsNumber: true })}
                      className={errors.precio ? "border-destructive" : ""}
                    />
                    {errors.precio && (
                      <p className="text-[10px] text-destructive">
                        {errors.precio.message}
                      </p>
                    )}
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="fecha_entrega">Fecha de Entrega</Label>
                    <div className="relative">
                      {/* Hidden input to bind React Hook Form register */}
                      <input
                        type="hidden"
                        id="fecha_entrega"
                        {...register("fecha_entrega")}
                      />

                      {/* Trigger Button */}
                      <button
                        type="button"
                        onClick={() => setShowEntregaPicker(!showEntregaPicker)}
                        className="flex h-10 w-full cursor-pointer items-center justify-between rounded-xl border border-input bg-background/50 px-3 py-2 text-left text-sm font-medium text-foreground transition-colors hover:bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600/50"
                      >
                        <span>
                          {watchFechaEntrega
                            ? formatDate(watchFechaEntrega)
                            : "Seleccionar Fecha"}
                        </span>
                        <ChevronDown
                          size={16}
                          className="text-muted-foreground"
                        />
                      </button>

                      {/* Month Year Picker Calendar Dropdown */}
                      <AnimatePresence>
                        {showEntregaPicker && (
                          <>
                            {/* Backdrop to close click outside */}
                            <div
                              className="fixed inset-0 z-40 bg-transparent"
                              onClick={() => setShowEntregaPicker(false)}
                            />

                            <motion.div
                              className="absolute bottom-full left-0 mb-2 z-50 w-[280px] bg-white dark:bg-black border border-border dark:border-white/10 rounded-2xl shadow-2xl p-4 text-foreground dark:text-white"
                              initial={{ opacity: 0, scale: 0.95, y: 8 }}
                              animate={{ opacity: 1, scale: 1, y: 0 }}
                              exit={{ opacity: 0, scale: 0.95, y: 8 }}
                              transition={{ duration: 0.15 }}
                            >
                              {/* Header: prev month, current month/year, next month */}
                              <div className="flex items-center justify-between mb-4 border-b border-border dark:border-white/10 pb-2">
                                <button
                                  type="button"
                                  onClick={handlePrevMonth}
                                  className="p-1 hover:bg-muted dark:hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
                                >
                                  <ChevronLeft
                                    size={16}
                                    className="text-muted-foreground hover:text-foreground dark:hover:text-white"
                                  />
                                </button>
                                <span className="font-black text-xs uppercase tracking-wider text-foreground">
                                  {`${months[viewingMonth]} ${viewingYear}`}
                                </span>
                                <button
                                  type="button"
                                  onClick={handleNextMonth}
                                  className="p-1 hover:bg-muted dark:hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
                                >
                                  <ChevronRight
                                    size={16}
                                    className="text-muted-foreground hover:text-foreground dark:hover:text-white"
                                  />
                                </button>
                              </div>

                              {/* Calendar Weekdays */}
                              <div className="grid grid-cols-7 gap-1 text-center mb-2">
                                {["Do", "Lu", "Ma", "Mi", "Ju", "Vi", "Sa"].map(
                                  (d) => (
                                    <span
                                      key={d}
                                      className="text-[9px] font-black text-muted-foreground uppercase"
                                    >
                                      {d}
                                    </span>
                                  ),
                                )}
                              </div>

                              {/* Calendar Day Grid */}
                              <div className="grid grid-cols-7 gap-1">
                                {getDaysInMonthGrid(
                                  viewingYear,
                                  viewingMonth,
                                ).map((day, idx) => {
                                  if (!day)
                                    return (
                                      <div
                                        key={`empty-${idx}`}
                                        className="w-8 h-8"
                                      />
                                    );

                                  const isSelected =
                                    watchFechaEntrega === day.dateStr;

                                  return (
                                    <button
                                      key={day.dateStr}
                                      type="button"
                                      onClick={() => {
                                        setValue("fecha_entrega", day.dateStr);
                                        setShowEntregaPicker(false);
                                      }}
                                      className={cn(
                                        "w-8 h-8 rounded-lg flex items-center justify-center text-xs font-black transition-all cursor-pointer select-none",
                                        isSelected
                                          ? "bg-[#B7494E] text-white shadow-md"
                                          : "text-muted-foreground hover:bg-muted dark:hover:bg-white/5 hover:text-foreground dark:hover:text-white",
                                      )}
                                    >
                                      {day.dayNum}
                                    </button>
                                  );
                                })}
                              </div>
                            </motion.div>
                          </>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="monto_mensual_fijo">
                      Mantenimiento (Q)
                    </Label>
                    <div className="relative">
                      <Input
                        id="monto_mensual_fijo"
                        type="number"
                        step="0.01"
                        inputMode="decimal"
                        placeholder="Ej. 150.00"
                        {...register("monto_mensual_fijo", {
                          valueAsNumber: true,
                        })}
                        className={
                          errors.monto_mensual_fijo ? "border-destructive" : ""
                        }
                      />
                      {errors.monto_mensual_fijo && (
                        <p className="text-[10px] text-destructive mt-1">
                          {errors.monto_mensual_fijo.message as string}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="grid gap-2">
                    <Label htmlFor="mantenimiento_fecha_cobro">
                      Fecha Cobro Mant.
                    </Label>
                    <div className="relative">
                      {/* Hidden input to bind React Hook Form register */}
                      <input
                        type="hidden"
                        id="mantenimiento_fecha_cobro"
                        {...register("mantenimiento_fecha_cobro")}
                      />

                      {/* Trigger Button */}
                      <button
                        type="button"
                        onClick={() =>
                          setShowMonthYearPicker(!showMonthYearPicker)
                        }
                        className="flex h-10 w-full cursor-pointer items-center justify-between rounded-xl border border-input bg-background/50 px-3 py-2 text-left text-sm font-medium text-foreground transition-colors hover:bg-muted/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600/50"
                      >
                        <span>{getFechaCobroDisplay(watchFechaCobro)}</span>
                        <ChevronDown
                          size={16}
                          className="text-muted-foreground"
                        />
                      </button>

                      {/* Month Year Picker Calendar Dropdown */}
                      <AnimatePresence>
                        {showMonthYearPicker && (
                          <>
                            {/* Backdrop to close click outside */}
                            <div
                              className="fixed inset-0 z-40 bg-transparent"
                              onClick={() => setShowMonthYearPicker(false)}
                            />

                            <motion.div
                              className="absolute bottom-full right-0 mb-2 z-50 w-[280px] bg-white dark:bg-black border border-border dark:border-white/10 rounded-2xl shadow-2xl p-4 text-foreground dark:text-white"
                              initial={{ opacity: 0, scale: 0.95, y: 8 }}
                              animate={{ opacity: 1, scale: 1, y: 0 }}
                              exit={{ opacity: 0, scale: 0.95, y: 8 }}
                              transition={{ duration: 0.15 }}
                            >
                              {/* Header: prev year, current year, next year */}
                              <div className="flex items-center justify-between mb-4 border-b border-border dark:border-white/10 pb-2">
                                <button
                                  type="button"
                                  onClick={() => setPickerYear((y) => y - 1)}
                                  className="p-1 hover:bg-muted dark:hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
                                >
                                  <ChevronLeft
                                    size={16}
                                    className="text-muted-foreground hover:text-foreground dark:hover:text-white"
                                  />
                                </button>
                                <span className="font-black text-sm tracking-widest">
                                  {pickerYear}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setPickerYear((y) => y + 1)}
                                  className="p-1 hover:bg-muted dark:hover:bg-white/10 rounded-lg transition-colors cursor-pointer"
                                >
                                  <ChevronRight
                                    size={16}
                                    className="text-muted-foreground hover:text-foreground dark:hover:text-white"
                                  />
                                </button>
                              </div>

                              {/* 12 Months Grid */}
                              <div className="grid grid-cols-3 gap-2">
                                {[
                                  "Ene",
                                  "Feb",
                                  "Mar",
                                  "Abr",
                                  "May",
                                  "Jun",
                                  "Jul",
                                  "Ago",
                                  "Sep",
                                  "Oct",
                                  "Nov",
                                  "Dic",
                                ].map((m, idx) => {
                                  // Check if this month/year matches current selection
                                  let isSelected = false;
                                  if (watchFechaCobro) {
                                    const d = new Date(
                                      watchFechaCobro + "T00:00:00",
                                    );
                                    if (!isNaN(d.getTime())) {
                                      isSelected =
                                        d.getFullYear() === pickerYear &&
                                        d.getMonth() === idx;
                                    }
                                  }

                                  return (
                                    <button
                                      key={m}
                                      type="button"
                                      onClick={() => {
                                        const monthStr = String(
                                          idx + 1,
                                        ).padStart(2, "0");
                                        setValue(
                                          "mantenimiento_fecha_cobro",
                                          `${pickerYear}-${monthStr}-01`,
                                        );
                                        setShowMonthYearPicker(false);
                                      }}
                                      className={cn(
                                        "py-3 px-2 rounded-xl text-center text-xs font-black uppercase transition-all cursor-pointer select-none",
                                        isSelected
                                          ? "bg-[#B7494E] text-white shadow-md font-black"
                                          : "text-muted-foreground hover:bg-muted dark:hover:bg-white/5 hover:text-foreground dark:hover:text-white",
                                      )}
                                    >
                                      {m}
                                    </button>
                                  );
                                })}
                              </div>
                            </motion.div>
                          </>
                        )}
                      </AnimatePresence>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* ======================= PASO 2 ======================= */}
          <div
            className={cn(
              "space-y-8 lg:min-w-0",
              "max-lg:[grid-area:stack] max-lg:transition-opacity max-lg:duration-300 max-lg:ease-in-out",
              step === 2
                ? "max-lg:z-10 max-lg:opacity-100"
                : "max-lg:pointer-events-none max-lg:z-0 max-lg:opacity-0",
              "lg:pointer-events-auto lg:z-auto lg:opacity-100",
            )}
            aria-hidden={step !== 2}
          >
            {!isDeveloper && (
              <div className="space-y-6">
                {/* ── Sección Deducciones ── */}
                <div className="space-y-3">
                  {/* Header — clickable para expandir/colapsar todos */}
                  <button
                    type="button"
                    onClick={() => setAllDedExpanded((v) => !v)}
                    className="w-full flex items-center gap-3 border-b border-border/50 pb-2 text-left hover:opacity-80 transition-opacity"
                  >
                    <h5 className="text-[11px] font-black uppercase tracking-widest text-foreground/70">
                      Deducciones:
                    </h5>
                    {fields.length > 0 && (
                      <span className="text-[11px] font-black text-foreground/70">
                        {fields.length}
                      </span>
                    )}
                    <div className="ml-auto flex items-center gap-2">
                      <span className="text-xs font-black px-2 py-1 rounded-lg border text-destructive border-destructive/20 bg-destructive/10">
                        Total: {totalDeduccionesPct}%
                      </span>
                      {fields.length > 0 && (
                        <ChevronDown
                          size={13}
                          className={cn(
                            "text-muted-foreground/50 transition-transform duration-200",
                            allDedExpanded && "rotate-180",
                          )}
                        />
                      )}
                    </div>
                  </button>

                  {/* Lista de deducciones — acordeón */}
                  <AnimatePresence mode="popLayout">
                    {fields.length > 0 && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        className="space-y-1.5"
                      >
                        {fields
                          .map((field, index) => ({
                            ...field,
                            originalIndex: index,
                          }))
                          .sort((a, b) => {
                            const getOrderScore = (tipo: string) => {
                              const t = tipo.toLowerCase();
                              if (t === "kore") return 1;
                              if (t === "iva") return 2;
                              if (
                                t === "documentación" ||
                                t === "documentacion"
                              )
                                return 3;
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
                            return (
                              getOrderScore(a.tipo) - getOrderScore(b.tipo)
                            );
                          })
                          .map((field) => {
                            const idx = field.originalIndex;
                            const style = TIPO_STYLE[field.tipo] ||
                              TIPO_STYLE["Vendedor"] || {
                                pill: "bg-gray-500/10 text-gray-400 border-gray-500/25",
                                dot: "bg-gray-400",
                              };

                            return (
                              <DeduccionRow
                                key={field.id}
                                field={field}
                                idx={idx}
                                style={style}
                                users={users}
                                setValue={setValue}
                                register={register}
                                onRemove={() => remove(idx)}
                                forceOpen={allDedExpanded}
                              />
                            );
                          })}
                      </motion.div>
                    )}
                  </AnimatePresence>

                  {/* ── Agregar nueva deducción (Accordion) ── */}
                  <AnimatePresence initial={false}>
                    {!showAddForm ? (
                      <motion.button
                        type="button"
                        key="add-ded-toggle-btn"
                        initial={{ opacity: 0, scale: 0.98 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.98 }}
                        onClick={() => setShowAddForm(true)}
                        className="w-full flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl border border-dashed border-celeste-kore/50 text-celeste-kore hover:bg-celeste-kore/5 hover:border-celeste-kore active:scale-95 transition-all text-xs font-black uppercase tracking-widest cursor-pointer animate-none"
                      >
                        <Plus size={14} />
                        Agregar Deducción
                      </motion.button>
                    ) : (
                      <motion.div
                        key="add-ded-form-panel"
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.2, ease: "easeInOut" }}
                        className="overflow-hidden"
                      >
                        <div className="rounded-xl border border-dashed border-border/40 bg-muted/5 p-4 space-y-4">
                          <div className="flex items-center justify-between">
                            <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground">
                              Agregar Deducción
                            </p>
                            <button
                              type="button"
                              onClick={() => setShowAddForm(false)}
                              className="text-[9px] font-black uppercase tracking-widest text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                            >
                              Cancelar
                            </button>
                          </div>

                          <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
                            {/* Tipo y Porcentaje layout 80/20 */}
                            <div className="col-span-1 md:col-span-5 grid grid-cols-[1fr_100px] gap-3">
                              <div className="grid gap-1.5">
                                <Label>Tipo</Label>
                                <Select
                                  value={newDed.tipo}
                                  onValueChange={(val) => handleTipoChange(val)}
                                >
                                  <SelectTrigger className="h-10 w-full rounded-lg border-input bg-background/50 outline-none focus:ring-2 focus:ring-red-600/50">
                                    <SelectValue placeholder="Seleccione un tipo" />
                                  </SelectTrigger>
                                  <SelectContent
                                    position="popper"
                                    sideOffset={4}
                                  >
                                    {TIPOS_DEDUCCION.map((t) => (
                                      <SelectItem key={t} value={t}>
                                        {t}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </div>
                              <div className="grid gap-1.5">
                                <Label>% / Monto</Label>
                                <div className="relative">
                                  <input
                                    type="number"
                                    step="0.01"
                                    min="0"
                                    inputMode="decimal"
                                    value={newDed.porcentaje}
                                    onChange={(e) =>
                                      setNewDed((p) => ({
                                        ...p,
                                        porcentaje:
                                          e.target.value === ""
                                            ? ""
                                            : Number(e.target.value),
                                      }))
                                    }
                                    className="flex h-10 w-full rounded-lg border border-input bg-background/50 px-3 pr-7 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-red-600/50 transition-all"
                                  />
                                  <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-muted-foreground">
                                    %
                                  </span>
                                </div>
                              </div>
                            </div>
                            {/* Conditional Desc/User based on type */}
                            {newDed.tipo !== "IVA" && (
                              <>
                                <div className="col-span-1 md:col-span-3 grid gap-1.5">
                                  <Label>Descripción</Label>
                                  <textarea
                                    placeholder="Opcional..."
                                    value={newDed.descripcion}
                                    onChange={(e) =>
                                      setNewDed((p) => ({
                                        ...p,
                                        descripcion: e.target.value,
                                      }))
                                    }
                                    rows={1}
                                    className="flex min-h-[40px] w-full rounded-lg border border-input bg-background/50 px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-red-600/50 transition-all resize-y"
                                  />
                                </div>
                                <div
                                  className="col-span-1 md:col-span-2 grid gap-1.5 relative"
                                  ref={userAutocompleteRef}
                                >
                                  <Label>Asignar a</Label>
                                  <Input
                                    type="text"
                                    placeholder="Buscar usuario..."
                                    value={userSearchQuery}
                                    autoComplete="off"
                                    onFocus={() => {
                                      if (
                                        userSearchQuery.length >= 1 &&
                                        !justSelectedUser
                                      ) {
                                        setShowUserSuggestions(true);
                                      }
                                    }}
                                    onChange={(e) => {
                                      const val = e.target.value;
                                      setUserSearchQuery(val);
                                      setJustSelectedUser(false);
                                      setShowUserSuggestions(val.length >= 1);
                                      if (val.trim() === "") {
                                        setNewDed((p) => ({
                                          ...p,
                                          usuario_id: "",
                                        }));
                                      }
                                    }}
                                  />
                                  <AnimatePresence>
                                    {showUserSuggestions &&
                                      filteredUsers.length > 0 && (
                                        <motion.ul
                                          initial={{ opacity: 0, y: -6 }}
                                          animate={{ opacity: 1, y: 0 }}
                                          exit={{ opacity: 0, y: -6 }}
                                          transition={{ duration: 0.15 }}
                                          className="absolute top-full left-0 right-0 z-50 mt-1 rounded-xl border border-border/60 bg-popover text-popover-foreground shadow-2xl shadow-black/40 overflow-hidden max-h-48 overflow-y-auto"
                                        >
                                          {filteredUsers.map((u: Profile) => (
                                            <li
                                              key={u.id}
                                              onMouseDown={() => {
                                                setJustSelectedUser(true);
                                                setNewDed((p) => ({
                                                  ...p,
                                                  usuario_id: u.id,
                                                }));
                                                setUserSearchQuery(
                                                  u.nombre || "",
                                                );
                                                setShowUserSuggestions(false);
                                                setTimeout(
                                                  () =>
                                                    setJustSelectedUser(false),
                                                  500,
                                                );
                                              }}
                                              className="flex flex-col px-3 py-2 cursor-pointer hover:bg-celeste-kore/10 transition-colors border-b border-border/30 last:border-0 group"
                                            >
                                              <span className="text-sm font-bold text-foreground group-hover:text-celeste-kore transition-colors">
                                                {u.nombre || "Sin nombre"}
                                              </span>
                                            </li>
                                          ))}
                                        </motion.ul>
                                      )}
                                  </AnimatePresence>
                                </div>
                              </>
                            )}
                          </div>

                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={handleAddDed}
                              className="flex items-center gap-2 px-4 py-2 rounded-xl border border-celeste-kore text-celeste-kore hover:bg-celeste-kore/10 bg-transparent active:scale-95 transition-all text-xs font-black uppercase tracking-widest cursor-pointer"
                            >
                              <Plus size={13} />
                              Agregar
                            </button>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            )}
          </div>
          </div>
        </form>

        {/* Form Footer */}
        <div className="mt-6 flex items-center justify-between gap-3 border-t border-border/40 pt-4 lg:justify-end">
          <div className="flex items-center gap-1.5 lg:hidden">
            {([1, 2] as const).map((formStep, index) => (
              <div key={formStep} className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setStep(formStep)}
                  aria-label={`Paso ${formStep}`}
                  aria-current={step === formStep ? "step" : undefined}
                  className={cn(
                    "flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border-2 text-[11px] font-black transition-colors",
                    step === formStep
                      ? "border-celeste-kore bg-celeste-kore text-white"
                      : "border-celeste-kore/40 bg-transparent text-celeste-kore hover:border-celeste-kore hover:bg-celeste-kore/10",
                  )}
                >
                  {formStep}
                </button>
                {index === 0 ? (
                  <span
                    className={cn(
                      "h-0.5 w-6 rounded-full transition-colors",
                      step === 2 ? "bg-celeste-kore" : "bg-celeste-kore/25",
                    )}
                  />
                ) : null}
              </div>
            ))}
          </div>

          {step === 1 && !isDeveloper ? (
            <button
              type="button"
              onClick={() => setStep(2)}
              onMouseEnter={() => setSiguienteHovered(true)}
              onMouseLeave={() => setSiguienteHovered(false)}
              className="flex shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl border border-celeste-kore bg-transparent px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-celeste-kore transition-colors hover:bg-celeste-kore/10 lg:hidden"
            >
              Siguiente
              <MorphIcon
                icon={siguienteHovered ? ArrowRight : ChevronRightLucide}
                size={14}
                strokeWidth={2}
                spring="snappy"
                className="text-current"
              />
            </button>
          ) : null}

          <button
            form="proyecto-form"
            type="submit"
            disabled={isSubmitting}
            className={cn(
              "flex shrink-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-celeste-kore bg-transparent px-4 py-2 text-[11px] font-bold uppercase tracking-wider text-celeste-kore transition-colors hover:bg-celeste-kore/10 disabled:opacity-50",
              step === 1 && !isDeveloper ? "hidden lg:flex" : "flex",
            )}
          >
              {isEditing ? "Guardar" : "Crear"}
              {isSubmitting ? (
                <Loader2 size={14} className="animate-spin" />
              ) : (
                <Save size={14} />
              )}
            </button>
        </div>
      </div>

      {isCreatingClient && (
        <CrearClienteModal
          isOpen={isCreatingClient}
          onClose={() => setIsCreatingClient(false)}
          initialName={watch("cliente_nombre") || ""}
          onSuccess={(newCliente) => {
            setJustSelectedClient(true);
            setValue("cliente_nombre", newCliente.nombre, {
              shouldValidate: true,
            });
            setValue("cliente_nit", newCliente.nit || "");
            setValue("cliente_telefono", newCliente.telefono || "");
            setValue("cliente_correo", newCliente.correo || "");
          }}
        />
      )}

      {/* MODAL QR */}
      <QRProyecto
        isOpen={!!qrProyecto}
        proyecto={qrProyecto}
        onClose={() => setQrProyecto(null)}
        onSuccess={() => {}}
      />
    </motion.div>
  );
}
