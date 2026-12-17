"use client";

import { useEffect, useState, useMemo } from "react";
import { useStore } from "@/lib/store-context";
import { hasPermission } from "@/lib/permissions";
import { supabase } from "@/lib/supabase";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Loader2, RefreshCw, BarChart2, Eye, Play, Facebook, Instagram, ShieldAlert, CheckCircle2, XCircle, Search, Calendar as CalendarIcon, Users, Clock, Layers } from "lucide-react";
import { cn } from "@/lib/utils";

interface StoryPost {
    id: number;
    created_at: string;
    nome_cliente: string;
    nome_veiculo: string;
    id_tarefa: string;
    url_imagem: string;
    postado: boolean;
    rede_social: "FACEBOOK" | "INSTAGRAM" | string;
}

interface ClientSummary {
    nome_cliente: string;
    totalVeiculos: number;
    postadoFace: number;
    naoPostadoFace: number;
    postadoInsta: number;
    naoPostadoInsta: number;
}

export default function ControleStoriesPage() {
    const { user, clients } = useStore();
    const [posts, setPosts] = useState<StoryPost[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [selectedDate, setSelectedDate] = useState<string>(""); // YYYY-MM-DD ou "todos"
    const [searchTerm, setSearchTerm] = useState("");
    const [clientSearchTerm, setClientSearchTerm] = useState("");
    const [clientStatusFilter, setClientStatusFilter] = useState<"todos" | "concluidos" | "pendentes">("todos");
    const [selectedClientFilter, setSelectedClientFilter] = useState("");

    const fetchStoriesData = async (isManual = false) => {
        if (isManual) setRefreshing(true);
        else setLoading(true);

        try {
            const { data, error } = await supabase
                .from("design_online_stories_veiculos")
                .select("*")
                .order("created_at", { ascending: false })
                .range(0, 5000);

            if (error) throw error;
            const fetchedPosts = (data || []) as StoryPost[];
            setPosts(fetchedPosts);

            // Se ainda não tiver data selecionada, seleciona a data mais recente disponível
            if (fetchedPosts.length > 0) {
                const datesWithData = Array.from(new Set(
                    fetchedPosts
                        .map(p => p.created_at ? p.created_at.split("T")[0] : "")
                        .filter(Boolean)
                )).sort((a, b) => b.localeCompare(a));

                if (datesWithData.length > 0) {
                    setSelectedDate(prev => prev || datesWithData[0]);
                }
            }
        } catch (err: any) {
            console.error("Erro ao carregar dados do design_online_stories_veiculos:", err);
            alert("Erro ao buscar dados do banco de dados: " + err.message);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    useEffect(() => {
        fetchStoriesData();
    }, []);

    // Mapeamento de datas disponíveis com resumo
    const datesMap = useMemo(() => {
        const map: Record<string, { total: number; postados: number; pendentes: number }> = {};

        posts.forEach((post) => {
            if (!post.created_at) return;
            const dateKey = post.created_at.split("T")[0];
            if (!map[dateKey]) {
                map[dateKey] = { total: 0, postados: 0, pendentes: 0 };
            }

            map[dateKey].total++;
            if (post.postado) {
                map[dateKey].postados++;
            } else {
                map[dateKey].pendentes++;
            }
        });

        return map;
    }, [posts]);

    const availableDates = useMemo(() => {
        const keys = Object.keys(datesMap);
        keys.sort((a, b) => b.localeCompare(a));
        return keys;
    }, [datesMap]);

    // Filtrar os posts pela data selecionada
    const currentPosts = useMemo(() => {
        if (!selectedDate || selectedDate === "todos") return posts;
        return posts.filter(p => p.created_at && p.created_at.startsWith(selectedDate));
    }, [posts, selectedDate]);

    // 1. Processar dados para a visualização agrupada por cliente (Métricas)
    const clientSummaries: Record<string, ClientSummary> = {};

    // Agrupar itens por veículo para contar veículos únicos
    const vehicleKeysByClient: Record<string, Set<string>> = {};

    currentPosts.forEach((post) => {
        const cName = post.nome_cliente || "Sem Cliente";
        const vName = post.nome_veiculo || "Sem Veículo";

        if (!clientSummaries[cName]) {
            clientSummaries[cName] = {
                nome_cliente: cName,
                totalVeiculos: 0,
                postadoFace: 0,
                naoPostadoFace: 0,
                postadoInsta: 0,
                naoPostadoInsta: 0,
            };
        }

        if (!vehicleKeysByClient[cName]) {
            vehicleKeysByClient[cName] = new Set();
        }
        vehicleKeysByClient[cName].add(`${vName}-${post.id_tarefa}`);

        const summary = clientSummaries[cName];
        if (post.rede_social === "FACEBOOK") {
            if (post.postado) summary.postadoFace++;
            else summary.naoPostadoFace++;
        } else if (post.rede_social === "INSTAGRAM") {
            if (post.postado) summary.postadoInsta++;
            else summary.naoPostadoInsta++;
        }
    });

    // Atribuir o total de veículos únicos para cada cliente
    Object.keys(clientSummaries).forEach((cName) => {
        clientSummaries[cName].totalVeiculos = vehicleKeysByClient[cName]?.size || 0;
    });

    const summariesList = Object.values(clientSummaries).sort((a, b) =>
        a.nome_cliente.localeCompare(b.nome_cliente)
    );

    // Obter todos os clientes únicos para popular o filtro do histórico
    const uniqueClients = Array.from(
        new Set(currentPosts.map((p) => p.nome_cliente || "Sem Cliente"))
    ).sort();

    // 2. Agrupar postagens detalhadas por veículo + id_tarefa para exibição na tabela/cards
    const groupedVehicles: Record<string, {
        nome_cliente: string;
        nome_veiculo: string;
        id_tarefa: string;
        url_imagem: string;
        created_at: string;
        facebookPostado: boolean | null;
        facebookId: number | null;
        instagramPostado: boolean | null;
        instagramId: number | null;
    }> = {};

    currentPosts.forEach((post) => {
        const vKey = `${post.nome_cliente}||${post.nome_veiculo}||${post.id_tarefa}`;

        if (!groupedVehicles[vKey]) {
            groupedVehicles[vKey] = {
                nome_cliente: post.nome_cliente || "Sem Cliente",
                nome_veiculo: post.nome_veiculo || "Sem Veículo",
                id_tarefa: post.id_tarefa || "",
                url_imagem: post.url_imagem || "",
                created_at: post.created_at,
                facebookPostado: null,
                facebookId: null,
                instagramPostado: null,
                instagramId: null,
            };
        }

        const item = groupedVehicles[vKey];
        if (post.rede_social === "FACEBOOK") {
            item.facebookPostado = post.postado;
            item.facebookId = post.id;
        } else if (post.rede_social === "INSTAGRAM") {
            item.instagramPostado = post.postado;
            item.instagramId = post.id;
        }
    });

    // Filtrar a lista detalhada para mostrar APENAS o que NÃO foi postado (pelo menos uma rede social pendente/falsa)
    const filteredGroupedVehicles = Object.values(groupedVehicles).filter((v) => {
        // Verifica se tem pelo menos uma rede social marcada como pendente (false)
        const hasPendingFacebook = v.facebookPostado === false;
        const hasPendingInstagram = v.instagramPostado === false;
        const isPending = hasPendingFacebook || hasPendingInstagram;

        if (!isPending) return false;

        const matchSearch =
            v.nome_veiculo.toLowerCase().includes(searchTerm.toLowerCase()) ||
            v.id_tarefa.toLowerCase().includes(searchTerm.toLowerCase()) ||
            v.nome_cliente.toLowerCase().includes(searchTerm.toLowerCase());

        const matchClient = !selectedClientFilter || v.nome_cliente === selectedClientFilter;

        return matchSearch && matchClient;
    }).sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

    // Clientes ativos que possuem o campo "Stories (Quarta, Sexta e Domingo)" marcado no cadastro
    const configuredStoriesClients = useMemo(() => {
        return clients
            .filter((c) => c.clienteAtivo !== false && c.storiesQuartaSextaDomingo === true)
            .sort((a, b) => a.name.localeCompare(b.name));
    }, [clients]);

    const dashboardMetrics = useMemo(() => {
        const normalizeName = (s?: string | null) =>
            String(s || "")
                .trim()
                .toLowerCase()
                .normalize("NFD")
                .replace(/[\u0300-\u036f]/g, "");

        const summaryByNorm = new Map<string, ClientSummary>();
        summariesList.forEach((s) => {
            summaryByNorm.set(normalizeName(s.nome_cliente), s);
        });

        let clientesConcluidos = 0;
        let clientesComPendencia = 0;
        let clientesSemRegistro = 0;
        const missingClients: typeof configuredStoriesClients = [];

        configuredStoriesClients.forEach((c) => {
            const matched = summaryByNorm.get(normalizeName(c.name));
            if (!matched) {
                clientesSemRegistro++;
                missingClients.push(c);
                return;
            }
            const pend = matched.naoPostadoFace + matched.naoPostadoInsta;
            if (pend === 0) {
                clientesConcluidos++;
            } else {
                clientesComPendencia++;
            }
        });

        // Totais de stories e veículos no dia/período selecionado
        let totalStoriesPostados = 0;
        let totalStoriesPendentes = 0;
        let fbPostados = 0;
        let igPostados = 0;
        let totalVeiculos = 0;

        summariesList.forEach((s) => {
            totalVeiculos += s.totalVeiculos;
            fbPostados += s.postadoFace;
            igPostados += s.postadoInsta;
            totalStoriesPostados += s.postadoFace + s.postadoInsta;
            totalStoriesPendentes += s.naoPostadoFace + s.naoPostadoInsta;
        });

        const totalClientesConfigurados = configuredStoriesClients.length;
        const clientesPendentesTotal = clientesComPendencia + clientesSemRegistro;
        const percentualConcluidos =
            totalClientesConfigurados > 0
                ? Math.round((clientesConcluidos / totalClientesConfigurados) * 100)
                : 0;

        return {
            totalClientesConfigurados,
            clientesConcluidos,
            clientesComPendencia,
            clientesSemRegistro,
            clientesPendentesTotal,
            percentualConcluidos,
            missingClients,
            totalStories: totalStoriesPostados + totalStoriesPendentes,
            totalStoriesPostados,
            totalStoriesPendentes,
            fbPostados,
            igPostados,
            totalVeiculos,
        };
    }, [configuredStoriesClients, summariesList]);

    const filteredSummariesList = summariesList.filter((s) => {
        const matchQuery =
            !clientSearchTerm.trim() ||
            s.nome_cliente.toLowerCase().includes(clientSearchTerm.trim().toLowerCase());
        if (!matchQuery) return false;

        const hasPend = s.naoPostadoFace + s.naoPostadoInsta > 0;
        if (clientStatusFilter === "concluidos") return !hasPend;
        if (clientStatusFilter === "pendentes") return hasPend;
        return true;
    });

    const filteredMissingStoriesClients =
        clientStatusFilter === "concluidos"
            ? []
            : dashboardMetrics.missingClients.filter(
                  (c) =>
                      !clientSearchTerm.trim() ||
                      c.name.toLowerCase().includes(clientSearchTerm.trim().toLowerCase())
              );

    // Restringir acesso conforme permissões do usuário
    if (!user || !hasPermission(user, "relatorio_stories")) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-4">
                <ShieldAlert className="w-16 h-16 text-light-error mb-4" />
                <h1 className="font-headline text-headline-lg text-light-on-surface mb-2">Acesso Restrito</h1>
                <p className="text-light-on-surface-variant max-w-md text-body-md">
                    Você não possui permissão para visualizar o Relatório de Stories. Solicite liberação a um administrador.
                </p>
            </div>
        );
    }

    return (
        <div className="flex flex-col gap-gutter-lg pb-16 animate-in fade-in duration-300">
            {/* Page Header */}
            <header className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg flex flex-wrap items-center justify-between gap-gutter-md">
                <div className="flex items-center gap-gutter-md">
                    <div className="w-11 h-11 rounded-md bg-light-primary-soft text-light-primary flex items-center justify-center shrink-0">
                        <BarChart2 className="w-5 h-5" />
                    </div>
                    <div className="flex flex-col gap-gutter-xs">
                        <h1 className="font-headline text-headline-lg text-light-on-surface">
                            Relatório - Stories (Quarta, Sexta e Domingo)
                        </h1>
                        <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
                            Acompanhe o status e a publicação dos stories nas redes sociais dos clientes ativos de Quarta, Sexta e Domingo.
                        </p>
                    </div>
                </div>

                <button
                    type="button"
                    onClick={() => fetchStoriesData(true)}
                    disabled={refreshing}
                    className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded-lg bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-lg transition-colors duration-state-change ease-state-change disabled:opacity-60"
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
                    {/* Top KPI Dashboard Bar (4 columns) — Baseado nos clientes ativos Qua/Sex/Dom */}
                    <section aria-label="Resumo de Stories" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md items-stretch">
                        <article className="h-full bg-light-surface border border-light-outline-variant rounded-md p-gutter-md flex flex-col justify-between gap-gutter-sm">
                            <header className="flex items-center justify-between gap-gutter-sm">
                                <h2 className="font-label text-label-sm text-light-on-surface-variant">Clientes Ativos (Qua/Sex/Dom)</h2>
                                <Users className="w-4 h-4 text-light-primary" />
                            </header>
                            <p className="font-display text-display-lg text-light-on-surface tabular-nums">
                                {dashboardMetrics.totalClientesConfigurados}
                            </p>
                            <p className="text-[11px] text-light-on-surface-variant">
                                Marcados para postar Quarta, Sexta e Domingo
                            </p>
                        </article>

                        <article className="h-full bg-light-surface border border-light-outline-variant rounded-md p-gutter-md flex flex-col justify-between gap-gutter-sm">
                            <header className="flex items-center justify-between gap-gutter-sm">
                                <h2 className="font-label text-label-sm text-light-on-surface-variant">Clientes Concluídos</h2>
                                <CheckCircle2 className="w-4 h-4 text-success" />
                            </header>
                            <div className="flex items-baseline justify-between gap-2">
                                <p className="font-display text-display-lg text-success tabular-nums">
                                    {dashboardMetrics.clientesConcluidos}
                                    <span className="text-base font-label text-light-on-surface-variant font-normal">
                                        /{dashboardMetrics.totalClientesConfigurados}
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

                        <article className="h-full bg-light-surface border border-light-outline-variant rounded-md p-gutter-md flex flex-col justify-between gap-gutter-sm">
                            <header className="flex items-center justify-between gap-gutter-sm">
                                <h2 className="font-label text-label-sm text-light-on-surface-variant">Pendentes / Sem Disparo</h2>
                                <Clock className="w-4 h-4 text-warning" />
                            </header>
                            <p className="font-display text-display-lg text-warning tabular-nums">
                                {dashboardMetrics.clientesPendentesTotal}
                            </p>
                            <p className="text-[11px] text-light-on-surface-variant">
                                {dashboardMetrics.clientesPendentesTotal === 0
                                    ? "Todos os clientes ativos postaram"
                                    : `${dashboardMetrics.clientesSemRegistro} sem disparo · ${dashboardMetrics.clientesComPendencia} com pendente`}
                            </p>
                        </article>

                        <article className="h-full bg-light-surface border border-light-outline-variant rounded-md p-gutter-md flex flex-col justify-between gap-gutter-sm">
                            <header className="flex items-center justify-between gap-gutter-sm">
                                <h2 className="font-label text-label-sm text-light-on-surface-variant">Total de Stories no Período</h2>
                                <Layers className="w-4 h-4 text-light-primary" />
                            </header>
                            <div className="flex items-baseline justify-between gap-2">
                                <p className="font-display text-display-lg text-light-on-surface tabular-nums">
                                    {dashboardMetrics.totalStories}
                                </p>
                                <span className="font-mono text-mono-sm px-2 py-0.5 rounded-full bg-light-primary-soft text-light-on-primary-soft tabular-nums">
                                    {dashboardMetrics.totalVeiculos} veíc.
                                </span>
                            </div>
                            <p className="font-mono text-[11px] text-light-on-surface-variant tabular-nums">
                                {dashboardMetrics.totalStoriesPostados} postados · {dashboardMetrics.totalStoriesPendentes} pendente(s)
                            </p>
                        </article>
                    </section>

                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
                        {/* Left (8 cols): Painel de Métricas + Pendentes */}
                        <section aria-label="Painel de Métricas de Clientes" className="lg:col-span-8 flex flex-col gap-gutter-md">
                            {/* Section Header + Search + Filter Pills */}
                            <div className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm">
                                <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                                    <div className="flex flex-wrap items-center gap-gutter-sm">
                                        <h2 className="font-title text-title-md text-light-on-surface uppercase">
                                            Painel de Métricas {selectedDate && selectedDate !== "todos" ? `(${selectedDate.split("-").reverse().join("/")})` : "(Geral)"}
                                        </h2>
                                        <span className="inline-flex items-center px-gutter-sm py-0.5 rounded-full bg-light-primary-soft text-light-on-primary-soft font-label text-label-sm tabular-nums">
                                            {summariesList.length} com disparo
                                        </span>
                                    </div>

                                    <div className="relative min-w-[220px] flex-1 sm:flex-none">
                                        <Search className="w-4 h-4 text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                        <input
                                            type="search"
                                            placeholder="Buscar cliente..."
                                            value={clientSearchTerm}
                                            onChange={(e) => setClientSearchTerm(e.target.value)}
                                            className="w-full pl-10 pr-gutter-md py-1.5 rounded-lg bg-light-surface-container-low border border-light-outline-variant text-body-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-1 focus:ring-light-primary outline-none"
                                        />
                                    </div>
                                </div>

                                <div className="flex flex-wrap items-center gap-gutter-xs bg-light-surface-container-low p-gutter-xs rounded-full border border-light-outline-variant self-start">
                                    <button
                                        type="button"
                                        onClick={() => setClientStatusFilter("todos")}
                                        className={cn(
                                            "px-gutter-md py-gutter-xs rounded-full font-label text-label-sm transition-colors duration-state-change",
                                            clientStatusFilter === "todos"
                                                ? "bg-light-primary text-light-on-primary"
                                                : "text-light-on-surface-variant hover:text-light-on-surface"
                                        )}
                                    >
                                        Todos ({summariesList.length + dashboardMetrics.clientesSemRegistro})
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setClientStatusFilter("concluidos")}
                                        className={cn(
                                            "px-gutter-md py-gutter-xs rounded-full font-label text-label-sm transition-colors duration-state-change",
                                            clientStatusFilter === "concluidos"
                                                ? "bg-light-primary text-light-on-primary"
                                                : "text-light-on-surface-variant hover:text-light-on-surface"
                                        )}
                                    >
                                        Concluídos ({summariesList.filter((s) => s.naoPostadoFace + s.naoPostadoInsta === 0).length})
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setClientStatusFilter("pendentes")}
                                        className={cn(
                                            "px-gutter-md py-gutter-xs rounded-full font-label text-label-sm transition-colors duration-state-change",
                                            clientStatusFilter === "pendentes"
                                                ? "bg-light-primary text-light-on-primary"
                                                : "text-light-on-surface-variant hover:text-light-on-surface"
                                        )}
                                    >
                                        Pendentes / Sem Disparo ({dashboardMetrics.clientesPendentesTotal})
                                    </button>
                                </div>
                            </div>

                            {/* 2-Column Client Story Cards Grid */}
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md items-stretch">
                                {filteredSummariesList.length === 0 && filteredMissingStoriesClients.length === 0 ? (
                                    <div className="col-span-full py-10 text-center text-light-on-surface-variant bg-light-surface border border-dashed border-light-outline-variant rounded-md">
                                        Nenhum dado de cliente disponível neste filtro/data.
                                    </div>
                                ) : (
                                    <>
                                        {filteredSummariesList.map((summary) => {
                                            const totalPostados = summary.postadoFace + summary.postadoInsta;
                                            const totalPendentes = summary.naoPostadoFace + summary.naoPostadoInsta;
                                            const isDone = totalPendentes === 0;

                                            return (
                                                <article
                                                    key={summary.nome_cliente}
                                                    className="h-full bg-light-surface border border-light-outline-variant rounded-md p-gutter-md flex flex-col justify-between gap-gutter-md hover:border-light-primary transition-colors duration-state-change"
                                                >
                                                    <header className="flex items-center justify-between gap-gutter-sm">
                                                        <h3 className="font-label text-label-lg text-light-primary uppercase truncate" title={summary.nome_cliente}>
                                                            {summary.nome_cliente}
                                                        </h3>
                                                        {isDone ? (
                                                            <span className="inline-flex items-center px-gutter-sm py-0.5 rounded-full bg-success-container text-on-success-container font-label text-label-sm shrink-0">
                                                                Concluído
                                                            </span>
                                                        ) : (
                                                            <span className="inline-flex items-center px-gutter-sm py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm shrink-0">
                                                                Pendente
                                                            </span>
                                                        )}
                                                    </header>

                                                    <div className="grid grid-cols-3 gap-gutter-sm text-center">
                                                        <div className="p-gutter-sm rounded bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-gutter-xs">
                                                            <span className="font-headline text-headline-md text-light-on-surface tabular-nums">
                                                                {summary.totalVeiculos}
                                                            </span>
                                                            <span className="font-label text-label-sm text-light-on-surface-variant uppercase">
                                                                Veículos
                                                            </span>
                                                        </div>
                                                        <div className="p-gutter-sm rounded bg-success-container flex flex-col gap-gutter-xs">
                                                            <span className="font-headline text-headline-md text-on-success-container tabular-nums">
                                                                {totalPostados}
                                                            </span>
                                                            <span className="font-label text-label-sm text-on-success-container uppercase">
                                                                Postados
                                                            </span>
                                                        </div>
                                                        <div className="p-gutter-sm rounded bg-light-error-container flex flex-col gap-gutter-xs">
                                                            <span className="font-headline text-headline-md text-light-on-error-container tabular-nums">
                                                                {totalPendentes}
                                                            </span>
                                                            <span className="font-label text-label-sm text-light-on-error-container uppercase">
                                                                Pendentes
                                                            </span>
                                                        </div>
                                                    </div>

                                                    <footer className="pt-gutter-sm border-t border-light-outline-variant flex flex-col gap-gutter-xs">
                                                        <div className="flex items-center justify-between text-body-sm">
                                                            <span className="inline-flex items-center gap-gutter-xs text-light-on-surface-variant">
                                                                <Facebook className="w-3.5 h-3.5 text-light-primary" />
                                                                <span>Facebook</span>
                                                            </span>
                                                            <span className="font-mono text-mono-sm text-light-on-surface tabular-nums">
                                                                {summary.postadoFace} / {summary.postadoFace + summary.naoPostadoFace} postados
                                                            </span>
                                                        </div>
                                                        <div className="flex items-center justify-between text-body-sm">
                                                            <span className="inline-flex items-center gap-gutter-xs text-light-on-surface-variant">
                                                                <Instagram className="w-3.5 h-3.5 text-light-primary" />
                                                                <span>Instagram</span>
                                                            </span>
                                                            <span className="font-mono text-mono-sm text-light-on-surface tabular-nums">
                                                                {summary.postadoInsta} / {summary.postadoInsta + summary.naoPostadoInsta} postados
                                                            </span>
                                                        </div>
                                                    </footer>
                                                </article>
                                            );
                                        })}

                                        {/* Clientes ativos Qua/Sex/Dom que ainda não tiveram disparo nessa data */}
                                        {filteredMissingStoriesClients.map((client) => (
                                            <article
                                                key={`missing-${client.id}`}
                                                className="h-full bg-warning-container/20 border border-warning/40 rounded-md p-gutter-md flex flex-col justify-between gap-gutter-md"
                                            >
                                                <header className="flex items-center justify-between gap-gutter-sm">
                                                    <h3 className="font-label text-label-lg text-light-on-surface uppercase truncate" title={client.name}>
                                                        {client.name}
                                                    </h3>
                                                    <span className="inline-flex items-center gap-1 px-gutter-sm py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm shrink-0">
                                                        <Clock className="w-3 h-3" />
                                                        Sem disparo
                                                    </span>
                                                </header>

                                                <div className="grid grid-cols-3 gap-gutter-sm text-center">
                                                    <div className="p-gutter-sm rounded bg-light-surface border border-light-outline-variant flex flex-col gap-gutter-xs">
                                                        <span className="font-headline text-headline-md text-light-on-surface-variant tabular-nums">0</span>
                                                        <span className="font-label text-label-sm text-light-on-surface-variant uppercase">Veículos</span>
                                                    </div>
                                                    <div className="p-gutter-sm rounded bg-light-surface border border-light-outline-variant flex flex-col gap-gutter-xs">
                                                        <span className="font-headline text-headline-md text-light-on-surface-variant tabular-nums">0</span>
                                                        <span className="font-label text-label-sm text-light-on-surface-variant uppercase">Postados</span>
                                                    </div>
                                                    <div className="p-gutter-sm rounded bg-warning-container flex flex-col gap-gutter-xs">
                                                        <span className="font-headline text-headline-md text-on-warning-container tabular-nums">—</span>
                                                        <span className="font-label text-label-sm text-on-warning-container uppercase">Aguardando</span>
                                                    </div>
                                                </div>

                                                <footer className="pt-gutter-sm border-t border-warning/30 text-body-sm text-on-warning-container">
                                                    Cliente ativo em Qua/Sex/Dom sem stories registrados nesta data.
                                                </footer>
                                            </article>
                                        ))}
                                    </>
                                )}
                            </div>

                        {/* Stories Pendentes do Dia (se houver) */}
                        {filteredGroupedVehicles.length > 0 && (
                            <div className="flex flex-col gap-gutter-md pt-gutter-md">
                                <div className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-md flex flex-wrap items-center justify-between gap-gutter-sm">
                                    <h2 className="font-title text-title-md text-light-on-surface uppercase">
                                        Stories Pendentes ({filteredGroupedVehicles.length})
                                    </h2>
                                    <div className="flex flex-wrap items-center gap-gutter-sm">
                                        <div className="relative">
                                            <Search className="w-4 h-4 text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                            <input
                                                type="search"
                                                placeholder="Buscar veículo ou tarefa..."
                                                value={searchTerm}
                                                onChange={(e) => setSearchTerm(e.target.value)}
                                                className="pl-9 pr-3 py-1.5 rounded-lg bg-light-surface-container-low border border-light-outline-variant text-body-sm text-light-on-surface focus:border-light-primary outline-none"
                                            />
                                        </div>
                                        <select
                                            value={selectedClientFilter}
                                            onChange={(e) => setSelectedClientFilter(e.target.value)}
                                            className="px-3 py-1.5 rounded-lg bg-light-surface-container-low border border-light-outline-variant text-body-sm text-light-on-surface focus:border-light-primary outline-none"
                                        >
                                            <option value="">Todos os Clientes</option>
                                            {uniqueClients.map((client) => (
                                                <option key={client} value={client}>{client}</option>
                                            ))}
                                        </select>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                                    {filteredGroupedVehicles.map((vehicle) => (
                                        <article
                                            key={`${vehicle.nome_cliente}-${vehicle.nome_veiculo}-${vehicle.id_tarefa}`}
                                            className="p-gutter-md bg-light-surface border border-light-outline-variant rounded-md flex gap-gutter-md"
                                        >
                                            {vehicle.url_imagem && (
                                                <div className="w-20 h-28 rounded-md overflow-hidden border border-light-outline-variant shrink-0 bg-light-surface-container">
                                                    <img
                                                        src={vehicle.url_imagem}
                                                        alt={vehicle.nome_veiculo}
                                                        className="w-full h-full object-cover"
                                                    />
                                                </div>
                                            )}

                                            <div className="flex-1 min-w-0 flex flex-col justify-between">
                                                <div>
                                                    <div className="flex justify-between items-start gap-2">
                                                        <span className="font-label text-label-sm text-light-primary uppercase truncate">
                                                            {vehicle.nome_cliente}
                                                        </span>
                                                        <span className="font-mono text-[10px] text-light-on-surface-variant bg-light-surface-container px-1.5 py-0.5 rounded shrink-0">
                                                            Tarefa: {vehicle.id_tarefa}
                                                        </span>
                                                    </div>
                                                    <p className="font-label text-label-lg text-light-on-surface truncate mt-1" title={vehicle.nome_veiculo}>
                                                        {vehicle.nome_veiculo}
                                                    </p>
                                                    <p className="font-mono text-mono-sm text-light-on-surface-variant mt-1">
                                                        Gerado às: {new Date(vehicle.created_at).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}h
                                                    </p>
                                                </div>

                                                <div className="flex gap-2 mt-3">
                                                    <div className="flex-1 bg-light-surface-container-low rounded py-1.5 px-2.5 flex justify-between items-center border border-light-outline-variant">
                                                        <span className="font-label text-[11px] text-light-on-surface-variant flex items-center gap-1">
                                                            <Facebook className="w-3 h-3 text-light-primary" /> FACE
                                                        </span>
                                                        {vehicle.facebookPostado === true ? (
                                                            <CheckCircle2 className="w-3.5 h-3.5 text-success" />
                                                        ) : vehicle.facebookPostado === false ? (
                                                            <XCircle className="w-3.5 h-3.5 text-light-error" />
                                                        ) : (
                                                            <span className="text-[10px] text-light-outline font-bold">N/A</span>
                                                        )}
                                                    </div>

                                                    <div className="flex-1 bg-light-surface-container-low rounded py-1.5 px-2.5 flex justify-between items-center border border-light-outline-variant">
                                                        <span className="font-label text-[11px] text-light-on-surface-variant flex items-center gap-1">
                                                            <Instagram className="w-3 h-3 text-light-primary" /> INSTA
                                                        </span>
                                                        {vehicle.instagramPostado === true ? (
                                                            <CheckCircle2 className="w-3.5 h-3.5 text-success" />
                                                        ) : vehicle.instagramPostado === false ? (
                                                            <XCircle className="w-3.5 h-3.5 text-light-error" />
                                                        ) : (
                                                            <span className="text-[10px] text-light-outline font-bold">N/A</span>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        </article>
                                    ))}
                                </div>
                            </div>
                        )}
                    </section>

                    {/* Right (4 cols): Filtrar Histórico por Data */}
                    <aside aria-label="Filtrar Histórico por Data" className="lg:col-span-4 bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
                        <div className="flex items-center gap-gutter-xs">
                            <CalendarIcon className="w-4 h-4 text-light-primary" />
                            <h2 className="font-title text-title-md text-light-on-surface">Filtrar Histórico por Data</h2>
                        </div>

                        <label className="flex flex-col gap-gutter-xs">
                            <span className="font-label text-label-sm text-light-on-surface-variant">Ir para data</span>
                            <input
                                type="date"
                                value={selectedDate === "todos" ? "" : selectedDate}
                                onChange={(e) => setSelectedDate(e.target.value)}
                                className="px-gutter-md py-gutter-sm rounded-lg bg-light-surface-container-low border border-light-outline-variant font-mono text-mono-sm text-light-on-surface tabular-nums focus:border-light-primary focus:ring-1 focus:ring-light-primary outline-none cursor-pointer"
                            />
                        </label>

                        <div className="flex flex-col gap-gutter-sm max-h-[600px] overflow-y-auto pr-1">
                            {/* Todos os Dias */}
                            <button
                                type="button"
                                aria-pressed={selectedDate === "todos"}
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
                                            "font-label text-label-sm uppercase",
                                            selectedDate === "todos" ? "text-light-on-primary-container/80" : "text-light-on-surface-variant"
                                        )}
                                    >
                                        Período
                                    </span>
                                    <span
                                        className={cn(
                                            "font-title text-title-md",
                                            selectedDate === "todos" ? "text-light-on-primary-container" : "text-light-on-surface"
                                        )}
                                    >
                                        Todos os Dias
                                    </span>
                                </div>
                                <span
                                    className={cn(
                                        "font-label text-label-sm tabular-nums",
                                        selectedDate === "todos" ? "text-light-on-primary-container" : "text-light-on-surface-variant"
                                    )}
                                >
                                    {posts.length} stories total
                                </span>
                            </button>

                            {availableDates.length > 0 ? (
                                availableDates.map((dStr) => {
                                    const isSelected = selectedDate === dStr;
                                    const stats = datesMap[dStr];

                                    const [ano, mes, dia] = dStr.split("-");
                                    const dObj = new Date(Number(ano), Number(mes) - 1, Number(dia));
                                    const weekday = dObj.toLocaleDateString("pt-BR", { weekday: "short" });

                                    return (
                                        <button
                                            key={dStr}
                                            type="button"
                                            aria-pressed={isSelected}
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
                                                        isSelected ? "text-light-on-primary-container/90" : "text-light-on-surface-variant"
                                                    )}
                                                >
                                                    {weekday}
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
                                            <div className="flex flex-col items-end gap-gutter-xs">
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
                                                <div className="flex items-center gap-2 font-label text-label-sm tabular-nums">
                                                    {stats.postados > 0 && (
                                                        <span className={isSelected ? "text-light-on-primary-container" : "text-on-success-container"}>
                                                            {stats.postados} ok
                                                        </span>
                                                    )}
                                                    {stats.pendentes > 0 && (
                                                        <span className={isSelected ? "text-light-error-container" : "text-light-error"}>
                                                            {stats.pendentes} pend
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </button>
                                    );
                                })
                            ) : (
                                <span className="text-body-sm text-light-on-surface-variant py-2">
                                    Nenhuma data registrada ainda.
                                </span>
                            )}
                        </div>
                    </aside>
                    </div>
                </>
            )}
        </div>
    );
}
