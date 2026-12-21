"use client";

import { useEffect, useState, useMemo } from "react";
import { useStore } from "@/lib/store-context";
import { hasPermission } from "@/lib/permissions";
import {
    ControleRelatorioMelinaItem,
    getRelatoriosMelinaAction,
    getUazapiTokenAction,
    saveUazapiTokenAction,
    dispararRelatorioMelinaItemAction,
    dispararLoteRelatoriosMelinaAction,
    deleteRelatorioMelinaItemAction,
    continuarDisparosRelatorioMelinaAction
} from "@/app/actions/relatorioMelina";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import {
    Loader2,
    RefreshCw,
    Send,
    Calendar as CalendarIcon,
    CheckCircle2,
    XCircle,
    Clock,
    Search,
    MessageSquare,
    Eye,
    Key,
    Save,
    Trash2,
    ShieldAlert,
    Phone,
    UserCheck,
    FileText,
    Users,
    Check,
    AlertCircle,
    ExternalLink,
    Star
} from "lucide-react";
import { cn } from "@/lib/utils";

export default function ListaCarrosPage() {
    const { user, clients } = useStore();
    const isMaster = user?.role === "master";
    const canAccess = hasPermission(user, "relatorio_lista_carros");

    // Dados principais
    const [items, setItems] = useState<ControleRelatorioMelinaItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    // Modal de Configuração do Token (Apenas Admin Master)
    const [isTokenModalOpen, setIsTokenModalOpen] = useState(false);
    const [uazapiToken, setUazapiToken] = useState("");
    const [isSavingToken, setIsSavingToken] = useState(false);

    // Filtros e Seleção
    const [selectedDate, setSelectedDate] = useState<string>(""); // YYYY-MM-DD
    const [searchTerm, setSearchTerm] = useState("");
    const [statusFilter, setStatusFilter] = useState<"todos" | "sucesso" | "pendente" | "falha">("todos");

    // Modal de Visualização da Mensagem
    const [viewingItem, setViewingItem] = useState<ControleRelatorioMelinaItem | null>(null);

    // Estados de Ações
    const [sendingId, setSendingId] = useState<number | null>(null);
    const [isSendingBatch, setIsSendingBatch] = useState(false);
    const [isTriggeringFlow, setIsTriggeringFlow] = useState(false);
    const [deletingId, setDeletingId] = useState<number | null>(null);

    // 1. Carregamento inicial
    const loadData = async (isManual = false) => {
        if (isManual) setRefreshing(true);
        else setLoading(true);

        try {
            const [relRes, tokRes] = await Promise.all([
                getRelatoriosMelinaAction(),
                isMaster ? getUazapiTokenAction() : Promise.resolve({ success: true, token: "" })
            ]);

            if (relRes.success && relRes.data) {
                setItems(relRes.data);

                if (!selectedDate) {
                    const mostRecent = relRes.data.find((r) => r.data_br)?.data_br;
                    if (mostRecent) {
                        setSelectedDate(mostRecent);
                    } else {
                        setSelectedDate(
                            new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(new Date())
                        );
                    }
                }
            }

            if (tokRes.success && tokRes.token) {
                setUazapiToken(tokRes.token);
            }
        } catch (e: any) {
            console.error("Erro ao carregar lista de carros:", e);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    useEffect(() => {
        if (canAccess) {
            loadData();
        } else {
            setLoading(false);
        }
    }, [user?.email, isMaster, canAccess]);

    // Salvar Token (Apenas Admin Master)
    const handleSaveToken = async () => {
        if (!uazapiToken.trim()) return alert("Preencha o token da UAZAPI.");
        setIsSavingToken(true);
        try {
            const res = await saveUazapiTokenAction(uazapiToken);
            if (res.success) {
                alert("Token da UAZAPI salvo com sucesso!");
                setIsTokenModalOpen(false);
            } else {
                alert("Erro ao salvar token: " + res.error);
            }
        } catch (e: any) {
            alert("Erro: " + e.message);
        } finally {
            setIsSavingToken(false);
        }
    };

    // Mapeamento de datas no calendário
    const datesMap = useMemo(() => {
        const map: Record<string, { total: number; sucessos: number; falhas: number; pendentes: number }> = {};

        items.forEach((item) => {
            if (!item.data_br) return;
            const dateKey = item.data_br;
            if (!map[dateKey]) {
                map[dateKey] = { total: 0, sucessos: 0, falhas: 0, pendentes: 0 };
            }

            map[dateKey].total++;
            const relOk = item["mensagem_relatório_enviada"];
            const melOk = item.mensagem_melina_enviada;

            if (relOk === true && melOk === true) {
                map[dateKey].sucessos++;
            } else if (relOk === false || melOk === false) {
                map[dateKey].falhas++;
            } else {
                map[dateKey].pendentes++;
            }
        });

        return map;
    }, [items]);

    const availableDates = useMemo(() => {
        const keys = Object.keys(datesMap);
        keys.sort((a, b) => b.localeCompare(a));
        return keys;
    }, [datesMap]);

    // Clientes ativos com grupo UAZAPI (WhatsApp) configurado — base oficial da métrica
    const configuredActiveClients = useMemo(() => {
        return clients
            .filter(
                (c) =>
                    c.clienteAtivo !== false &&
                    Boolean(c.numeroGrupoWhatsapp && c.numeroGrupoWhatsapp.trim() !== "")
            )
            .sort((a, b) => a.name.localeCompare(b.name));
    }, [clients]);

    // Registros do dia selecionado
    const dayItems = useMemo(() => {
        if (!selectedDate) return [];
        return items.filter((item) => item.data_br === selectedDate);
    }, [items, selectedDate]);

    // Métricas reais do dia cruzando Clientes Ativos UAZAPI x Disparos (1 Relatório + 1 Melina = 2 msgs/cliente)
    const dayStats = useMemo(() => {
        const normalizeName = (s?: string | null) =>
            String(s || "")
                .trim()
                .toLowerCase()
                .normalize("NFD")
                .replace(/[\u0300-\u036f]/g, "");
        const normalizeGroup = (s?: string | null) => String(s || "").trim().toLowerCase();

        // Agrupa registros do dia por grupo e por nome normalizado
        const byGroup = new Map<string, ControleRelatorioMelinaItem[]>();
        const byName = new Map<string, ControleRelatorioMelinaItem[]>();

        dayItems.forEach((item) => {
            const gKey = normalizeGroup(item.telefone_grupo);
            const nKey = normalizeName(item.cliente_enviado);
            if (gKey) {
                const list = byGroup.get(gKey) || [];
                list.push(item);
                byGroup.set(gKey, list);
            }
            if (nKey) {
                const list = byName.get(nKey) || [];
                list.push(item);
                byName.set(nKey, list);
            }
        });

        let clientesSucesso = 0;
        let clientesFalha = 0;
        let clientesPendentesFila = 0;
        let clientesNaoDisparados = 0;
        let relatoriosEnviados = 0;
        let melinaEnviadas = 0;
        const missingClients: typeof configuredActiveClients = [];

        configuredActiveClients.forEach((client) => {
            const gKey = normalizeGroup(client.numeroGrupoWhatsapp);
            const nKey = normalizeName(client.name);
            const matchedRows = byGroup.get(gKey) || byName.get(nKey) || [];

            if (matchedRows.length === 0) {
                clientesNaoDisparados++;
                missingClients.push(client);
                return;
            }

            const relOk = matchedRows.some((r) => r["mensagem_relatório_enviada"] === true);
            const melOk = matchedRows.some((r) => r.mensagem_melina_enviada === true);
            const relFail = !relOk && matchedRows.some((r) => r["mensagem_relatório_enviada"] === false);
            const melFail = !melOk && matchedRows.some((r) => r.mensagem_melina_enviada === false);

            if (relOk) relatoriosEnviados++;
            if (melOk) melinaEnviadas++;

            if (relOk && melOk) {
                clientesSucesso++;
            } else if (relFail || melFail) {
                clientesFalha++;
            } else {
                clientesPendentesFila++;
            }
        });

        // Contagens de registros na tabela do dia (para ações em lote / tabs)
        let registrosSucesso = 0;
        let registrosFalha = 0;
        let registrosPendente = 0;
        dayItems.forEach((i) => {
            const relOk = i["mensagem_relatório_enviada"];
            const melOk = i.mensagem_melina_enviada;
            if (relOk === true && melOk === true) registrosSucesso++;
            else if (relOk === false || melOk === false) registrosFalha++;
            else registrosPendente++;
        });

        const totalClientes = configuredActiveClients.length;
        const clientesPendentesTotal = clientesPendentesFila + clientesNaoDisparados;
        const msgsPrevistas = totalClientes * 2;
        const msgsEnviadas = relatoriosEnviados + melinaEnviadas;
        const msgsRestantes = Math.max(0, msgsPrevistas - msgsEnviadas);
        const percentualClientes = totalClientes > 0 ? Math.round((clientesSucesso / totalClientes) * 100) : 0;
        const percentualMsgs = msgsPrevistas > 0 ? Math.round((msgsEnviadas / msgsPrevistas) * 100) : 0;

        return {
            total: totalClientes,
            sucessos: clientesSucesso,
            falhas: clientesFalha,
            pendentes: clientesPendentesTotal,
            pendentesFila: clientesPendentesFila,
            naoDisparados: clientesNaoDisparados,
            missingClients,
            msgsPrevistas,
            msgsEnviadas,
            msgsRestantes,
            relatoriosEnviados,
            melinaEnviadas,
            percentualClientes,
            percentualMsgs,
            registrosSucesso,
            registrosFalha,
            registrosPendente,
        };
    }, [configuredActiveClients, dayItems]);

    // Filtragem por busca e status
    const filteredItems = useMemo(() => {
        return dayItems.filter((item) => {
            const q = searchTerm.toLowerCase();
            const matchClient = (item.cliente_enviado || "").toLowerCase().includes(q);
            const matchPhone = (item.telefone_grupo || "").toLowerCase().includes(q);
            const matchRel = (item.mensagem_relatorio || "").toLowerCase().includes(q);
            if (searchTerm && !matchClient && !matchPhone && !matchRel) return false;

            const relOk = item["mensagem_relatório_enviada"];
            const melOk = item.mensagem_melina_enviada;
            const isFullSuccess = relOk === true && melOk === true;
            const hasFailure = relOk === false || melOk === false;
            const isPending = (relOk === null || melOk === null) && !hasFailure;

            if (statusFilter === "sucesso") return isFullSuccess;
            if (statusFilter === "falha") return hasFailure;
            if (statusFilter === "pendente") return isPending;

            return true;
        });
    }, [dayItems, searchTerm, statusFilter]);

    // Clientes ativos com UAZAPI ainda não disparados nesse dia (exibidos na aba Pendentes)
    const filteredMissingClients = useMemo(() => {
        if (statusFilter !== "pendente") return [];
        const q = searchTerm.trim().toLowerCase();
        return dayStats.missingClients.filter((c) => {
            if (!q) return true;
            return (
                c.name.toLowerCase().includes(q) ||
                (c.numeroGrupoWhatsapp || "").toLowerCase().includes(q) ||
                (c.nomeGrupoWhatsapp || "").toLowerCase().includes(q)
            );
        });
    }, [dayStats.missingClients, statusFilter, searchTerm]);

    // Disparar individual
    const handleDispararItem = async (id: number) => {
        setSendingId(id);
        try {
            const res = await dispararRelatorioMelinaItemAction(id);
            if (res.success) {
                const nowIso = new Date().toISOString();
                setItems((prev) =>
                    prev.map((i) =>
                        i.id === id
                            ? {
                                  ...i,
                                  "mensagem_relatório_enviada": true,
                                  mensagem_melina_enviada: true,
                                  horario_mensagem_relatorio_enviada: nowIso,
                                  horario_mensagem_melina_enviada: nowIso
                              }
                            : i
                    )
                );
                alert("Mensagens disparadas com sucesso!");
            } else {
                alert(`Erro no disparo: ${res.error}`);
                await loadData(true);
            }
        } catch (e: any) {
            alert("Erro ao disparar: " + e.message);
        } finally {
            setSendingId(null);
        }
    };

    // Aciona o fluxo do n8n para continuar os disparos de hoje (ele pula quem já recebeu)
    const handleContinuarDisparos = async () => {
        if (
            !confirm(
                "Continuar os disparos de hoje?\n\nO fluxo do n8n vai enviar para os clientes que ainda não receberam hoje. Quem já recebeu não recebe de novo."
            )
        ) {
            return;
        }

        setIsTriggeringFlow(true);
        try {
            const res = await continuarDisparosRelatorioMelinaAction(user?.email);
            if (res.success) {
                alert(
                    res.emAndamento
                        ? "Fluxo acionado! Os disparos estão em andamento no n8n. Clique em Atualizar daqui a pouco para acompanhar."
                        : "Fluxo acionado com sucesso! Clique em Atualizar daqui a pouco para acompanhar os disparos."
                );
                setTimeout(() => loadData(true), 5000);
            } else {
                alert("Erro ao acionar o fluxo: " + res.error);
            }
        } catch (e: any) {
            alert("Erro ao acionar o fluxo: " + e.message);
        } finally {
            setIsTriggeringFlow(false);
        }
    };

    // Disparar em lote todos os pendentes/falhas do dia
    const handleDispararPendentesDoDia = async () => {
        const pendentes = dayItems.filter(
            (i) => i["mensagem_relatório_enviada"] !== true || i.mensagem_melina_enviada !== true
        );

        if (pendentes.length === 0) {
            return alert("Todos os registros deste dia já foram enviados com sucesso!");
        }

        if (!confirm(`Deseja disparar as mensagens para os ${pendentes.length} cliente(s) pendentes deste dia?`)) {
            return;
        }

        setIsSendingBatch(true);
        try {
            const ids = pendentes.map((p) => p.id);
            const res = await dispararLoteRelatoriosMelinaAction(ids);
            if (res.success) {
                alert(`Disparo em lote concluído!\nSucessos: ${res.sucessos}\nFalhas: ${res.falhas}`);
            } else {
                alert("Erro no disparo em lote: " + res.error);
            }
            await loadData(true);
        } catch (e: any) {
            alert("Erro ao processar lote: " + e.message);
        } finally {
            setIsSendingBatch(false);
        }
    };

    // Deletar registro
    const handleDeleteItem = async (id: number) => {
        if (!confirm("Tem certeza que deseja excluir este registro?")) return;
        setDeletingId(id);
        try {
            const res = await deleteRelatorioMelinaItemAction(id);
            if (res.success) {
                setItems((prev) => prev.filter((i) => i.id !== id));
            } else {
                alert("Erro ao deletar: " + res.error);
            }
        } catch (e: any) {
            alert("Erro: " + e.message);
        } finally {
            setDeletingId(null);
        }
    };

    if (!canAccess) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-4">
                <ShieldAlert className="w-16 h-16 text-warning mb-4" />
                <h1 className="font-headline text-headline-lg text-light-on-surface mb-2">Acesso Não Autorizado</h1>
                <p className="text-light-on-surface-variant max-w-md text-body-md">
                    Você não possui permissão para visualizar o Relatório - Lista de Carros. Solicite acesso nas Configurações Gerais ao administrador.
                </p>
            </div>
        );
    }

    return (
        <div className="flex flex-col gap-gutter-lg pb-12 animate-in fade-in duration-300">
            {/* Page Header */}
            <header className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg flex flex-wrap items-center justify-between gap-gutter-md">
                <div className="flex items-center gap-gutter-md">
                    <div className="w-11 h-11 rounded-md bg-light-primary-soft text-light-primary flex items-center justify-center shrink-0">
                        <MessageSquare className="w-5 h-5" />
                    </div>
                    <div className="flex flex-col gap-gutter-xs">
                        <h1 className="font-headline text-headline-lg text-light-on-surface">Relatório - Lista de Carros</h1>
                        <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
                            Conferência e disparos automatizados de veículos nos grupos de WhatsApp dos clientes (1 relatório + 1 mensagem Melina por cliente).
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-gutter-sm">
                    {isMaster && (
                        <button
                            type="button"
                            onClick={() => setIsTokenModalOpen(true)}
                            className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded-lg bg-light-surface text-light-on-surface border border-light-outline-variant hover:bg-light-surface-container font-label text-label-lg transition-colors duration-state-change ease-state-change"
                        >
                            <Key className="w-4 h-4 text-light-primary" />
                            <span>Configurar Token UAZAPI</span>
                        </button>
                    )}

                    <button
                        type="button"
                        onClick={handleContinuarDisparos}
                        disabled={isTriggeringFlow}
                        title="Aciona o fluxo do n8n para enviar aos clientes que ainda não receberam hoje"
                        className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded-lg bg-success text-white hover:bg-emerald-700 font-label text-label-lg transition-colors duration-state-change ease-state-change disabled:opacity-60"
                    >
                        {isTriggeringFlow ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                            <Send className="w-4 h-4" />
                        )}
                        <span>{isTriggeringFlow ? "Acionando..." : "Continuar disparos de hoje"}</span>
                    </button>

                    <button
                        type="button"
                        onClick={() => loadData(true)}
                        disabled={refreshing}
                        className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded-lg bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-lg transition-colors duration-state-change ease-state-change disabled:opacity-60"
                    >
                        {refreshing ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                            <RefreshCw className="w-4 h-4" />
                        )}
                        <span>Atualizar</span>
                    </button>
                </div>
            </header>

            {/* Top KPI Bar (4 columns) — Baseado em Clientes Ativos com Grupo UAZAPI + 2 msgs/cliente */}
            <section aria-label="Resumo do dia" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md items-stretch">
                <article className="h-full bg-light-surface border border-light-outline-variant rounded-md p-gutter-md flex flex-col justify-between gap-gutter-sm">
                    <header className="flex items-center justify-between gap-gutter-sm">
                        <h2 className="font-label text-label-sm text-light-on-surface-variant">Total de Clientes (UAZAPI)</h2>
                        <Users className="w-4 h-4 text-light-primary" />
                    </header>
                    <div className="flex items-baseline justify-between gap-2">
                        <p className="font-display text-display-lg text-light-on-surface tabular-nums">{dayStats.total}</p>
                        <span className="font-mono text-mono-sm px-2 py-0.5 rounded-full bg-light-primary-soft text-light-on-primary-soft tabular-nums">
                            {dayStats.msgsPrevistas} msgs
                        </span>
                    </div>
                    <p className="text-[11px] text-light-on-surface-variant">
                        Ativos com grupo configurado (2 msgs/cliente)
                    </p>
                </article>

                <article className="h-full bg-light-surface border border-light-outline-variant rounded-md p-gutter-md flex flex-col justify-between gap-gutter-sm">
                    <header className="flex items-center justify-between gap-gutter-sm">
                        <h2 className="font-label text-label-sm text-light-on-surface-variant">Disparados com Sucesso</h2>
                        <CheckCircle2 className="w-4 h-4 text-success" />
                    </header>
                    <div className="flex items-baseline justify-between gap-2">
                        <p className="font-display text-display-lg text-success tabular-nums">
                            {dayStats.sucessos}
                            <span className="text-base font-label text-light-on-surface-variant font-normal">/{dayStats.total}</span>
                        </p>
                        <span className="font-mono text-mono-sm px-2 py-0.5 rounded-full bg-success-container text-on-success-container tabular-nums">
                            {dayStats.percentualClientes}%
                        </span>
                    </div>
                    <div className="space-y-1">
                        <div className="w-full h-1.5 rounded-full bg-light-surface-container overflow-hidden">
                            <div
                                className="h-full bg-success rounded-full transition-all duration-300"
                                style={{ width: `${Math.min(100, dayStats.percentualMsgs)}%` }}
                            />
                        </div>
                        <p className="font-mono text-[11px] text-light-on-surface-variant tabular-nums">
                            {dayStats.msgsEnviadas}/{dayStats.msgsPrevistas} msgs (Rel: {dayStats.relatoriosEnviados} · Mel: {dayStats.melinaEnviadas})
                        </p>
                    </div>
                </article>

                <article className="h-full bg-light-surface border border-light-outline-variant rounded-md p-gutter-md flex flex-col justify-between gap-gutter-sm">
                    <header className="flex items-center justify-between gap-gutter-sm">
                        <h2 className="font-label text-label-sm text-light-on-surface-variant">Pendentes</h2>
                        <Clock className="w-4 h-4 text-warning" />
                    </header>
                    <div className="flex items-baseline justify-between gap-2">
                        <p className="font-display text-display-lg text-warning tabular-nums">{dayStats.pendentes}</p>
                        {dayStats.msgsRestantes > 0 && (
                            <span className="font-mono text-mono-sm px-2 py-0.5 rounded-full bg-warning-container text-on-warning-container tabular-nums">
                                -{dayStats.msgsRestantes} msgs
                            </span>
                        )}
                    </div>
                    <p className="text-[11px] text-light-on-surface-variant">
                        {dayStats.pendentes === 0
                            ? "Todos os clientes ativos disparados"
                            : `${dayStats.naoDisparados} não iniciado(s) · ${dayStats.pendentesFila} na fila`}
                    </p>
                </article>

                <article className="h-full bg-light-surface border border-light-outline-variant rounded-md p-gutter-md flex flex-col justify-between gap-gutter-sm">
                    <header className="flex items-center justify-between gap-gutter-sm">
                        <h2 className="font-label text-label-sm text-light-on-surface-variant">Falhas / Erros</h2>
                        <XCircle className="w-4 h-4 text-light-error" />
                    </header>
                    <p className="font-display text-display-lg text-light-error tabular-nums">{dayStats.falhas}</p>
                    <p className="text-[11px] text-light-on-surface-variant">
                        {dayStats.falhas > 0 ? "Requer conferência ou reenvio" : "Nenhuma falha registrada no dia"}
                    </p>
                </article>
            </section>

            {/* Main Split: Table (Left 8 cols) + Date History Rail (Right 4 cols) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg items-start">
                {/* Left: Filters + Table */}
                <section aria-label="Lista de disparos" className="lg:col-span-8 flex flex-col gap-gutter-md">
                    {/* Filter & Search Bar */}
                    <div className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
                        <div className="relative flex-1 min-w-[220px]">
                            <Search className="w-4 h-4 text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                                type="search"
                                placeholder="Buscar por cliente, grupo ou mensagem..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="w-full pl-10 pr-gutter-md py-gutter-sm rounded-lg bg-light-surface-container-low border border-light-outline-variant text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-1 focus:ring-light-primary outline-none"
                            />
                        </div>

                        <div role="tablist" aria-label="Filtrar por status" className="flex flex-wrap items-center gap-gutter-xs bg-light-surface-container-low p-gutter-xs rounded-full border border-light-outline-variant">
                            <button
                                type="button"
                                onClick={() => setStatusFilter("todos")}
                                className={cn(
                                    "px-gutter-md py-gutter-xs rounded-full font-label text-label-sm transition-colors duration-state-change",
                                    statusFilter === "todos"
                                        ? "bg-light-primary text-light-on-primary"
                                        : "text-light-on-surface-variant hover:text-light-on-surface"
                                )}
                            >
                                Todos ({dayItems.length})
                            </button>
                            <button
                                type="button"
                                onClick={() => setStatusFilter("sucesso")}
                                className={cn(
                                    "px-gutter-md py-gutter-xs rounded-full font-label text-label-sm transition-colors duration-state-change",
                                    statusFilter === "sucesso"
                                        ? "bg-light-primary text-light-on-primary"
                                        : "text-light-on-surface-variant hover:text-light-on-surface"
                                )}
                            >
                                Sucesso ({dayStats.registrosSucesso})
                            </button>
                            <button
                                type="button"
                                onClick={() => setStatusFilter("falha")}
                                className={cn(
                                    "px-gutter-md py-gutter-xs rounded-full font-label text-label-sm transition-colors duration-state-change",
                                    statusFilter === "falha"
                                        ? "bg-light-primary text-light-on-primary"
                                        : "text-light-on-surface-variant hover:text-light-on-surface"
                                )}
                            >
                                Falhas ({dayStats.registrosFalha})
                            </button>
                            <button
                                type="button"
                                onClick={() => setStatusFilter("pendente")}
                                className={cn(
                                    "px-gutter-md py-gutter-xs rounded-full font-label text-label-sm transition-colors duration-state-change",
                                    statusFilter === "pendente"
                                        ? "bg-light-primary text-light-on-primary"
                                        : "text-light-on-surface-variant hover:text-light-on-surface"
                                )}
                            >
                                Pendentes ({dayStats.registrosPendente + dayStats.naoDisparados})
                            </button>
                        </div>

                        {dayStats.registrosFalha + dayStats.registrosPendente > 0 && (
                            <button
                                type="button"
                                onClick={handleDispararPendentesDoDia}
                                disabled={isSendingBatch}
                                className="inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-lg bg-success text-white hover:bg-emerald-700 font-label text-label-sm transition-colors duration-state-change disabled:opacity-60"
                            >
                                {isSendingBatch ? (
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                    <Send className="w-4 h-4" />
                                )}
                                <span>Reenviar Pendentes/Falhas ({dayStats.registrosFalha + dayStats.registrosPendente})</span>
                            </button>
                        )}
                    </div>

                    {/* Data Table */}
                    <div className="bg-light-surface border border-light-outline-variant rounded-md overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                                <thead className="bg-light-surface-container border-b border-light-outline-variant">
                                    <tr>
                                        <th scope="col" className="px-gutter-md py-gutter-sm text-light-on-surface-variant uppercase font-label text-label-sm">Cliente &amp; Grupo</th>
                                        <th scope="col" className="px-gutter-md py-gutter-sm text-light-on-surface-variant uppercase font-label text-label-sm">Relatório</th>
                                        <th scope="col" className="px-gutter-md py-gutter-sm text-light-on-surface-variant uppercase font-label text-label-sm">Melina</th>
                                        <th scope="col" className="px-gutter-md py-gutter-sm text-light-on-surface-variant uppercase font-label text-label-sm">Horários</th>
                                        <th scope="col" className="px-gutter-md py-gutter-sm text-light-on-surface-variant uppercase font-label text-label-sm text-right">Ação</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-light-outline-variant">
                                    {loading ? (
                                        <tr>
                                            <td colSpan={5} className="py-12 text-center text-light-on-surface-variant">
                                                <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-light-primary" />
                                                Carregando registros...
                                            </td>
                                        </tr>
                                    ) : filteredItems.length > 0 || filteredMissingClients.length > 0 ? (
                                        <>
                                            {filteredItems.map((item) => {
                                                const relOk = item["mensagem_relatório_enviada"];
                                                const melOk = item.mensagem_melina_enviada;
                                                const isTotalmenteEnviado = relOk === true && melOk === true;
                                                const isSending = sendingId === item.id;
                                                const isDeleting = deletingId === item.id;

                                                return (
                                                    <tr key={item.id} className="hover:bg-light-primary-soft transition-colors duration-state-change">
                                                        {/* Cliente & Grupo */}
                                                        <td className="px-gutter-md py-gutter-md">
                                                            <div className="flex flex-col gap-gutter-xs">
                                                                <div className="flex items-center gap-gutter-sm">
                                                                    <span className="font-label text-label-lg text-light-on-surface">
                                                                        {item.cliente_enviado || "Sem Nome"}
                                                                    </span>
                                                                    <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                                                                        ID #{item.id}
                                                                    </span>
                                                                </div>
                                                                <span
                                                                    className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums truncate max-w-[260px]"
                                                                    title={item.telefone_grupo || ""}
                                                                >
                                                                    {item.telefone_grupo || "—"}
                                                                </span>
                                                            </div>
                                                        </td>

                                                        {/* Status Relatório */}
                                                        <td className="px-gutter-md py-gutter-md whitespace-nowrap">
                                                            {relOk === true ? (
                                                                <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-success-container text-on-success-container font-label text-label-sm">
                                                                    <CheckCircle2 className="w-3.5 h-3.5" /> Enviado
                                                                </span>
                                                            ) : relOk === false ? (
                                                                <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-light-error-container text-light-on-error-container font-label text-label-sm">
                                                                    <XCircle className="w-3.5 h-3.5" /> Falha
                                                                </span>
                                                            ) : (
                                                                <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-warning-container text-on-warning-container font-label text-label-sm">
                                                                    <Clock className="w-3.5 h-3.5" /> Pendente
                                                                </span>
                                                            )}
                                                        </td>

                                                        {/* Status Melina */}
                                                        <td className="px-gutter-md py-gutter-md whitespace-nowrap">
                                                            {melOk === true ? (
                                                                <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-success-container text-on-success-container font-label text-label-sm">
                                                                    <CheckCircle2 className="w-3.5 h-3.5" /> Enviado
                                                                </span>
                                                            ) : melOk === false ? (
                                                                <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-light-error-container text-light-on-error-container font-label text-label-sm">
                                                                    <XCircle className="w-3.5 h-3.5" /> Falha
                                                                </span>
                                                            ) : (
                                                                <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-warning-container text-on-warning-container font-label text-label-sm">
                                                                    <Clock className="w-3.5 h-3.5" /> Pendente
                                                                </span>
                                                            )}
                                                        </td>

                                                        {/* Horários */}
                                                        <td className="px-gutter-md py-gutter-md whitespace-nowrap">
                                                            {item.horario_mensagem_relatorio_enviada ? (
                                                                <div className="flex flex-col font-mono text-mono-sm text-light-on-surface-variant tabular-nums">
                                                                    <span>
                                                                        Rel:{" "}
                                                                        {new Date(item.horario_mensagem_relatorio_enviada).toLocaleTimeString(
                                                                            "pt-BR",
                                                                            { hour: "2-digit", minute: "2-digit" }
                                                                        )}
                                                                    </span>
                                                                    {item.horario_mensagem_melina_enviada && (
                                                                        <span>
                                                                            Mel:{" "}
                                                                            {new Date(item.horario_mensagem_melina_enviada).toLocaleTimeString(
                                                                                "pt-BR",
                                                                                { hour: "2-digit", minute: "2-digit" }
                                                                            )}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            ) : (
                                                                <span className="font-mono text-mono-sm text-light-outline">—</span>
                                                            )}
                                                        </td>

                                                        {/* Ações */}
                                                        <td className="px-gutter-md py-gutter-md text-right whitespace-nowrap">
                                                            <div className="inline-flex items-center gap-gutter-xs">
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setViewingItem(item)}
                                                                    className="inline-flex items-center gap-gutter-xs px-gutter-sm py-1.5 rounded-lg bg-light-primary-soft text-light-on-primary-soft hover:bg-light-secondary-container font-label text-label-sm transition-colors duration-state-change"
                                                                    title="Ver texto das mensagens"
                                                                >
                                                                    <Eye className="w-3.5 h-3.5" />
                                                                    <span>Ver</span>
                                                                </button>

                                                                {!isTotalmenteEnviado && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => handleDispararItem(item.id)}
                                                                        disabled={isSending}
                                                                        className="inline-flex items-center gap-gutter-xs px-gutter-sm py-1.5 rounded-lg bg-success text-white hover:bg-emerald-700 font-label text-label-sm transition-colors duration-state-change disabled:opacity-60"
                                                                        title="Disparar relatório e melina via UAZAPI"
                                                                    >
                                                                        {isSending ? (
                                                                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                                                        ) : (
                                                                            <Send className="w-3.5 h-3.5" />
                                                                        )}
                                                                        <span>Disparar</span>
                                                                    </button>
                                                                )}

                                                                {isMaster && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => handleDeleteItem(item.id)}
                                                                        disabled={isDeleting}
                                                                        aria-label={`Excluir ${item.cliente_enviado || item.id}`}
                                                                        className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-light-on-surface-variant hover:bg-light-error-container hover:text-light-on-error-container transition-colors duration-state-change"
                                                                        title="Remover registro"
                                                                    >
                                                                        {isDeleting ? (
                                                                            <Loader2 className="w-4 h-4 animate-spin" />
                                                                        ) : (
                                                                            <Trash2 className="w-4 h-4" />
                                                                        )}
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </td>
                                                    </tr>
                                                );
                                            })}

                                            {/* Clientes ativos com UAZAPI ainda sem registro de disparo nesta data */}
                                            {filteredMissingClients.map((client) => (
                                                <tr key={`missing-${client.id}`} className="bg-warning-container/25 hover:bg-warning-container/40 transition-colors">
                                                    <td className="px-gutter-md py-gutter-md">
                                                        <div className="flex flex-col gap-gutter-xs">
                                                            <div className="flex items-center gap-gutter-sm">
                                                                <span className="font-label text-label-lg text-light-on-surface">
                                                                    {client.name}
                                                                </span>
                                                                <span className="font-label text-[11px] px-2 py-0.5 rounded-full bg-warning-container text-on-warning-container">
                                                                    Sem disparo hoje
                                                                </span>
                                                            </div>
                                                            <span className="font-mono text-mono-sm text-light-on-surface-variant tabular-nums truncate max-w-[260px]">
                                                                {client.numeroGrupoWhatsapp}
                                                            </span>
                                                        </div>
                                                    </td>
                                                    <td className="px-gutter-md py-gutter-md whitespace-nowrap">
                                                        <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-warning-container text-on-warning-container font-label text-label-sm">
                                                            <Clock className="w-3.5 h-3.5" /> Não enviado
                                                        </span>
                                                    </td>
                                                    <td className="px-gutter-md py-gutter-md whitespace-nowrap">
                                                        <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-warning-container text-on-warning-container font-label text-label-sm">
                                                            <Clock className="w-3.5 h-3.5" /> Não enviado
                                                        </span>
                                                    </td>
                                                    <td className="px-gutter-md py-gutter-md whitespace-nowrap">
                                                        <span className="font-mono text-mono-sm text-light-outline">—</span>
                                                    </td>
                                                    <td className="px-gutter-md py-gutter-md text-right whitespace-nowrap">
                                                        <span className="font-label text-label-sm text-on-warning-container">
                                                            Aguardando automação
                                                        </span>
                                                    </td>
                                                </tr>
                                            ))}
                                        </>
                                    ) : (
                                        <tr>
                                            <td colSpan={5} className="py-12 text-center text-light-on-surface-variant text-body-md">
                                                Nenhum registro encontrado para este filtro/dia.
                                            </td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </section>

                {/* Right: Vertical Histórico de Disparos por Data */}
                <aside aria-label="Histórico de Disparos por Data" className="lg:col-span-4 bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
                    <div className="flex items-center justify-between gap-gutter-sm">
                        <div className="flex items-center gap-gutter-xs">
                            <CalendarIcon className="w-4 h-4 text-light-primary" />
                            <h2 className="font-title text-title-md text-light-on-surface">Histórico de Disparos</h2>
                        </div>
                    </div>

                    <label className="flex flex-col gap-gutter-xs">
                        <span className="font-label text-label-sm text-light-on-surface-variant">Selecionar data</span>
                        <input
                            type="date"
                            value={selectedDate}
                            onChange={(e) => setSelectedDate(e.target.value)}
                            className="px-gutter-md py-gutter-sm rounded-lg bg-light-surface-container-low border border-light-outline-variant font-mono text-mono-sm text-light-on-surface tabular-nums focus:border-light-primary focus:ring-1 focus:ring-light-primary outline-none cursor-pointer"
                        />
                    </label>

                    <div className="flex flex-col gap-gutter-sm max-h-[600px] overflow-y-auto pr-1">
                        {availableDates.length > 0 ? (
                            availableDates.map((dStr) => {
                                const isSelected = selectedDate === dStr;
                                const stats = datesMap[dStr];

                                const [ano, mes, dia] = dStr.split("-");
                                const dObj = new Date(Number(ano), Number(mes) - 1, Number(dia));
                                const weekday = dObj.toLocaleDateString("pt-BR", { weekday: "short" });
                                const isMonday = dObj.getDay() === 1;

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
                                            <div className="flex items-center gap-gutter-xs">
                                                <span
                                                    className={cn(
                                                        "font-label text-label-sm uppercase",
                                                        isSelected ? "text-light-on-primary-container/90" : "text-light-on-surface-variant"
                                                    )}
                                                >
                                                    {weekday}
                                                </span>
                                                {isMonday && (
                                                    <Star className={cn("w-3.5 h-3.5 fill-current", isSelected ? "text-warning-container" : "text-warning")} />
                                                )}
                                            </div>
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
                                                {stats.sucessos > 0 && (
                                                    <span className={isSelected ? "text-light-on-primary-container" : "text-on-success-container"}>
                                                        {stats.sucessos} ok
                                                    </span>
                                                )}
                                                {stats.falhas > 0 && (
                                                    <span className={isSelected ? "text-light-error-container" : "text-light-error"}>
                                                        {stats.falhas} erro
                                                    </span>
                                                )}
                                                {stats.pendentes > 0 && (
                                                    <span className={isSelected ? "text-warning-container" : "text-warning"}>
                                                        {stats.pendentes} pend
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </button>
                                );
                            })
                        ) : (
                            <p className="text-body-sm text-light-on-surface-variant py-3">
                                Nenhum disparo registrado ainda. Os registros criados pela automação aparecerão agrupados por dia aqui.
                            </p>
                        )}
                    </div>
                </aside>
            </div>

            {/* MODAL DE CONFIGURAÇÃO DO TOKEN (ADMIN MASTER APENAS) */}
            {isMaster && isTokenModalOpen && (
                <Modal
                    theme="light"
                    isOpen={isTokenModalOpen}
                    onClose={() => setIsTokenModalOpen(false)}
                    title="Configuração do Token UAZAPI"
                    className="max-w-lg"
                >
                    <div className="space-y-4">
                        <p className="text-body-sm text-light-on-surface-variant leading-relaxed">
                            O token abaixo é utilizado exclusivamente para autenticar o envio de mensagens de texto na
                            UAZAPI (<code className="text-light-primary font-mono text-mono-sm">https://designonline.uazapi.com/send/text</code>).
                            Apenas usuários administradores (Master) podem visualizar ou alterar esta chave.
                        </p>

                        <div>
                            <label className="block font-label text-label-sm text-light-on-surface mb-1.5">
                                Chave de API / Token
                            </label>
                            <Input
                                type="password"
                                value={uazapiToken}
                                onChange={(e) => setUazapiToken(e.target.value)}
                                placeholder="Insira o token da UAZAPI..."
                                className="bg-light-surface-container-low border-light-outline-variant text-light-on-surface font-mono text-mono-sm"
                            />
                        </div>

                        <div className="flex justify-end gap-2 pt-3 border-t border-light-outline-variant">
                            <button
                                type="button"
                                onClick={() => setIsTokenModalOpen(false)}
                                className="inline-flex items-center justify-center px-4 py-2 rounded-lg border border-light-outline-variant bg-light-surface text-light-on-surface hover:bg-light-surface-container font-label text-label-sm transition-colors"
                            >
                                Cancelar
                            </button>
                            <button
                                type="button"
                                onClick={handleSaveToken}
                                disabled={isSavingToken}
                                className="inline-flex items-center justify-center px-4 py-2 rounded-lg bg-[#0037B0] hover:bg-[#1D4ED8] text-white font-label text-label-sm font-semibold shadow-sm transition-colors disabled:opacity-50"
                            >
                                {isSavingToken ? <Loader2 className="w-4 h-4 animate-spin mr-1.5" /> : <Save className="w-4 h-4 mr-1.5" />}
                                Salvar Token
                            </button>
                        </div>
                    </div>
                </Modal>
            )}

            {/* MODAL DE VISUALIZAÇÃO DAS MENSAGENS */}
            {viewingItem && (
                <Modal
                    theme="light"
                    isOpen={!!viewingItem}
                    onClose={() => setViewingItem(null)}
                    title={viewingItem.cliente_enviado || "Visualização das Mensagens"}
                    className="max-w-xl"
                >
                    <div className="space-y-4">
                        <div className="flex items-center justify-between bg-light-surface-container-low px-3.5 py-2.5 rounded-lg border border-light-outline-variant text-body-sm">
                            <div className="flex items-center gap-2 min-w-0">
                                <Phone className="w-3.5 h-3.5 text-success shrink-0" />
                                <span className="text-light-on-surface-variant">Grupo WhatsApp:</span>
                                <span className="text-light-on-surface font-mono text-mono-sm truncate">
                                    {viewingItem.telefone_grupo || "Não informado"}
                                </span>
                            </div>
                            <span className="font-mono text-mono-sm text-light-on-surface-variant shrink-0 ml-2">ID #{viewingItem.id}</span>
                        </div>

                        <div className="space-y-1.5">
                            <div className="flex items-center justify-between px-1">
                                <span className="font-label text-label-sm text-light-on-surface-variant uppercase flex items-center gap-1.5">
                                    <FileText className="w-3.5 h-3.5 text-light-primary" /> 1. Lista de Veículos
                                </span>
                                {viewingItem["mensagem_relatório_enviada"] ? (
                                    <span className="font-label text-label-sm text-on-success-container bg-success-container px-2 py-0.5 rounded-full">
                                        Enviada
                                    </span>
                                ) : (
                                    <span className="font-label text-label-sm text-on-warning-container bg-warning-container px-2 py-0.5 rounded-full">
                                        Pendente
                                    </span>
                                )}
                            </div>
                            <div className="bg-[#0b141a] border border-slate-800 rounded-xl rounded-tl-sm p-4 text-[13px] leading-relaxed text-[#e9edef] max-h-56 overflow-y-auto whitespace-pre-wrap font-body">
                                {viewingItem.mensagem_relatorio || <span className="text-slate-400 italic">Sem mensagem de relatório</span>}
                            </div>
                        </div>

                        <div className="space-y-1.5">
                            <div className="flex items-center justify-between px-1">
                                <span className="font-label text-label-sm text-light-on-surface-variant uppercase flex items-center gap-1.5">
                                    <UserCheck className="w-3.5 h-3.5 text-light-primary" /> 2. Mensagem da Atendente
                                </span>
                                {viewingItem.mensagem_melina_enviada ? (
                                    <span className="font-label text-label-sm text-on-success-container bg-success-container px-2 py-0.5 rounded-full">
                                        Enviada
                                    </span>
                                ) : (
                                    <span className="font-label text-label-sm text-on-warning-container bg-warning-container px-2 py-0.5 rounded-full">
                                        Pendente
                                    </span>
                                )}
                            </div>
                            <div className="bg-[#0b141a] border border-slate-800 rounded-xl rounded-tl-sm p-4 text-[13px] leading-relaxed text-[#e9edef] whitespace-pre-wrap font-body">
                                {viewingItem.mensagem_melina || <span className="text-slate-400 italic">Sem mensagem da atendente</span>}
                            </div>
                        </div>

                        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-light-outline-variant">
                            <button
                                type="button"
                                onClick={() => setViewingItem(null)}
                                className="inline-flex items-center justify-center px-4 py-2 rounded-lg border border-light-outline-variant bg-light-surface text-light-on-surface hover:bg-light-surface-container font-label text-label-sm transition-colors"
                            >
                                Fechar
                            </button>

                            {!(viewingItem["mensagem_relatório_enviada"] && viewingItem.mensagem_melina_enviada) && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        const id = viewingItem.id;
                                        setViewingItem(null);
                                        handleDispararItem(id);
                                    }}
                                    className="inline-flex items-center justify-center px-4 py-2 rounded-lg bg-success hover:bg-emerald-700 text-white font-label text-label-sm font-semibold shadow-sm transition-colors"
                                >
                                    <Send className="w-3.5 h-3.5 mr-1.5" />
                                    Disparar Agora
                                </button>
                            )}
                        </div>
                    </div>
                </Modal>
            )}
        </div>
    );
}
