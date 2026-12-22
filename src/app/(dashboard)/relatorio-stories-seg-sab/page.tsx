"use client";

import { useEffect, useState, useMemo } from "react";
import { useStore } from "@/lib/store-context";
import { hasPermission } from "@/lib/permissions";
import { fetchStoriesSegSabAction, StorySegSabRecord } from "@/app/actions/storiesSegSab";
import { Modal } from "@/components/ui/modal";
import {
    Loader2,
    RefreshCw,
    BarChart2,
    Facebook,
    Instagram,
    ShieldAlert,
    CheckCircle2,
    XCircle,
    Search,
    Calendar as CalendarIcon,
    Users,
    Clock,
    ImageOff,
    Eye,
    ExternalLink,
} from "lucide-react";
import { cn } from "@/lib/utils";

type StatusFilter = "todos" | "concluidos" | "pendentes" | "sem_imagem";

function getWeekdayInfo(dateStr: string): { label: string; dayIndex: number | null; isSegunda: boolean; isSabado: boolean } {
    if (!dateStr || dateStr === "todos") {
        return { label: "Geral", dayIndex: null, isSegunda: false, isSabado: false };
    }
    const parts = dateStr.split("-").map(Number);
    if (parts.length !== 3 || parts.some(isNaN)) {
        return { label: dateStr, dayIndex: null, isSegunda: false, isSabado: false };
    }
    const d = new Date(parts[0], parts[1] - 1, parts[2]);
    const dayIndex = d.getDay();
    const label = d.toLocaleDateString("pt-BR", { weekday: "short" });
    return {
        label,
        dayIndex,
        isSegunda: dayIndex === 1,
        isSabado: dayIndex === 6,
    };
}

function formatTimeBR(isoOrDate?: string): string {
    if (!isoOrDate) return "";
    const parsed = new Date(isoOrDate.replace(" ", "T"));
    if (isNaN(parsed.getTime())) return "";
    return parsed.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
}

function normalizeName(s?: string | null): string {
    return String(s || "")
        .trim()
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
}

