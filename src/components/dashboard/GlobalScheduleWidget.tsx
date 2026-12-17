'use client';

import { useState, useEffect, useMemo } from "react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Loader2, Calendar, CheckCircle2, Clock, XCircle, AlertTriangle, ChevronLeft, ChevronRight, Filter, X, RefreshCw } from "lucide-react";
import { fetchGlobalScheduledPostsAction } from "@/app/actions/scheduler";
import { Card } from "@/components/ui/card";

interface GlobalScheduledPost {
    id: string;
    veiculo_gerado: string;
    formato: string;
    data_agendamento: string;
    nome_empresa: string;
    publicado: boolean;
    publicado_instagram: boolean;
}

function getTodayBrazil(): string {
    const now = new Date();
    const brazil = new Date(now.toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }));
    const yyyy = brazil.getFullYear();
    const mm = String(brazil.getMonth() + 1).padStart(2, '0');
    const dd = String(brazil.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
}

function addDays(dateStr: string, days: number): string {
    const d = new Date(`${dateStr}T12:00:00`);
    d.setDate(d.getDate() + days);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
}

export default function GlobalScheduleWidget({ isSold = false }: { isSold?: boolean }) {
    const [selectedDate, setSelectedDate] = useState<string>(getTodayBrazil());
    const [posts, setPosts] = useState<GlobalScheduledPost[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [clientFilter, setClientFilter] = useState<string>("ALL");
    const [statusFilter, setStatusFilter] = useState<"ALL" | "FAILED" | "POSTED" | "PENDING">("ALL");

    const fetchPosts = async (date: string, isRefresh = false) => {
        if (isRefresh) setRefreshing(true);
        else setLoading(true);
        try {
            const result = await fetchGlobalScheduledPostsAction(date);
            if (result.success && result.data) {
                // Group by date+vehicle+company to deduplicate carousel images
                const groups: Record<string, GlobalScheduledPost> = {};
                result.data.forEach((img: any) => {
                    const isSoldFormat = img.formato && img.formato.toUpperCase().startsWith("VENDIDO ");
                    
                    // Filter based on the dashboard context (only if isSold is explicitly passed or keep both)
                    if (isSold !== undefined && (isSold ? !isSoldFormat : isSoldFormat)) {
                        // Keep all posts in global schedule so the operator sees the full daily agenda
                    }

                    const vehicle = img.veiculo_gerado || "Sem Veículo";
                    const key = `${img.data_agendamento}-${vehicle}-${img.nome_empresa}`;
                    if (!groups[key]) {
                        groups[key] = {
                            id: key,
                            veiculo_gerado: vehicle,
                            formato: img.formato,
                            data_agendamento: img.data_agendamento,
                            nome_empresa: img.nome_empresa,
                            publicado: img.publicado || false,
                            publicado_instagram: img.publicado_instagram || false,
                        };
                    }
                });
                const sorted = Object.values(groups).sort(
                    (a, b) => new Date(a.data_agendamento).getTime() - new Date(b.data_agendamento).getTime()
                );
                setPosts(sorted);
            } else {
                setPosts([]);
            }
        } catch (error) {
            console.error("Error fetching global schedule:", error);
            setPosts([]);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    useEffect(() => {
        setClientFilter("ALL");
        fetchPosts(selectedDate);
    }, [selectedDate]);

    const today = getTodayBrazil();

    const formattedSelectedDate = format(new Date(`${selectedDate}T12:00:00`), "EEEE, dd 'de' MMMM", { locale: ptBR });
    const isToday = selectedDate === today;

    const getPostStatus = (post: GlobalScheduledPost): "POSTED" | "FAILED" | "PENDING" => {
        const isBothPosted = post.publicado && post.publicado_instagram;
        if (isBothPosted) return "POSTED";
        const isPast = new Date(post.data_agendamento) < new Date();
        return isPast ? "FAILED" : "PENDING";
    };

    const availableClients = useMemo(() => {
        const counts = new Map<string, number>();
        posts.forEach(p => {
            const name = p.nome_empresa || "Sem Cliente";
            counts.set(name, (counts.get(name) || 0) + 1);
        });
        return Array.from(counts.entries())
            .sort((a, b) => a[0].localeCompare(b[0]))
            .map(([name, count]) => ({ name, count }));
    }, [posts]);

    const postsAfterClientFilter = useMemo(() => {
        if (clientFilter === "ALL") return posts;
        return posts.filter(p => (p.nome_empresa || "Sem Cliente") === clientFilter);
    }, [posts, clientFilter]);

    const statusCounts = useMemo(() => {
        let posted = 0;
        let failed = 0;
        let pending = 0;
        postsAfterClientFilter.forEach(p => {
            const st = getPostStatus(p);
            if (st === "POSTED") posted++;
            else if (st === "FAILED") failed++;
            else pending++;
        });
        return { all: postsAfterClientFilter.length, posted, failed, pending };
    }, [postsAfterClientFilter]);

    const filteredPosts = useMemo(() => {
        if (statusFilter === "ALL") return postsAfterClientFilter;
        return postsAfterClientFilter.filter(p => getPostStatus(p) === statusFilter);
    }, [postsAfterClientFilter, statusFilter]);

    const totalPosts = postsAfterClientFilter.length;
    const postedFace = postsAfterClientFilter.filter(p => p.publicado).length;
    const postedInsta = postsAfterClientFilter.filter(p => p.publicado_instagram).length;

    return (
        <section className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md shadow-xs">
            {/* Header */}
            <div className="flex items-center justify-between gap-2 shrink-0">
                <h3 className="font-headline text-headline-md text-light-on-surface flex items-center gap-2">
                    <Calendar className="w-5 h-5 text-light-primary" />
                    <span>Cronograma Global</span>
                </h3>
                <div className="flex items-center gap-2">
                    {isToday && (
                        <span className="text-xs bg-light-primary-soft text-light-on-primary-soft border border-light-secondary-container rounded-full px-2.5 py-0.5 font-semibold">
                            HOJE
                        </span>
                    )}
                    <button
                        type="button"
                        onClick={() => fetchPosts(selectedDate, true)}
                        disabled={loading || refreshing}
                        title="Recarregar status das postagens"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0037B0] hover:bg-[#1D4ED8] text-white text-xs font-bold shadow-xs transition-colors disabled:opacity-60"
                    >
                        <RefreshCw className={`w-3.5 h-3.5 ${refreshing || loading ? "animate-spin" : ""}`} />
                        <span>{refreshing ? "Atualizando..." : "Atualizar"}</span>
                    </button>
                </div>
            </div>

            {/* Date Navigation */}
            <div className="flex items-center justify-between bg-light-surface-container-low border border-light-outline-variant rounded-lg p-2">
                <button
                    type="button"
                    onClick={() => setSelectedDate(d => addDays(d, -1))}
                    className="p-1.5 rounded-lg hover:bg-light-surface-container text-light-on-surface-variant hover:text-light-on-surface transition-colors"
                >
                    <ChevronLeft className="w-4 h-4" />
                </button>
                <div className="flex flex-col items-center">
                    <input
                        type="date"
                        value={selectedDate}
                        onChange={e => setSelectedDate(e.target.value)}
                        className="bg-transparent text-light-on-surface font-mono text-sm font-semibold text-center border-none outline-none cursor-pointer"
                    />
                    <p className="text-xs text-light-on-surface-variant capitalize">{formattedSelectedDate}</p>
                </div>
                <button
                    type="button"
                    onClick={() => setSelectedDate(d => addDays(d, 1))}
                    className="p-1.5 rounded-lg hover:bg-light-surface-container text-light-on-surface-variant hover:text-light-on-surface transition-colors"
                >
                    <ChevronRight className="w-4 h-4" />
                </button>
            </div>

            {/* Stats bar */}
            {!loading && totalPosts > 0 && (
                <div className="grid grid-cols-3 gap-gutter-sm text-center">
                    <div className="bg-light-surface-container-low border border-light-outline-variant rounded-md p-gutter-sm">
                        <p className="text-[10px] text-light-on-surface-variant uppercase font-bold">Total</p>
                        <p className="font-display text-2xl text-light-on-surface tabular-nums">{totalPosts}</p>
                    </div>
                    <div className="bg-success-container/60 border border-emerald-200 rounded-md p-gutter-sm">
                        <p className="text-[10px] text-on-success-container uppercase font-bold">Face</p>
                        <p className="font-display text-2xl text-on-success-container tabular-nums">{postedFace}</p>
                    </div>
                    <div className="bg-success-container/60 border border-emerald-200 rounded-md p-gutter-sm">
                        <p className="text-[10px] text-on-success-container uppercase font-bold">Insta</p>
                        <p className="font-display text-2xl text-on-success-container tabular-nums">{postedInsta}</p>
                    </div>
                </div>
            )}

            {/* Filters Bar (Client + Status) */}
            {!loading && posts.length > 0 && (
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-light-surface-container-low border border-light-outline-variant rounded-lg p-3">
                    {/* Client Filter */}
                    <div className="flex items-center gap-2 min-w-0 lg:w-72">
                        <Filter className="w-4 h-4 text-light-primary shrink-0" />
                        <select
                            value={clientFilter}
                            onChange={(e) => setClientFilter(e.target.value)}
                            className="w-full rounded border border-light-outline-variant bg-light-surface h-9 px-2.5 text-xs font-semibold text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary outline-none"
                        >
                            <option value="ALL">Todos os clientes do dia ({posts.length})</option>
                            {availableClients.map(c => (
                                <option key={c.name} value={c.name}>
                                    {c.name} ({c.count})
                                </option>
                            ))}
                        </select>
                        {clientFilter !== "ALL" && (
                            <button
                                type="button"
                                onClick={() => setClientFilter("ALL")}
                                title="Limpar filtro de cliente"
                                className="p-1.5 rounded border border-light-outline-variant bg-light-surface text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-container transition-colors shrink-0"
                            >
                                <X className="w-3.5 h-3.5" />
                            </button>
                        )}
                    </div>

                    {/* Status Filter Pills */}
                    <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrar por status da postagem">
                        <button
                            type="button"
                            onClick={() => setStatusFilter("ALL")}
                            className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors ${
                                statusFilter === "ALL"
                                    ? "bg-[#0037B0] text-white shadow-xs"
                                    : "bg-light-surface border border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container"
                            }`}
                        >
                            Todos ({statusCounts.all})
                        </button>
                        <button
                            type="button"
                            onClick={() => setStatusFilter("FAILED")}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition-colors ${
                                statusFilter === "FAILED"
                                    ? "bg-red-600 text-white shadow-xs"
                                    : statusCounts.failed > 0
                                    ? "bg-red-50 border border-red-300 text-red-700 hover:bg-red-100"
                                    : "bg-light-surface border border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container"
                            }`}
                        >
                            <AlertTriangle className="w-3.5 h-3.5" />
                            <span>Não postou / Falhou ({statusCounts.failed})</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setStatusFilter("POSTED")}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition-colors ${
                                statusFilter === "POSTED"
                                    ? "bg-emerald-600 text-white shadow-xs"
                                    : "bg-light-surface border border-light-outline-variant text-emerald-700 hover:bg-emerald-50"
                            }`}
                        >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Postados ({statusCounts.posted})</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setStatusFilter("PENDING")}
                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold transition-colors ${
                                statusFilter === "PENDING"
                                    ? "bg-blue-600 text-white shadow-xs"
                                    : "bg-light-surface border border-light-outline-variant text-blue-700 hover:bg-blue-50"
                            }`}
                        >
                            <Clock className="w-3.5 h-3.5" />
                            <span>Pendentes ({statusCounts.pending})</span>
                        </button>
                    </div>
                </div>
            )}

            {/* Legend */}
            <div className="flex flex-wrap items-center gap-x-5 gap-y-2 bg-light-surface-container-low border border-light-outline-variant rounded-lg px-3.5 py-2 text-xs text-light-on-surface-variant">
                <span className="font-bold text-light-on-surface uppercase text-[10px] tracking-wider">Legenda:</span>
                <div className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-sm bg-emerald-100 border border-emerald-400 inline-block shrink-0" />
                    <span><strong className="text-light-on-surface">Verde:</strong> Postado nas 2 redes (Face + Insta)</span>
                </div>
                <div className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-sm bg-blue-400 border border-blue-600 inline-block shrink-0" />
                    <span><strong className="text-light-on-surface">Azul:</strong> Pendente / Agendado (horário futuro)</span>
                </div>
                <div className="flex items-center gap-1.5">
                    <span className="w-3 h-3 rounded-sm bg-red-600 border border-red-700 inline-block shrink-0" />
                    <span><strong className="text-light-on-surface">Vermelho:</strong> Atenção — Passou do horário (falhou em 1 ou nas 2 redes)</span>
                </div>
            </div>

            {/* List */}
            {loading ? (
                <div className="flex-1 flex justify-center items-center py-12">
                    <Loader2 className="w-6 h-6 animate-spin text-light-primary" />
                </div>
            ) : posts.length === 0 ? (
                <div className="flex-1 flex justify-center items-center py-12 text-light-on-surface-variant text-sm">
                    Nenhuma postagem agendada para este dia.
                </div>
            ) : filteredPosts.length === 0 ? (
                <div className="flex-1 flex flex-col justify-center items-center gap-2 py-12 text-light-on-surface-variant text-sm">
                    <p>Nenhuma postagem encontrada com os filtros selecionados.</p>
                    <button
                        type="button"
                        onClick={() => {
                            setClientFilter("ALL");
                            setStatusFilter("ALL");
                        }}
                        className="text-xs font-bold text-light-primary hover:underline"
                    >
                        Limpar filtros
                    </button>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-gutter-sm max-h-[560px] overflow-y-auto pr-1 custom-scrollbar">
                    {filteredPosts.map((post) => {
                        const scheduledDate = new Date(post.data_agendamento);
                        const now = new Date();
                        const isPast = scheduledDate < now;
                        const isBothPosted = post.publicado && post.publicado_instagram;
                        const isAlert = isPast && !isBothPosted;
                        const isPending = !isBothPosted && !isAlert;

                        return (
                            <div
                                key={post.id}
                                className={`p-3.5 rounded-lg border transition-colors ${
                                    isBothPosted
                                        ? 'bg-success-container/35 border-emerald-300'
                                        : isAlert
                                        ? 'bg-red-600 border-red-700 text-white shadow-sm'
                                        : 'bg-blue-300/80 border-blue-500 shadow-xs'
                                }`}
                            >
                                <div className="flex justify-between items-start mb-2">
                                    <div className="flex-1 min-w-0 mr-3">
                                        <div className="flex items-center gap-1.5">
                                            {isAlert && (
                                                <AlertTriangle className="w-4 h-4 text-white shrink-0" aria-label="Atenção: falha na postagem" />
                                            )}
                                            <p className={`text-xs font-bold truncate ${isAlert ? 'text-white' : isPending ? 'text-blue-950' : 'text-light-primary'}`}>
                                                {post.nome_empresa}
                                            </p>
                                        </div>
                                        <p
                                            className={`text-sm font-bold truncate ${isAlert ? 'text-white' : isPending ? 'text-slate-950' : 'text-light-on-surface'}`}
                                            title={post.veiculo_gerado}
                                        >
                                            {post.veiculo_gerado}
                                        </p>
                                        <p className={`text-[11px] mt-0.5 ${isAlert ? 'text-white/85' : isPending ? 'text-blue-900 font-medium' : 'text-light-on-surface-variant'}`}>
                                            {post.formato}
                                        </p>
                                    </div>
                                    <div className="text-right shrink-0">
                                        <span
                                            className={`font-mono text-xs font-bold px-2 py-0.5 rounded inline-flex items-center gap-1 ${
                                                isAlert
                                                    ? 'bg-white/20 text-white border border-white/30'
                                                    : isPending
                                                    ? 'bg-blue-700 text-white shadow-xs'
                                                    : 'bg-light-surface-container text-light-on-surface-variant'
                                            }`}
                                        >
                                            {format(scheduledDate, "HH:mm")}
                                        </span>
                                    </div>
                                </div>

                                <div className="flex gap-2 mt-2">
                                    <div
                                        className={`flex-1 rounded py-1 px-2 flex justify-between items-center border ${
                                            isAlert
                                                ? 'bg-white/15 border-white/30'
                                                : isPending
                                                ? 'bg-white border-blue-400'
                                                : 'bg-light-surface border-light-outline-variant'
                                        }`}
                                    >
                                        <span className={`text-[10px] font-bold ${isAlert ? 'text-white' : isPending ? 'text-blue-950' : 'text-light-on-surface-variant'}`}>FACE</span>
                                        {post.publicado
                                            ? <CheckCircle2 className={`w-3.5 h-3.5 ${isAlert ? 'text-white' : 'text-success'}`} />
                                            : isPast
                                            ? <XCircle className={`w-3.5 h-3.5 ${isAlert ? 'text-white' : 'text-light-error'}`} />
                                            : <Clock className="w-3.5 h-3.5 text-blue-700" />
                                        }
                                    </div>
                                    <div
                                        className={`flex-1 rounded py-1 px-2 flex justify-between items-center border ${
                                            isAlert
                                                ? 'bg-white/15 border-white/30'
                                                : isPending
                                                ? 'bg-white border-blue-400'
                                                : 'bg-light-surface border-light-outline-variant'
                                        }`}
                                    >
                                        <span className={`text-[10px] font-bold ${isAlert ? 'text-white' : isPending ? 'text-blue-950' : 'text-light-on-surface-variant'}`}>INSTA</span>
                                        {post.publicado_instagram
                                            ? <CheckCircle2 className={`w-3.5 h-3.5 ${isAlert ? 'text-white' : 'text-success'}`} />
                                            : isPast
                                            ? <XCircle className={`w-3.5 h-3.5 ${isAlert ? 'text-white' : 'text-light-error'}`} />
                                            : <Clock className="w-3.5 h-3.5 text-blue-700" />
                                        }
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </section>
    );
}