export default function RelatorioStoriesSegSabPage() {
    const { user, clients } = useStore();
    const [records, setRecords] = useState<StorySegSabRecord[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [selectedDate, setSelectedDate] = useState<string>("");
    const [searchTerm, setSearchTerm] = useState("");
    const [statusFilter, setStatusFilter] = useState<StatusFilter>("todos");
    const [previewItem, setPreviewItem] = useState<StorySegSabRecord | null>(null);

    const loadData = async (isManual = false) => {
        if (isManual) setRefreshing(true);
        else setLoading(true);

        try {
            const res = await fetchStoriesSegSabAction();
            if (!res.success) {
                throw new Error(res.error || "Erro ao buscar dados.");
            }
            const fetched = res.data || [];
            setRecords(fetched);

            if (fetched.length > 0) {
                const dates = Array.from(new Set(fetched.map((r) => r.data_postagem).filter(Boolean))).sort((a, b) =>
                    b.localeCompare(a)
                );
                if (dates.length > 0) {
                    setSelectedDate((prev) => prev || dates[0]);
                }
            }
        } catch (err: any) {
            console.error("Erro ao carregar stories Segunda e Sábado:", err);
            alert("Erro ao buscar dados do relatório: " + err.message);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    useEffect(() => {
        loadData();
    }, []);

    // Base de clientes ativos com imagem de Segunda e Sábado cadastrada
    const activeSegundaClients = useMemo(
        () =>
            clients
                .filter((c) => c.clienteAtivo !== false && Boolean((c.guideStoriesSegunda || c.guideStoriesSegSab || "").trim()))
                .sort((a, b) => a.name.localeCompare(b.name)),
        [clients]
    );

    const activeSabadoClients = useMemo(
        () =>
            clients
                .filter((c) => c.clienteAtivo !== false && Boolean((c.guideStoriesSabado || "").trim()))
                .sort((a, b) => a.name.localeCompare(b.name)),
        [clients]
    );

    // Só entram no relatório registros de clientes ativos com link no guide do dia do registro
    const eligibleRecords = useMemo(() => {
        const segunda = new Set(activeSegundaClients.map((c) => normalizeName(c.name)));
        const sabado = new Set(activeSabadoClients.map((c) => normalizeName(c.name)));
        return records.filter((r) => {
            const name = normalizeName(r.nome_empresa);
            const day = getWeekdayInfo(r.data_postagem);
            if (day.isSegunda) return segunda.has(name);
            if (day.isSabado) return sabado.has(name);
            return segunda.has(name) || sabado.has(name);
        });
    }, [records, activeSegundaClients, activeSabadoClients]);

    // Mapa de datas disponíveis para o histórico lateral
    const datesMap = useMemo(() => {
        const map: Record<string, { total: number; concluidos: number; pendentes: number; semImagem: number }> = {};
        eligibleRecords.forEach((rec) => {
            const dKey = rec.data_postagem;
            if (!dKey) return;
            if (!map[dKey]) {
                map[dKey] = { total: 0, concluidos: 0, pendentes: 0, semImagem: 0 };
            }
            map[dKey].total++;
            if (!rec.link_imagem) {
                map[dKey].semImagem++;
            } else if (rec.postado_facebook && rec.postado_instagram) {
                map[dKey].concluidos++;
            } else {
                map[dKey].pendentes++;
            }
        });
        return map;
    }, [eligibleRecords]);

    const availableDates = useMemo(() => {
        return Object.keys(datesMap).sort((a, b) => b.localeCompare(a));
    }, [datesMap]);

    // Registros filtrados pela data selecionada
    const currentRecords = useMemo(() => {
        const list =
            !selectedDate || selectedDate === "todos"
                ? eligibleRecords
                : eligibleRecords.filter((r) => r.data_postagem === selectedDate);
        return [...list].sort((a, b) => a.nome_empresa.localeCompare(b.nome_empresa));
    }, [eligibleRecords, selectedDate]);

    const selectedDayInfo = useMemo(() => getWeekdayInfo(selectedDate), [selectedDate]);

    // Clientes ativos esperados para a data selecionada (Segunda = 40, Sábado = 40, Geral = união)
    const configuredClients = useMemo(() => {
        if (selectedDayInfo.isSegunda) return activeSegundaClients;
        if (selectedDayInfo.isSabado) return activeSabadoClients;
        const byId = new Map<string, (typeof clients)[number]>();
        [...activeSegundaClients, ...activeSabadoClients].forEach((c) => byId.set(c.id, c));
        return Array.from(byId.values()).sort((a, b) => a.name.localeCompare(b.name));
    }, [activeSegundaClients, activeSabadoClients, selectedDayInfo]);

    const dashboardMetrics = useMemo(() => {
        const recordByNorm = new Map<string, StorySegSabRecord[]>();
        currentRecords.forEach((r) => {
            const norm = normalizeName(r.nome_empresa);
            if (!recordByNorm.has(norm)) recordByNorm.set(norm, []);
            recordByNorm.get(norm)!.push(r);
        });

        let clientesConcluidos = 0;
        let clientesComPendencia = 0;
        let clientesSemRegistro = 0;
        const missingClients: typeof configuredClients = [];
        const failedOrPartialClients: { client: (typeof configuredClients)[number]; fb: boolean; ig: boolean; hasImage: boolean }[] = [];

        configuredClients.forEach((c) => {
            const matchedList = recordByNorm.get(normalizeName(c.name));
            if (!matchedList || matchedList.length === 0) {
                clientesSemRegistro++;
                missingClients.push(c);
                return;
            }
            const hasFullOk = matchedList.some((r) => r.postado_facebook && r.postado_instagram);
            if (hasFullOk) {
                clientesConcluidos++;
            } else {
                clientesComPendencia++;
                const latest = matchedList[0];
                failedOrPartialClients.push({
                    client: c,
                    fb: matchedList.some((r) => r.postado_facebook),
                    ig: matchedList.some((r) => r.postado_instagram),
                    hasImage: matchedList.some((r) => Boolean(r.link_imagem)) || Boolean(latest?.link_imagem),
                });
            }
        });

        let fbPostados = 0;
        let igPostados = 0;
        let registrosConcluidos = 0;
        let registrosPendentesComImagem = 0;
        let registrosSemImagem = 0;

        currentRecords.forEach((r) => {
            if (r.postado_facebook) fbPostados++;
            if (r.postado_instagram) igPostados++;
            if (!r.link_imagem) {
                registrosSemImagem++;
            } else if (r.postado_facebook && r.postado_instagram) {
                registrosConcluidos++;
            } else {
                registrosPendentesComImagem++;
            }
        });

        const totalConfigurados = configuredClients.length;
        const faltandoDaBase = clientesSemRegistro + clientesComPendencia;
        const percentualConcluidos =
            totalConfigurados > 0 ? Math.round((clientesConcluidos / totalConfigurados) * 100) : 0;

        return {
            totalSegundaAtivos: activeSegundaClients.length,
            totalSabadoAtivos: activeSabadoClients.length,
            totalConfigurados,
            clientesConcluidos,
            clientesComPendencia,
            clientesSemRegistro,
            faltandoDaBase,
            percentualConcluidos,
            missingClients,
            failedOrPartialClients,
            fbPostados,
            igPostados,
            registrosConcluidos,
            registrosPendentesComImagem,
            registrosSemImagem,
            totalPendentesGeral:
                selectedDate !== "todos"
                    ? faltandoDaBase
                    : registrosPendentesComImagem,
        };
    }, [configuredClients, activeSegundaClients.length, activeSabadoClients.length, currentRecords, selectedDate]);

    const filteredRecords = useMemo(() => {
        const q = searchTerm.trim().toLowerCase();
        return currentRecords.filter((rec) => {
            if (q && !rec.nome_empresa.toLowerCase().includes(q)) return false;

            const isNoImage = !rec.link_imagem;
            const isComplete = !isNoImage && rec.postado_facebook && rec.postado_instagram;
            const isPendingWithImage = !isNoImage && (!rec.postado_facebook || !rec.postado_instagram);

            if (statusFilter === "concluidos") return isComplete;
            if (statusFilter === "pendentes") return isPendingWithImage;
            if (statusFilter === "sem_imagem") return isNoImage;
            return true;
        });
    }, [currentRecords, searchTerm, statusFilter]);

    const filteredMissingClients = useMemo(() => {
        if (selectedDate === "todos") return [];
        if (statusFilter === "concluidos" || statusFilter === "sem_imagem") return [];
        const q = searchTerm.trim().toLowerCase();
        return dashboardMetrics.missingClients.filter((c) => !q || c.name.toLowerCase().includes(q));
    }, [dashboardMetrics.missingClients, searchTerm, statusFilter, selectedDate]);

    if (!user || !hasPermission(user, "relatorio_stories_seg_sab")) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-4">
                <ShieldAlert className="w-16 h-16 text-light-error mb-4" />
                <h1 className="font-headline text-headline-lg text-light-on-surface mb-2">Acesso Restrito</h1>
                <p className="text-light-on-surface-variant max-w-md text-body-md">
                    Você não possui permissão para visualizar o Relatório de Stories (Segunda e Sábado). Solicite acesso a um administrador.
                </p>
            </div>
        );
    }

    const dayContextLabel = selectedDayInfo.isSegunda
        ? "Segunda (Fachada)"
        : selectedDayInfo.isSabado
            ? "Sábado (Interna)"
            : "Segunda e Sábado";

    return (
        <div className="flex flex-col gap-gutter-lg pb-16 animate-in fade-in duration-300">
            {/* Page Header */}
            <header className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg flex flex-wrap items-center justify-between gap-gutter-md shadow-xs">
                <div className="flex items-center gap-gutter-md">
                    <div className="w-11 h-11 rounded-md bg-light-primary-soft text-light-primary flex items-center justify-center shrink-0">
                        <BarChart2 className="w-5 h-5" />
                    </div>
                    <div className="flex flex-col gap-gutter-xs">
                        <h1 className="font-headline text-headline-lg text-light-on-surface">
                            Relatório - Stories (Segunda e Sábado)
                        </h1>
                        <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
                            Acompanhe as postagens automáticas de stories de fachada (Segunda) e interna (Sábado) no Facebook e Instagram.
                        </p>
                    </div>
                </div>

                <button
                    type="button"
                    onClick={() => loadData(true)}
                    disabled={refreshing}
                    className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded-lg bg-[#0037B0] hover:bg-[#1D4ED8] text-white font-label text-label-lg transition-colors duration-state-change disabled:opacity-60"
                >
                    <RefreshCw className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`} />
                    <span>Atualizar Dados</span>
                </button>
            </header>

            {loading ? (
                <div className="flex justify-center items-center h-64">
                    <Loader2 className="w-8 h-8 animate-spin text-light-primary" />
                </div>
            ) : (
                <>
                    {/* Top KPI Dashboard Bar (4 columns) */}
                    <section aria-label="Resumo de Stories Segunda e Sábado" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md items-stretch">
                        <article className="h-full bg-light-surface border border-light-outline-variant rounded-md p-gutter-md flex flex-col justify-between gap-gutter-sm shadow-xs">
                            <header className="flex items-center justify-between gap-gutter-sm">
                                <h2 className="font-label text-label-sm text-light-on-surface-variant">
                                    Base Ativa ({dayContextLabel})
                                </h2>
                                <Users className="w-4 h-4 text-light-primary shrink-0" />
                            </header>
                            <div className="flex items-baseline justify-between gap-2">
                                <p className="font-display text-display-lg text-light-on-surface tabular-nums">
                                    {dashboardMetrics.totalConfigurados}
                                </p>
                                <span className="font-mono text-mono-sm px-2 py-0.5 rounded-full bg-light-primary-soft text-light-on-primary-soft tabular-nums">
                                    ativos
                                </span>
                            </div>
                            <div className="flex items-center gap-2 pt-1 border-t border-light-outline-variant/60 font-mono text-[11px] tabular-nums">
                                <span
                                    className={cn(
                                        "px-2 py-0.5 rounded font-semibold",
                                        selectedDayInfo.isSegunda
                                            ? "bg-[#0037B0] text-white"
                                            : "bg-light-surface-container text-light-on-surface-variant"
                                    )}
                                >
                                    Seg: {dashboardMetrics.totalSegundaAtivos}
                                </span>
                                <span
                                    className={cn(
                                        "px-2 py-0.5 rounded font-semibold",
                                        selectedDayInfo.isSabado
                                            ? "bg-[#0037B0] text-white"
                                            : "bg-light-surface-container text-light-on-surface-variant"
                                    )}
                                >
                                    Sáb: {dashboardMetrics.totalSabadoAtivos}
                                </span>
                            </div>
                        </article>

                        <article className="h-full bg-light-surface border border-light-outline-variant rounded-md p-gutter-md flex flex-col justify-between gap-gutter-sm shadow-xs">
                            <header className="flex items-center justify-between gap-gutter-sm">
                                <h2 className="font-label text-label-sm text-light-on-surface-variant">
                                    Enviados ({dayContextLabel})
                                </h2>
                                <CheckCircle2 className="w-4 h-4 text-success shrink-0" />
                            </header>
                            <div className="flex items-baseline justify-between gap-2">
                                <p className="font-display text-display-lg text-success tabular-nums">
                                    {dashboardMetrics.clientesConcluidos}
                                    <span className="text-base font-label text-light-on-surface-variant font-normal">
                                        /{dashboardMetrics.totalConfigurados}
                                    </span>
                                </p>
                                <span className="font-mono text-mono-sm px-2 py-0.5 rounded-full bg-success-container text-on-success-container tabular-nums">
                                    {dashboardMetrics.percentualConcluidos}%
                                </span>
                            </div>
                            <div className="space-y-1">
                                <div className="w-full h-1.5 rounded-full bg-light-surface-container overflow-hidden">
                                    <div
                                        className="h-full bg-success rounded-full transition-all duration-300"
                                        style={{ width: `${Math.min(100, dashboardMetrics.percentualConcluidos)}%` }}
                                    />
                                </div>
                                <p className="font-mono text-[11px] text-light-on-surface-variant tabular-nums">
                                    FB: {dashboardMetrics.fbPostados} · IG: {dashboardMetrics.igPostados} postados
                                </p>
                            </div>
                        </article>

                        <button
                            type="button"
                            onClick={() => setStatusFilter("pendentes")}
                            className="text-left h-full bg-light-surface border border-light-outline-variant hover:border-warning rounded-md p-gutter-md flex flex-col justify-between gap-gutter-sm shadow-xs transition-colors"
                        >
                            <header className="w-full flex items-center justify-between gap-gutter-sm">
                                <h2 className="font-label text-label-sm text-light-on-surface-variant">Faltando Enviar</h2>
                                <Clock className="w-4 h-4 text-warning shrink-0" />
                            </header>
                            <p className={`font-display text-display-lg tabular-nums ${dashboardMetrics.totalPendentesGeral > 0 ? "text-warning" : "text-success"}`}>
                                {dashboardMetrics.totalPendentesGeral}
                            </p>
                            <p className="text-[11px] text-light-on-surface-variant">
                                {dashboardMetrics.totalPendentesGeral === 0
                                    ? `Todos os ${dashboardMetrics.totalConfigurados} clientes de ${dayContextLabel} enviados`
                                    : `${dashboardMetrics.clientesSemRegistro} sem disparo · ${dashboardMetrics.clientesComPendencia} falhou/pend.`}
                            </p>
                        </button>

                        <button
                            type="button"
                            onClick={() => setStatusFilter("sem_imagem")}
                            className="text-left h-full bg-light-surface border border-light-outline-variant hover:border-light-primary rounded-md p-gutter-md flex flex-col justify-between gap-gutter-sm shadow-xs transition-colors"
                        >
                            <header className="w-full flex items-center justify-between gap-gutter-sm">
                                <h2 className="font-label text-label-sm text-light-on-surface-variant">Sem Imagem no Registro</h2>
                                <ImageOff className="w-4 h-4 text-light-on-surface-variant shrink-0" />
                            </header>
                            <p className="font-display text-display-lg text-light-on-surface tabular-nums">
                                {dashboardMetrics.registrosSemImagem}
                            </p>
                            <p className="text-[11px] text-light-on-surface-variant">
                                Registros no período sem arte cadastrada no cliente
                            </p>
                        </button>
                    </section>

                    {/* Faixa Resumo de Faltantes do Dia */}
                    {selectedDate && selectedDate !== "todos" && (
                        dashboardMetrics.faltandoDaBase === 0 ? (
                            <div className="bg-success-container/60 border border-emerald-300 rounded-md px-gutter-md py-3 flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2 text-on-success-container">
                                    <CheckCircle2 className="w-4 h-4 text-success shrink-0" />
                                    <span className="font-label text-label-sm">
                                        100% concluído em {selectedDate.split("-").reverse().join("/")}: todos os{" "}
                                        <strong>{dashboardMetrics.totalConfigurados} clientes ativos de {dayContextLabel}</strong>{" "}
                                        postaram no Facebook e Instagram.
                                    </span>
                                </div>
                            </div>
                        ) : (
                            <section className="bg-warning-container/40 border border-amber-300 rounded-md p-gutter-md flex flex-col gap-gutter-sm">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 text-on-warning-container">
                                        <Clock className="w-4 h-4 text-warning shrink-0" />
                                        <h2 className="font-label text-label-lg">
                                            Faltando em {selectedDate.split("-").reverse().join("/")} ({dashboardMetrics.faltandoDaBase} de {dashboardMetrics.totalConfigurados} clientes de {dayContextLabel}):
                                        </h2>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => setStatusFilter("pendentes")}
                                        className="text-xs font-semibold text-on-warning-container underline hover:opacity-80"
                                    >
                                        Filtrar só faltantes
                                    </button>
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                    {dashboardMetrics.missingClients.map((c) => (
                                        <span
                                            key={`banner-miss-${c.id}`}
                                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-light-surface border border-amber-300 text-xs font-semibold text-light-on-surface"
                                        >
                                            <span>{c.name}</span>
                                            <span className="text-[10px] font-normal text-on-warning-container">(Sem disparo)</span>
                                        </span>
                                    ))}
                                    {dashboardMetrics.failedOrPartialClients.map(({ client: c, fb, ig }) => (
                                        <span
                                            key={`banner-fail-${c.id}`}
                                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-light-surface border border-red-300 text-xs font-semibold text-light-on-surface"
                                        >
                                            <span>{c.name}</span>
                                            <span className="text-[10px] font-semibold text-light-error">
                                                ({!fb && !ig ? "Falhou FB e IG" : !fb ? "Faltou FB" : "Faltou IG"})
                                            </span>
                                        </span>
                                    ))}
                                </div>
                            </section>
                        )
                    )}

                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
                        {/* Left (8 cols): Painel de Métricas + Cards */}
                        <section aria-label="Painel de Postagens Segunda e Sábado" className="lg:col-span-8 flex flex-col gap-gutter-md">
                            {/* Section Header + Search + Filter Pills */}
                            <div className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm shadow-xs">
                                <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                                    <div className="flex flex-wrap items-center gap-gutter-sm">
                                        <h2 className="font-title text-title-md text-light-on-surface uppercase">
                                            Painel de Métricas{" "}
                                            {selectedDate && selectedDate !== "todos"
                                                ? `(${selectedDate.split("-").reverse().join("/")})`
                                                : "(Geral)"}
                                        </h2>
                                        <span className="inline-flex items-center px-gutter-sm py-0.5 rounded-full bg-light-primary-soft text-light-on-primary-soft font-label text-label-sm tabular-nums">
                                            {currentRecords.length} registro(s)
                                        </span>
                                    </div>

                                    <div className="relative min-w-[220px] flex-1 sm:flex-none">
                                        <Search className="w-4 h-4 text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                        <input
                                            type="search"
                                            placeholder="Buscar cliente..."
                                            value={searchTerm}
                                            onChange={(e) => setSearchTerm(e.target.value)}
                                            className="w-full pl-10 pr-gutter-md py-1.5 rounded-lg bg-light-surface-container-low border border-light-outline-variant text-body-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-1 focus:ring-light-primary outline-none"
                                        />
                                    </div>
                                </div>

                                <div className="flex flex-wrap items-center gap-1 bg-light-surface-container-low p-1 rounded-full border border-light-outline-variant self-start">
                                    <button
                                        type="button"
                                        onClick={() => setStatusFilter("todos")}
                                        className={cn(
                                            "px-3 py-1 rounded-full font-label text-label-sm transition-colors",
                                            statusFilter === "todos"
                                                ? "bg-[#0037B0] text-white"
                                                : "text-light-on-surface-variant hover:text-light-on-surface"
                                        )}
                                    >
                                        Todos ({currentRecords.length + (selectedDate !== "todos" ? dashboardMetrics.clientesSemRegistro : 0)})
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setStatusFilter("concluidos")}
                                        className={cn(
                                            "px-3 py-1 rounded-full font-label text-label-sm transition-colors",
                                            statusFilter === "concluidos"
                                                ? "bg-success text-white"
                                                : "text-light-on-surface-variant hover:text-light-on-surface"
                                        )}
                                    >
                                        Concluídos ({dashboardMetrics.registrosConcluidos})
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setStatusFilter("pendentes")}
                                        className={cn(
                                            "px-3 py-1 rounded-full font-label text-label-sm transition-colors",
                                            statusFilter === "pendentes"
                                                ? "bg-warning text-white"
                                                : "text-light-on-surface-variant hover:text-light-on-surface"
                                        )}
                                    >
                                        Pendentes / Falhas ({dashboardMetrics.totalPendentesGeral})
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setStatusFilter("sem_imagem")}
                                        className={cn(
                                            "px-3 py-1 rounded-full font-label text-label-sm transition-colors",
                                            statusFilter === "sem_imagem"
                                                ? "bg-slate-700 text-white"
                                                : "text-light-on-surface-variant hover:text-light-on-surface"
                                        )}
                                    >
                                        Sem Imagem ({dashboardMetrics.registrosSemImagem})
                                    </button>
                                </div>
                            </div>

                            {/* Client Cards Grid (2 columns) */}
                            {filteredRecords.length === 0 && filteredMissingClients.length === 0 ? (
                                <div className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-xl text-center text-light-on-surface-variant font-body text-body-md">
                                    Nenhum registro encontrado para este filtro/data.
                                </div>
                            ) : (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                                    {filteredRecords.map((rec) => {
                                        const isNoImage = !rec.link_imagem;
                                        const isComplete = !isNoImage && rec.postado_facebook && rec.postado_instagram;
                                        const timeStr = formatTimeBR(rec.created_at);

                                        return (
                                            <article
                                                key={rec.id}
                                                className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm shadow-xs hover:border-light-primary/60 transition-colors"
                                            >
                                                {/* Card Header */}
                                                <div className="flex items-start justify-between gap-2">
                                                    <div className="min-w-0">
                                                        <h3
                                                            className="font-title text-title-md text-light-primary uppercase truncate"
                                                            title={rec.nome_empresa}
                                                        >
                                                            {rec.nome_empresa}
                                                        </h3>
                                                        <p className="font-mono text-[11px] text-light-on-surface-variant">
                                                            {rec.data_postagem ? rec.data_postagem.split("-").reverse().join("/") : "—"}
                                                            {timeStr ? ` · ${timeStr}` : ""}
                                                        </p>
                                                    </div>

                                                    {isComplete ? (
                                                        <span className="px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-[11px] font-semibold shrink-0">
                                                            Concluído
                                                        </span>
                                                    ) : isNoImage ? (
                                                        <span className="px-2.5 py-0.5 rounded-full bg-light-surface-container text-light-on-surface-variant font-label text-[11px] font-semibold shrink-0">
                                                            Sem Imagem
                                                        </span>
                                                    ) : (
                                                        <span className="px-2.5 py-0.5 rounded-full bg-light-error-container text-light-on-error-container font-label text-[11px] font-semibold shrink-0">
                                                            Pendente
                                                        </span>
                                                    )}
                                                </div>

                                                {/* Preview + Statuses */}
                                                <div className="flex items-stretch gap-gutter-sm">
                                                    {/* Thumbnail */}
                                                    {rec.link_imagem ? (
                                                        <button
                                                            type="button"
                                                            onClick={() => setPreviewItem(rec)}
                                                            className="relative w-20 h-28 rounded-md overflow-hidden border border-light-outline-variant bg-navy-rail shrink-0 group"
                                                            title="Ampliar imagem do Story"
                                                        >
                                                            <img
                                                                src={rec.link_imagem}
                                                                alt={`Story ${rec.nome_empresa}`}
                                                                className="w-full h-full object-cover"
                                                            />
                                                            <div className="absolute inset-0 bg-navy-rail/55 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                                                <Eye className="w-5 h-5 text-white" />
                                                            </div>
                                                        </button>
                                                    ) : (
                                                        <div className="w-20 h-28 rounded-md border border-dashed border-light-outline-variant bg-light-surface-container-low shrink-0 flex flex-col items-center justify-center text-light-on-surface-variant gap-1 p-1 text-center">
                                                            <ImageOff className="w-5 h-5 opacity-60" />
                                                            <span className="text-[10px] leading-tight">Sem foto</span>
                                                        </div>
                                                    )}

                                                    {/* Social Status Rows */}
                                                    <div className="flex-1 flex flex-col justify-between gap-2 min-w-0">
                                                        <div className="bg-light-surface-container-low border border-light-outline-variant rounded px-3 py-2 flex items-center justify-between gap-2">
                                                            <span className="inline-flex items-center gap-1.5 font-label text-label-sm text-light-on-surface">
                                                                <Facebook className="w-4 h-4 text-[#1877F2]" />
                                                                <span>Facebook</span>
                                                            </span>
                                                            {rec.postado_facebook ? (
                                                                <span className="inline-flex items-center gap-1 font-label text-xs font-semibold text-on-success-container">
                                                                    <CheckCircle2 className="w-3.5 h-3.5 text-success" /> Postado
                                                                </span>
                                                            ) : (
                                                                <span className="inline-flex items-center gap-1 font-label text-xs font-semibold text-light-error">
                                                                    <XCircle className="w-3.5 h-3.5" /> {isNoImage ? "Sem foto" : "Não postado"}
                                                                </span>
                                                            )}
                                                        </div>

                                                        <div className="bg-light-surface-container-low border border-light-outline-variant rounded px-3 py-2 flex items-center justify-between gap-2">
                                                            <span className="inline-flex items-center gap-1.5 font-label text-label-sm text-light-on-surface">
                                                                <Instagram className="w-4 h-4 text-[#E4405F]" />
                                                                <span>Instagram</span>
                                                            </span>
                                                            {rec.postado_instagram ? (
                                                                <span className="inline-flex items-center gap-1 font-label text-xs font-semibold text-on-success-container">
                                                                    <CheckCircle2 className="w-3.5 h-3.5 text-success" /> Postado
                                                                </span>
                                                            ) : (
                                                                <span className="inline-flex items-center gap-1 font-label text-xs font-semibold text-light-error">
                                                                    <XCircle className="w-3.5 h-3.5" /> {isNoImage ? "Sem foto" : "Não postado"}
                                                                </span>
                                                            )}
                                                        </div>

                                                        {rec.link_imagem && (
                                                            <button
                                                                type="button"
                                                                onClick={() => setPreviewItem(rec)}
                                                                className="text-left text-[11px] font-semibold text-light-primary hover:underline inline-flex items-center gap-1"
                                                            >
                                                                <Eye className="w-3.5 h-3.5" />
                                                                <span>Visualizar arte do story</span>
                                                            </button>
                                                        )}
                                                    </div>
                                                </div>
                                            </article>
                                        );
                                    })}

                                    {/* Clientes ativos configurados para este dia sem disparo registrado */}
                                    {filteredMissingClients.map((client) => (
                                        <article
                                            key={`missing-${client.id}`}
                                            className="bg-warning-container/30 border border-amber-300 rounded-md p-gutter-md flex flex-col justify-between gap-gutter-sm"
                                        >
                                            <div className="flex items-start justify-between gap-2">
                                                <h3 className="font-title text-title-md text-light-on-surface uppercase truncate">
                                                    {client.name}
                                                </h3>
                                                <span className="px-2.5 py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-[11px] font-semibold shrink-0">
                                                    Sem disparo
                                                </span>
                                            </div>
                                            <p className="font-body text-body-sm text-on-warning-container">
                                                Cliente ativo com imagem configurada para {dayContextLabel.toLowerCase()}, mas sem registro de disparo nesta data.
                                            </p>
                                        </article>
                                    ))}
                                </div>
                            )}
                        </section>

                        {/* Right (4 cols): Filtrar Histórico por Data */}
                        <aside
                            aria-label="Filtrar Histórico por Data"
                            className="lg:col-span-4 bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md shadow-xs"
                        >
                            <div className="flex items-center gap-gutter-xs">
                                <CalendarIcon className="w-4 h-4 text-light-primary" />
                                <h2 className="font-title text-title-md text-light-on-surface">Filtrar Histórico por Data</h2>
                            </div>

                            <label className="flex flex-col gap-gutter-xs">
                                <span className="font-label text-label-sm text-light-on-surface-variant">Ir para data</span>
                                <input
                                    type="date"
                                    value={selectedDate === "todos" ? "" : selectedDate}
                                    onChange={(e) => setSelectedDate(e.target.value || "todos")}
                                    className="px-gutter-md py-gutter-sm rounded-lg bg-light-surface-container-low border border-light-outline-variant font-mono text-mono-sm text-light-on-surface tabular-nums focus:border-light-primary focus:ring-1 focus:ring-light-primary outline-none cursor-pointer"
                                />
                            </label>

                            <div className="flex flex-col gap-gutter-sm max-h-[600px] overflow-y-auto pr-1">
                                <button
                                    type="button"
                                    onClick={() => setSelectedDate("todos")}
                                    className={cn(
                                        "w-full text-left p-gutter-md rounded-md flex items-center justify-between transition-colors duration-state-change",
                                        selectedDate === "todos"
                                            ? "bg-light-primary-container text-light-on-primary-container shadow-sm"
                                            : "bg-light-surface-container-low border border-light-outline-variant hover:border-light-primary"
                                    )}
                                >
                                    <div className="flex flex-col">
                                        <span
                                            className={cn(
                                                "font-label text-[11px] uppercase",
                                                selectedDate === "todos"
                                                    ? "text-light-on-primary-container/85"
                                                    : "text-light-on-surface-variant"
                                            )}
                                        >
                                            Período
                                        </span>
                                        <span className="font-title text-title-md">Todos os Dias</span>
                                    </div>
                                    <span className="font-mono text-mono-sm tabular-nums">
                                        {eligibleRecords.length} reg.
                                    </span>
                                </button>

                                {availableDates.map((dStr) => {
                                    const isSelected = selectedDate === dStr;
                                    const stats = datesMap[dStr];
                                    const info = getWeekdayInfo(dStr);
                                    const [, mes, dia] = dStr.split("-");

                                    return (
                                        <button
                                            key={dStr}
                                            type="button"
                                            onClick={() => setSelectedDate(dStr)}
                                            className={cn(
                                                "w-full text-left p-gutter-md rounded-md flex items-center justify-between transition-colors duration-state-change",
                                                isSelected
                                                    ? "bg-light-primary-container text-light-on-primary-container shadow-sm"
                                                    : "bg-light-surface-container-low border border-light-outline-variant hover:border-light-primary"
                                            )}
                                        >
                                            <div className="flex flex-col">
                                                <span
                                                    className={cn(
                                                        "font-label text-label-sm uppercase",
                                                        isSelected
                                                            ? "text-light-on-primary-container/90"
                                                            : "text-light-on-surface-variant"
                                                    )}
                                                >
                                                    {info.label}
                                                </span>
                                                <span
                                                    className={cn(
                                                        "font-headline text-headline-md tabular-nums",
                                                        isSelected ? "text-light-on-primary-container" : "text-light-on-surface"
                                                    )}
                                                >
                                                    {dia}/{mes}
                                                </span>
                                            </div>

                                            <div className="flex flex-col items-end gap-1">
                                                <span
                                                    className={cn(
                                                        "font-label text-label-sm px-gutter-sm py-0.5 rounded-full tabular-nums",
                                                        isSelected
                                                            ? "bg-navy-rail text-light-on-primary"
                                                            : "bg-light-surface-container text-light-on-surface"
                                                    )}
                                                >
                                                    {stats.total}
                                                </span>
                                                <div className="flex items-center gap-2 font-label text-[11px] tabular-nums">
                                                    <span className={isSelected ? "text-light-on-primary-container" : "text-on-success-container"}>
                                                        {stats.concluidos} ok
                                                    </span>
                                                    {stats.pendentes > 0 && (
                                                        <span className={isSelected ? "text-light-error-container" : "text-light-error"}>
                                                            {stats.pendentes} pend
                                                        </span>
                                                    )}
                                                    {stats.semImagem > 0 && (
                                                        <span className={isSelected ? "text-light-on-primary-container/80" : "text-light-on-surface-variant"}>
                                                            {stats.semImagem} s/ foto
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                        </aside>
                    </div>
                </>
            )}

            {/* Image Preview Modal */}
            <Modal
                theme="light"
                isOpen={!!previewItem}
                onClose={() => setPreviewItem(null)}
                title={previewItem ? `${previewItem.nome_empresa} — Story (${previewItem.data_postagem.split("-").reverse().join("/")})` : "Visualizar Story"}
                className="max-w-lg"
            >
                {previewItem && (
                    <div className="flex flex-col items-center gap-4">
                        <div className="w-full rounded-lg border border-light-outline-variant bg-light-surface-container-low p-2 flex items-center justify-center">
                            {previewItem.link_imagem && (
                                <img
                                    src={previewItem.link_imagem}
                                    alt={`Story ${previewItem.nome_empresa}`}
                                    className="max-h-[65vh] w-auto rounded object-contain"
                                />
                            )}
                        </div>
                        <div className="w-full flex items-center justify-between gap-2 pt-2 border-t border-light-outline-variant">
                            {previewItem.link_imagem ? (
                                <a
                                    href={previewItem.link_imagem}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-light-primary hover:underline"
                                >
                                    <ExternalLink className="w-3.5 h-3.5" />
                                    <span>Abrir imagem original</span>
                                </a>
                            ) : (
                                <span />
                            )}
                            <button
                                type="button"
                                onClick={() => setPreviewItem(null)}
                                className="px-4 py-2 rounded-lg bg-[#0037B0] hover:bg-[#1D4ED8] text-white font-label text-label-sm transition-colors"
                            >
                                Fechar
                            </button>
                        </div>
                    </div>
                )}
            </Modal>
        </div>
    );
}
