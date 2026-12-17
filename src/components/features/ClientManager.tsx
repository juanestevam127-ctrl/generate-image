"use client";

import React, { useState, useEffect, useMemo } from "react";
import { Plus, Trash, Edit, Save, X, Type, Image as ImageIcon, ArrowUp, ArrowDown, CheckSquare, Search, Filter } from "lucide-react";
import { useStore, Client, ColumnDefinition, ColumnType, ClientLayout } from "@/lib/store-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Card, CardContent } from "@/components/ui/card";
import { uploadFile } from "@/lib/supabase";
import { Loader2, Upload } from "lucide-react";
import { cn } from "@/lib/utils";
import { getNextDivisaoAction, fetchMetaAccountNameAction } from "@/app/actions/clients";
import { SocialAccount } from "@/lib/socialAccounts";
import { ClientLayoutsEditor } from "./ClientLayoutsEditor";

export function ClientManager() {
    const { clients, addClient, updateClient, deleteClient } = useStore();
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editingClient, setEditingClient] = useState<Client | null>(null);

    // Filtros da Lista de Clientes
    const [searchFilter, setSearchFilter] = useState("");
    const [statusFilter, setStatusFilter] = useState<"todos" | "ativos" | "inativos">("todos");

    // Form State
    const [name, setName] = useState("");
    const [webhookUrl, setWebhookUrl] = useState("");
    const [webhookPostagens, setWebhookPostagens] = useState("");
    const [prompt, setPrompt] = useState("");
    const [captionTemplate, setCaptionTemplate] = useState("");
    const [pastaVeiculos, setPastaVeiculos] = useState("🚗 Artes | Veículos");
    const [facebookId, setFacebookId] = useState("");
    const [instagramId, setInstagramId] = useState("");
    const [token, setToken] = useState("");
    const [primaryAccountName, setPrimaryAccountName] = useState("");
    const [extraSocialAccounts, setExtraSocialAccounts] = useState<SocialAccount[]>([]);
    const [fetchingMetaNameFor, setFetchingMetaNameFor] = useState<string | null>(null);
    const [columns, setColumns] = useState<ColumnDefinition[]>([]);
    const [layouts, setLayouts] = useState<ClientLayout[]>([]);
    const [nextGroupAndSchedule, setNextGroupAndSchedule] = useState<{ divisao_developrs: number; horario_developers: string } | null>(null);
    const [guideStories, setGuideStories] = useState("");
    const [guideStoriesSegSab, setGuideStoriesSegSab] = useState("");
    const [guideStoriesSegunda, setGuideStoriesSegunda] = useState("");
    const [guideStoriesSabado, setGuideStoriesSabado] = useState("");
    const [guideFeed, setGuideFeed] = useState("");
    const [clienteAtivo, setClienteAtivo] = useState(true);
    const [storiesQuartaSextaDomingo, setStoriesQuartaSextaDomingo] = useState(true);
    const [isUploading, setIsUploading] = useState<{ stories: boolean; storiesSegSab: boolean; storiesSegunda: boolean; storiesSabado: boolean; feed: boolean }>({ stories: false, storiesSegSab: false, storiesSegunda: false, storiesSabado: false, feed: false });
    const [idClickup, setIdClickup] = useState("");
    const [clickupTarefaId, setClickupTarefaId] = useState("");
    const [webhookStoriesSegQuarSex, setWebhookStoriesSegQuarSex] = useState("");
    const [integracaoTipo, setIntegracaoTipo] = useState("none");
    const [olxAuth, setOlxAuth] = useState("");
    const [bndvExternalKey, setBndvExternalKey] = useState("");
    const [bndvPassword, setBndvPassword] = useState("");
    const [bndvCustomerKey, setBndvCustomerKey] = useState("");
    const [boomToken, setBoomToken] = useState("");
    const [boomCustomerKey, setBoomCustomerKey] = useState("");
    const [boomUrl, setBoomUrl] = useState("");
    const [lojaConectadaToken, setLojaConectadaToken] = useState("");
    const [autocertoUsername, setAutocertoUsername] = useState("");
    const [autocertoPassword, setAutocertoPassword] = useState("");
    const [autocertoXmlUrl, setAutocertoXmlUrl] = useState("");
    const [revendaMaisUrl, setRevendaMaisUrl] = useState("");
    const [nocodbInstancia, setNocodbInstancia] = useState("");
    const [nomeGrupoWhatsapp, setNomeGrupoWhatsapp] = useState("");
    const [numeroGrupoWhatsapp, setNumeroGrupoWhatsapp] = useState("");
    const [uazapiGroups, setUazapiGroups] = useState<{ name: string; jid: string }[]>([]);
    const [isLoadingUazapiGroups, setIsLoadingUazapiGroups] = useState(false);
    const [activeTab, setActiveTab] = useState("geral");

    // NocoDB State
    const [nocoBases, setNocoBases] = useState<{ id: string; title: string }[]>([]);
    const [isLoadingNocoBases, setIsLoadingNocoBases] = useState(false);
    const [nocoTables, setNocoTables] = useState<{ id: string; title: string }[]>([]);
    const [isLoadingNocoTables, setIsLoadingNocoTables] = useState(false);
    const [nocoInstancias, setNocoInstancias] = useState<string[]>([]);
    const [isLoadingNocoInstancias, setIsLoadingNocoInstancias] = useState(false);

    // Clickup Clients data
    const [clickupClients, setClickupClients] = useState<{id: string, name: string}[]>([]);
    const [isLoadingClickup, setIsLoadingClickup] = useState(false);

    // Fetch NocoDB Bases
    useEffect(() => {
        if (integracaoTipo === "NOCODB" && nocoBases.length === 0) {
            setIsLoadingNocoBases(true);
            import("@/app/actions/estoque").then(({ getNocoDbBasesAction }) => {
                getNocoDbBasesAction().then(res => {
                    if (res.success && res.data) setNocoBases(res.data);
                }).finally(() => setIsLoadingNocoBases(false));
            });
        }
    }, [integracaoTipo, nocoBases.length]);

    // Fetch NocoDB Tables when Base changes
    useEffect(() => {
        if (integracaoTipo === "NOCODB" && boomCustomerKey) {
            setIsLoadingNocoTables(true);
            import("@/app/actions/estoque").then(({ getNocoDbTablesAction }) => {
                getNocoDbTablesAction(boomCustomerKey).then(res => {
                    if (res.success && res.data) setNocoTables(res.data);
                }).finally(() => setIsLoadingNocoTables(false));
            });
        } else {
            setNocoTables([]);
        }
    }, [integracaoTipo, boomCustomerKey]);

    // Fetch distinct 'instancia' values when NocoDB Base + Tables change
    useEffect(() => {
        if (integracaoTipo === "NOCODB" && boomCustomerKey && revendaMaisUrl) {
            setIsLoadingNocoInstancias(true);
            import("@/app/actions/estoque").then(({ getNocoDbInstanciasAction }) => {
                getNocoDbInstanciasAction(boomCustomerKey, revendaMaisUrl).then(res => {
                    if (res.success && res.data) setNocoInstancias(res.data);
                    else setNocoInstancias([]);
                }).finally(() => setIsLoadingNocoInstancias(false));
            });
        } else {
            setNocoInstancias([]);
        }
    }, [integracaoTipo, boomCustomerKey, revendaMaisUrl]);

    // Fetch ClickUp Clients on mount
    useEffect(() => {
        let mounted = true;
        const fetchClickup = async () => {
            setIsLoadingClickup(true);
            const { getClickupClientsAction } = await import("@/app/actions/clickup");
            const res = await getClickupClientsAction();
            if (mounted && res.success && res.data) {
                setClickupClients(res.data);
            }
            if (mounted) setIsLoadingClickup(false);
        };
        const fetchUazapiGroups = async () => {
            setIsLoadingUazapiGroups(true);
            const { getUazapiGroupsAction } = await import("@/app/actions/clients");
            const res = await getUazapiGroupsAction();
            if (mounted && res.success && res.data) {
                setUazapiGroups(res.data);
            }
            if (mounted) setIsLoadingUazapiGroups(false);
        };
        fetchClickup();
        fetchUazapiGroups();
        return () => { mounted = false; };
    }, []);

    const openNewClientModal = () => {
        setEditingClient(null);
        setName("");
        setWebhookUrl("");
        setWebhookPostagens("");
        setPrompt("");
        setCaptionTemplate("");
        setPastaVeiculos("🚗 Artes | Veículos");
        setFacebookId("");
        setInstagramId("");
        setToken("");
        setPrimaryAccountName("");
        setExtraSocialAccounts([]);
        setGuideStories("");
        setGuideStoriesSegSab("");
        setGuideStoriesSegunda("");
        setGuideStoriesSabado("");
        setGuideFeed("");
        setClienteAtivo(true);
        setStoriesQuartaSextaDomingo(true);
        setIdClickup("");
        setWebhookStoriesSegQuarSex("");
        setIntegracaoTipo("none");
        setOlxAuth("");
        setBndvExternalKey("");
        setBndvPassword("");
        setBndvCustomerKey("");
        setBoomToken("");
        setBoomCustomerKey("");
        setBoomUrl("");
        setLojaConectadaToken("");
        setAutocertoUsername("");
        setAutocertoPassword("");
        setAutocertoXmlUrl("");
        setRevendaMaisUrl("");
        setNocodbInstancia("");
        setNomeGrupoWhatsapp("");
        setNumeroGrupoWhatsapp("");
        setColumns([{ id: crypto.randomUUID(), name: "Título", type: "text" }]); // Default column
        setLayouts([]);
        setIsModalOpen(true);
        
        // Fetch next division for display
        getNextDivisaoAction().then(res => {
            if (res.success && res.data) setNextGroupAndSchedule(res.data);
        });
    };

    const openEditClientModal = (client: Client) => {
        setEditingClient(client);
        setName(client.name);
        setWebhookUrl(client.webhookUrl);
        setWebhookPostagens(client.webhookPostagens || "");
        setPrompt(client.prompt || "");
        setCaptionTemplate(client.captionTemplate || "");
        setPastaVeiculos(client.pasta_veiculos || "🚗 Artes | Veículos");
        setFacebookId(client.facebookId || "");
        setInstagramId(client.instagramId || "");
        setToken(client.token || "");
        const existingSocials = Array.isArray(client.contasSociais) ? client.contasSociais : [];
        const primarySocialMeta = existingSocials.find(a => a && a.isPrimary);
        setPrimaryAccountName(primarySocialMeta?.nome || "");
        setExtraSocialAccounts(
            existingSocials
                .filter(a => a && !a.isPrimary)
                .map((a, idx) => ({
                    id: a.id || `extra-${Date.now()}-${idx}`,
                    nome: a.nome || "",
                    facebookId: a.facebookId || "",
                    instagramId: a.instagramId || "",
                    token: a.token || "",
                    isPrimary: false
                }))
        );
        setGuideStories(client.guideStories || "");
        setGuideStoriesSegSab(client.guideStoriesSegSab || "");
        setGuideStoriesSegunda(client.guideStoriesSegunda || "");
        setGuideStoriesSabado(client.guideStoriesSabado || "");
        setGuideFeed(client.guideFeed || "");
        setClienteAtivo(client.clienteAtivo ?? true);
        setStoriesQuartaSextaDomingo(client.storiesQuartaSextaDomingo ?? (client.clienteAtivo !== false));
        setIdClickup(client.idClickup || "");
        setClickupTarefaId(client.clickupTarefaId || "");
        setWebhookStoriesSegQuarSex(client.webhookStoriesSegQuarSex || "");
        setIntegracaoTipo(client.integracaoTipo || "none");
        setOlxAuth(client.olxAuth || "");
        setBndvExternalKey(client.bndvExternalKey || "");
        setBndvPassword(client.bndvPassword || "");
        setBndvCustomerKey(client.bndvCustomerKey || "");
        setBoomToken(client.boomToken || "");
        setBoomCustomerKey(client.boomCustomerKey || "");
        setBoomUrl(client.boomUrl || "");
        setLojaConectadaToken(client.lojaConectadaToken || "");
        setAutocertoUsername(client.autocertoUsername || "");
        setAutocertoPassword(client.autocertoPassword || "");
        setAutocertoXmlUrl(client.autocertoXmlUrl || "");
        setRevendaMaisUrl(client.revendaMaisUrl || "");
        setNocodbInstancia(client.nocodbInstancia || "");
        setNomeGrupoWhatsapp(client.nomeGrupoWhatsapp || "");
        setNumeroGrupoWhatsapp(client.numeroGrupoWhatsapp || "");
        setColumns([...client.columns]);
        setLayouts(client.layouts ? [...client.layouts] : []);
        setIsUploading({ stories: false, storiesSegSab: false, storiesSegunda: false, storiesSabado: false, feed: false });
        setIsModalOpen(true);
    };

    const handleFetchMetaName = async (targetId: string, fbId: string, igId: string, tk: string) => {
        setFetchingMetaNameFor(targetId);
        try {
            const res = await fetchMetaAccountNameAction({
                facebookId: fbId,
                instagramId: igId,
                token: tk
            });
            if (res.success && res.name) {
                if (targetId === "principal") {
                    setPrimaryAccountName(res.name);
                } else {
                    setExtraSocialAccounts(prev =>
                        prev.map(acc => acc.id === targetId ? { ...acc, nome: res.name! } : acc)
                    );
                }
            } else {
                alert(res.error || "Não foi possível obter o nome na Meta. Digite manualmente.");
            }
        } catch (err: any) {
            alert("Erro ao consultar Meta: " + err.message);
        } finally {
            setFetchingMetaNameFor(null);
        }
    };

    const handleAddExtraSocialAccount = () => {
        setExtraSocialAccounts(prev => [
            ...prev,
            {
                id: crypto.randomUUID(),
                nome: "",
                facebookId: "",
                instagramId: "",
                token: "",
                isPrimary: false
            }
        ]);
    };

    const handleUpdateExtraSocialAccount = (id: string, field: keyof SocialAccount, value: string) => {
        setExtraSocialAccounts(prev =>
            prev.map(acc => acc.id === id ? { ...acc, [field]: value } : acc)
        );
    };

    const handleRemoveExtraSocialAccount = (id: string) => {
        setExtraSocialAccounts(prev => prev.filter(acc => acc.id !== id));
    };

    const handleSave = async () => {
        if (!name) return alert("Preencha o nome do cliente");

        const FIXED_WEBHOOK = "https://wordpress-n8n-webhook.5rqumh.easypanel.host/webhook/autodesign-geracao-imagens";

        const cleanedExtras = extraSocialAccounts
            .filter(a => a.nome.trim() || a.facebookId.trim() || a.instagramId.trim() || a.token.trim())
            .map((a, idx) => ({
                id: a.id || crypto.randomUUID(),
                nome: a.nome.trim() || `Página ${idx + 2}`,
                facebookId: a.facebookId.trim(),
                instagramId: a.instagramId.trim(),
                token: a.token.trim(),
                isPrimary: false
            }));

        const contasSociaisToSave: SocialAccount[] = [];
        if (primaryAccountName.trim() || cleanedExtras.length > 0) {
            contasSociaisToSave.push({
                id: "principal",
                nome: primaryAccountName.trim() || `${name.trim()} (Principal)`,
                facebookId: facebookId.trim(),
                instagramId: instagramId.trim(),
                token: token.trim(),
                isPrimary: true
            });
            contasSociaisToSave.push(...cleanedExtras);
        }

        const clientData = {
            name,
            webhookUrl: FIXED_WEBHOOK,
            webhookPostagens,
            prompt,
            captionTemplate,
            pasta_veiculos: pastaVeiculos,
            facebookId,
            instagramId,
            token,
            contasSociais: contasSociaisToSave,
            guideStories,
            guideStoriesSegSab,
            guideStoriesSegunda,
            guideStoriesSabado,
            guideFeed,
            clienteAtivo,
            storiesQuartaSextaDomingo,
            idClickup,
            clickupTarefaId,
            webhookStoriesSegQuarSex: "",
            integracaoTipo,
            olxAuth,
            bndvExternalKey,
            bndvPassword,
            bndvCustomerKey,
            boomToken,
            boomCustomerKey,
            boomUrl,
            lojaConectadaToken,
            autocertoUsername,
            autocertoPassword,
            autocertoXmlUrl,
            revendaMaisUrl,
            nocodbInstancia,
            nomeGrupoWhatsapp,
            numeroGrupoWhatsapp,
            columns: columns.filter((c) => c.name.trim() !== ""),
            layouts: layouts.map(l => ({
                ...l,
                columns: l.columns.filter((c) => c.name.trim() !== "")
            })),
        };

        try {
            if (editingClient) {
                await updateClient(editingClient.id, clientData);
            } else {
                await addClient(clientData);
            }
            setIsModalOpen(false);
        } catch (error) {
            console.error("Save Client Error:", error);
            alert("Erro ao salvar cliente.");
        }
    };

    const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>, type: 'stories' | 'storiesSegSab' | 'storiesSegunda' | 'storiesSabado' | 'feed') => {
        const file = e.target.files?.[0];
        if (!file) return;

        setIsUploading(prev => ({ ...prev, [type]: true }));
        try {
            const url = await uploadFile(file, 'imagens-sem-exclusao');
            if (url) {
                if (type === 'stories') setGuideStories(url);
                else if (type === 'storiesSegSab') setGuideStoriesSegSab(url);
                else if (type === 'storiesSegunda') setGuideStoriesSegunda(url);
                else if (type === 'storiesSabado') setGuideStoriesSabado(url);
                else setGuideFeed(url);
            }
        } catch (error) {
            console.error("Upload Error:", error);
            alert("Erro ao subir imagem.");
        } finally {
            setIsUploading(prev => ({ ...prev, [type]: false }));
        }
    };

    // Column Management
    const addColumn = (type: ColumnType) => {
        setColumns([
            ...columns,
            { id: crypto.randomUUID(), name: `Nova Coluna (${type})`, type },
        ]);
    };

    const updateColumn = (id: string, updates: Partial<ColumnDefinition>) => {
        setColumns((prev) =>
            prev.map((c) => (c.id === id ? { ...c, ...updates } : c))
        );
    };

    const removeColumn = (id: string) => {
        setColumns((prev) => prev.filter((c) => c.id !== id));
    };

    const moveColumn = (index: number, direction: "up" | "down") => {
        const newColumns = [...columns];
        const targetIndex = direction === "up" ? index - 1 : index + 1;
        if (targetIndex >= 0 && targetIndex < newColumns.length) {
            [newColumns[index], newColumns[targetIndex]] = [newColumns[targetIndex], newColumns[index]];
            setColumns(newColumns);
        }
    };

    // Estatísticas de clientes
    const totalAtivos = useMemo(() => clients.filter(c => c.clienteAtivo !== false).length, [clients]);
    const totalInativos = useMemo(() => clients.filter(c => c.clienteAtivo === false).length, [clients]);
    const totalGeral = clients.length;

    // Clientes filtrados
    const filteredClients = useMemo(() => {
        return [...clients]
            .filter(c => {
                // Filtro de status
                if (statusFilter === "ativos" && c.clienteAtivo === false) return false;
                if (statusFilter === "inativos" && c.clienteAtivo !== false) return false;

                // Filtro de pesquisa por nome
                if (searchFilter.trim()) {
                    const term = searchFilter.toLowerCase();
                    return c.name.toLowerCase().includes(term);
                }
                return true;
            })
            .sort((a, b) => a.name.localeCompare(b.name));
    }, [clients, statusFilter, searchFilter]);

    return (
        <section className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg space-y-6 shadow-xs">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div>
                    <h2 className="font-headline text-headline-md text-light-on-surface">
                        Gerenciamento de Clientes
                    </h2>
                    {/* Contadores de Clientes */}
                    <div className="flex flex-wrap items-center gap-3 mt-1.5 text-xs text-light-on-surface-variant">
                        <span>Total: <strong className="text-light-on-surface font-mono">{totalGeral}</strong></span>
                        <span>•</span>
                        <span className="flex items-center gap-1">
                            <span className="w-2 h-2 rounded-full bg-success"></span>
                            Ativos: <strong className="text-on-success-container font-mono">{totalAtivos}</strong>
                        </span>
                        <span>•</span>
                        <span className="flex items-center gap-1">
                            <span className="w-2 h-2 rounded-full bg-light-error"></span>
                            Inativos: <strong className="text-light-error font-mono">{totalInativos}</strong>
                        </span>
                    </div>
                </div>

                <button
                    type="button"
                    onClick={openNewClientModal}
                    className="inline-flex items-center gap-2 px-gutter-md py-gutter-sm rounded bg-[#0037B0] hover:bg-[#1D4ED8] text-white font-label text-label-lg transition-colors"
                >
                    <Plus className="w-4 h-4" />
                    <span>Novo Cliente</span>
                </button>
            </div>

            {/* Barra de Filtros e Busca */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-light-surface-container-low p-3 rounded-lg border border-light-outline-variant">
                {/* Campo de Busca */}
                <div className="relative w-full sm:w-80">
                    <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-light-on-surface-variant pointer-events-none" />
                    <input
                        value={searchFilter}
                        onChange={(e) => setSearchFilter(e.target.value)}
                        placeholder="Buscar por nome do cliente..."
                        className="w-full pl-9 pr-8 h-9 rounded border border-light-outline-variant bg-light-surface text-xs text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-1 focus:ring-light-primary outline-none"
                    />
                    {searchFilter && (
                        <button
                            type="button"
                            onClick={() => setSearchFilter("")}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-light-on-surface-variant hover:text-light-on-surface"
                        >
                            <X size={14} />
                        </button>
                    )}
                </div>

                {/* Filtro por Status */}
                <div className="flex bg-light-surface p-1 rounded-lg border border-light-outline-variant self-stretch sm:self-auto justify-center gap-1">
                    <button
                        type="button"
                        onClick={() => setStatusFilter("todos")}
                        className={`px-3 py-1.5 text-xs font-bold rounded-md transition-colors ${statusFilter === "todos" ? "bg-[#0037B0] text-white" : "text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-container"}`}
                    >
                        Todos ({totalGeral})
                    </button>
                    <button
                        type="button"
                        onClick={() => setStatusFilter("ativos")}
                        className={`px-3 py-1.5 text-xs font-bold rounded-md transition-colors ${statusFilter === "ativos" ? "bg-success text-white" : "text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-container"}`}
                    >
                        Ativos ({totalAtivos})
                    </button>
                    <button
                        type="button"
                        onClick={() => setStatusFilter("inativos")}
                        className={`px-3 py-1.5 text-xs font-bold rounded-md transition-colors ${statusFilter === "inativos" ? "bg-light-error text-white" : "text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-container"}`}
                    >
                        Inativos ({totalInativos})
                    </button>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-md">
                {filteredClients.map((client) => (
                    <article key={client.id} className="relative group bg-light-surface-container-low border border-light-outline-variant hover:border-light-primary rounded-md p-gutter-md transition-colors flex flex-col">
                        <div className="flex justify-between items-start gap-2 mb-2">
                            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                <h3 className="font-title text-title-md text-light-on-surface truncate">{client.name}</h3>
                                {client.clienteAtivo === false ? (
                                    <span className="text-[10px] bg-light-error-container text-light-on-error-container px-2 py-0.5 rounded border border-red-200 uppercase font-bold">Inativo</span>
                                ) : (
                                    client.storiesQuartaSextaDomingo !== false && (
                                        <span className="text-[10px] bg-light-primary-soft text-light-on-primary-soft px-2 py-0.5 rounded border border-light-secondary-container uppercase font-bold" title="Stories Qua/Sex/Dom Ativo">
                                            Qua/Sex/Dom
                                        </span>
                                    )
                                )}
                            </div>
                            <div className="flex space-x-1 shrink-0">
                                <button
                                    type="button"
                                    className="h-8 w-8 rounded flex items-center justify-center text-light-on-surface-variant hover:text-light-primary hover:bg-light-primary-soft transition-colors"
                                    onClick={() => openEditClientModal(client)}
                                    title="Editar cliente"
                                >
                                    <Edit size={15} />
                                </button>
                                <button
                                    type="button"
                                    className="h-8 w-8 rounded flex items-center justify-center text-light-on-surface-variant hover:text-light-error hover:bg-light-error-container transition-colors"
                                    onClick={() => {
                                        if (confirm("Excluir cliente?")) deleteClient(client.id);
                                    }}
                                    title="Excluir cliente"
                                >
                                    <Trash size={15} />
                                </button>
                            </div>
                        </div>
                        <p className="text-xs text-light-on-surface-variant truncate mb-3" title={client.webhookUrl}>
                            Webhook: {client.webhookUrl || "—"}
                        </p>
                        <div className="flex flex-wrap gap-1.5 mb-3">
                            {client.layouts && client.layouts.length > 0 ? (
                                client.layouts.map((lay) => (
                                    <span key={lay.id} className="inline-flex items-center px-2 py-0.5 rounded-md bg-light-primary-soft text-xs text-light-on-primary-soft border border-light-secondary-container font-medium">
                                        <span className="w-1.5 h-1.5 rounded-full bg-light-primary mr-1.5" />
                                        {lay.nome} ({lay.tipo})
                                    </span>
                                ))
                            ) : (
                                client.columns.map((col) => (
                                    <span key={col.id} className="inline-flex items-center px-2 py-0.5 rounded-md bg-light-surface text-xs text-light-on-surface-variant border border-light-outline-variant">
                                        {col.type === "image" ? <ImageIcon size={10} className="mr-1 text-light-primary" /> :
                                            col.type === "checkbox" ? <CheckSquare size={10} className="mr-1 text-success" /> :
                                                <Type size={10} className="mr-1 text-light-secondary" />}
                                        {col.name}
                                    </span>
                                ))
                            )}
                        </div>

                        {client.divisao_developrs && (
                            <div className="mt-auto pt-3 border-t border-light-outline-variant flex justify-between items-center">
                                <span className="text-[10px] text-light-on-surface-variant uppercase font-bold tracking-wider">Divisão Developers</span>
                                <div className="flex gap-1.5">
                                    <span className="px-2 py-0.5 rounded-full bg-light-primary-soft text-light-on-primary-soft text-xs font-bold border border-light-secondary-container">
                                        Grupo {client.divisao_developrs}
                                    </span>
                                    {client.horario_developers && (
                                        <span className="px-2 py-0.5 rounded-full bg-success-container text-on-success-container text-xs font-bold border border-emerald-200">
                                            {client.horario_developers}
                                        </span>
                                    )}
                                </div>
                            </div>
                        )}
                    </article>
                ))}
                {clients.length === 0 && (
                    <div className="col-span-full py-12 text-center text-light-on-surface-variant border border-dashed border-light-outline-variant rounded-md">
                        Nenhum cliente cadastrado.
                    </div>
                )}
            </div>

            {/* Edit/Create Modal */}
            <Modal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                title={editingClient ? "Editar Cliente" : "Novo Cliente"}
                className="max-w-6xl w-[95vw] h-[95vh]"
            >
                <div className="space-y-6 h-full overflow-y-auto pr-2 custom-scrollbar">
                    {!editingClient && nextGroupAndSchedule && (
                        <div className="bg-light-primary-soft border border-light-secondary-container rounded-lg p-3 flex items-center justify-between">
                            <span className="text-sm text-light-primary font-medium tracking-tight">Este cliente será adicionado ao:</span>
                            <div className="flex gap-2">
                                <span className="bg-indigo-600 text-white px-3 py-1 rounded-full text-xs font-bold shadow-lg shadow-indigo-900/20 animate-pulse">
                                    Grupo {nextGroupAndSchedule.divisao_developrs}
                                </span>
                                <span className="bg-emerald-600 text-white px-3 py-1 rounded-full text-xs font-bold shadow-lg shadow-emerald-900/20 animate-pulse">
                                    {nextGroupAndSchedule.horario_developers}
                                </span>
                            </div>
                        </div>
                    )}
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2 col-span-2">
                            <label className="text-xs uppercase text-muted-foreground font-bold">Nome do Cliente</label>
                            <Input
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                placeholder="Ex: Nike"
                            />
                        </div>
                        <div className="space-y-2">
                            <label className="text-xs uppercase text-muted-foreground font-bold flex items-center justify-between">
                                <span>Nome Grupo WhatsApp</span>
                                {isLoadingUazapiGroups && <span className="text-[10px] text-light-primary font-normal animate-pulse">Carregando grupos Uazapi...</span>}
                            </label>
                            <div className="space-y-1.5">
                                <select
                                    value={uazapiGroups.some(g => g.name === nomeGrupoWhatsapp) ? nomeGrupoWhatsapp : ""}
                                    onChange={(e) => {
                                        const selectedName = e.target.value;
                                        setNomeGrupoWhatsapp(selectedName);
                                        const found = uazapiGroups.find(g => g.name === selectedName);
                                        if (found) {
                                            setNumeroGrupoWhatsapp(found.jid);
                                        }
                                    }}
                                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                    <option value="">-- Selecionar da Uazapi --</option>
                                    {uazapiGroups.map((g, idx) => (
                                        <option key={`${g.jid}-${idx}`} value={g.name}>{g.name}</option>
                                    ))}
                                </select>
                                <Input
                                    value={nomeGrupoWhatsapp}
                                    onChange={(e) => setNomeGrupoWhatsapp(e.target.value)}
                                    placeholder="Ou digite o nome do grupo..."
                                    className="text-xs"
                                />
                            </div>
                        </div>
                        <div className="space-y-2">
                            <label className="text-xs uppercase text-muted-foreground font-bold">Número Grupo WhatsApp (JID)</label>
                            <Input
                                value={numeroGrupoWhatsapp}
                                onChange={(e) => setNumeroGrupoWhatsapp(e.target.value)}
                                placeholder="Ex: 120363411569517157@g.us"
                            />
                        </div>
                        <div className="space-y-2">
                            <label className="text-xs uppercase text-muted-foreground font-bold">Vincular com ClickUp (Serviços)</label>
                            <select
                                value={clickupTarefaId}
                                onChange={(e) => {
                                    const val = e.target.value;
                                    setClickupTarefaId(val);
                                    setIdClickup(val);
                                }}
                                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                                disabled={isLoadingClickup}
                            >
                                <option value="">Não vincular</option>
                                {clickupClients.map(c => (
                                    <option key={c.id} value={c.id}>{c.name}</option>
                                ))}
                            </select>
                        </div>
                        <div className="space-y-2">
                            <label className="text-xs uppercase text-muted-foreground font-bold">ClickUp ID (ID da Tarefa)</label>
                            <Input
                                value={idClickup}
                                onChange={(e) => {
                                    const val = e.target.value;
                                    setIdClickup(val);
                                    setClickupTarefaId(val);
                                }}
                                placeholder="Ex: 86ady0z1m"
                            />
                        </div>
                        <div className="space-y-2 col-span-2">
                            <label className="text-xs uppercase text-muted-foreground font-bold">Pasta de Veículos no Google Drive</label>
                            <select
                                value={pastaVeiculos}
                                onChange={(e) => setPastaVeiculos(e.target.value)}
                                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                <option value="🚗 Artes | Veículos">🚗 Artes | Veículos</option>
                                <option value="🏍️ Artes | Motos">🏍️ Artes | Motos</option>
                                <option value="🚗 Artes | Carros">🚗 Artes | Carros</option>
                            </select>
                            <p className="text-[11px] text-muted-foreground">
                                Define a subpasta padrão onde serão salvas as artes deste cliente no Google Drive (para modelos de Vendidos, o sistema direcionará automaticamente para "🏆 Artes | Vendidos").
                            </p>
                        </div>
                        <div className="space-y-2 col-span-2">
                            <label className="text-xs uppercase text-muted-foreground font-bold">Prompt para IA (Opcional)</label>
                            <textarea
                                value={prompt}
                                onChange={(e) => setPrompt(e.target.value)}
                                className="w-full h-24 rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                                placeholder="Escreva o prompt padrão para redimensionamento..."
                            />
                        </div>
                        {/* CONTAS SOCIAIS (FACEBOOK / INSTAGRAM) — SUPORTE A MÚLTIPLAS PÁGINAS */}
                        <div className="col-span-2 space-y-4 rounded-lg border border-light-secondary-container bg-light-surface-container-low p-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                    <h4 className="text-sm font-bold text-light-primary">Contas Sociais (Facebook &amp; Instagram)</h4>
                                    <p className="text-[11px] text-muted-foreground">
                                        Configure a página principal e adicione páginas extras se o cliente possuir mais de um perfil.
                                    </p>
                                </div>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={handleAddExtraSocialAccount}
                                    className="border-light-secondary-container text-light-on-primary-soft hover:bg-light-secondary-container h-8 text-xs"
                                >
                                    <Plus className="w-3.5 h-3.5 mr-1.5" />
                                    Adicionar Outra Página
                                </Button>
                            </div>

                            {/* Página Principal */}
                            <div className="rounded-md border border-light-outline-variant/80 bg-light-surface-container-low p-3.5 space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-light-secondary-container text-light-primary border border-light-secondary-container">
                                        Página Principal
                                    </span>
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="ghost"
                                        disabled={fetchingMetaNameFor === "principal" || !token.trim() || (!facebookId.trim() && !instagramId.trim())}
                                        onClick={() => handleFetchMetaName("principal", facebookId, instagramId, token)}
                                        className="h-7 text-[11px] text-light-primary hover:text-light-on-surface hover:bg-light-secondary-container"
                                        title="Consulta automaticamente o nome da página na API da Meta usando o ID e Token"
                                    >
                                        {fetchingMetaNameFor === "principal" ? (
                                            <><Loader2 className="w-3 h-3 animate-spin mr-1.5" /> Buscando nome...</>
                                        ) : (
                                            <><Search className="w-3 h-3 mr-1.5" /> Buscar nome na Meta</>
                                        )}
                                    </Button>
                                </div>

                                <div className="space-y-1.5">
                                    <label className="text-xs uppercase text-muted-foreground font-bold">
                                        Nome da Página <span className="text-[10px] font-normal normal-case text-light-on-surface-variant">(como aparece para o designer no Agendar)</span>
                                    </label>
                                    <Input
                                        value={primaryAccountName}
                                        onChange={(e) => setPrimaryAccountName(e.target.value)}
                                        placeholder={name ? `Ex: ${name} - Matriz (@usuario)` : "Ex: Loja 1 / Matriz (@usuario)"}
                                    />
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                    <div className="space-y-1.5">
                                        <label className="text-xs uppercase text-muted-foreground font-bold">Facebook ID</label>
                                        <Input
                                            value={facebookId}
                                            onChange={(e) => setFacebookId(e.target.value)}
                                            placeholder="ID da página do Facebook"
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <label className="text-xs uppercase text-muted-foreground font-bold">Instagram ID</label>
                                        <Input
                                            value={instagramId}
                                            onChange={(e) => setInstagramId(e.target.value)}
                                            placeholder="ID da conta do Instagram"
                                        />
                                    </div>
                                </div>

                                <div className="space-y-1.5">
                                    <label className="text-xs uppercase text-muted-foreground font-bold">Token de Acesso</label>
                                    <textarea
                                        value={token}
                                        onChange={(e) => setToken(e.target.value)}
                                        className="w-full h-20 rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                                        placeholder="EAAB..."
                                    />
                                </div>
                            </div>

                            {/* Páginas Adicionais */}
                            {extraSocialAccounts.map((acc, idx) => (
                                <div key={acc.id} className="rounded-md border border-light-secondary-container bg-light-surface-container-low p-3.5 space-y-3">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <span className="text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-light-primary-soft text-light-primary border border-light-secondary-container">
                                            Página Adicional #{idx + 2}
                                        </span>
                                        <div className="flex items-center gap-1.5">
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="ghost"
                                                disabled={fetchingMetaNameFor === acc.id || !acc.token.trim() || (!acc.facebookId.trim() && !acc.instagramId.trim())}
                                                onClick={() => handleFetchMetaName(acc.id, acc.facebookId, acc.instagramId, acc.token)}
                                                className="h-7 text-[11px] text-light-primary hover:text-white hover:bg-light-primary-soft"
                                                title="Consulta automaticamente o nome da página na API da Meta usando o ID e Token"
                                            >
                                                {fetchingMetaNameFor === acc.id ? (
                                                    <><Loader2 className="w-3 h-3 animate-spin mr-1.5" /> Buscando nome...</>
                                                ) : (
                                                    <><Search className="w-3 h-3 mr-1.5" /> Buscar nome na Meta</>
                                                )}
                                            </Button>
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="ghost"
                                                onClick={() => handleRemoveExtraSocialAccount(acc.id)}
                                                className="h-7 px-2 text-light-error hover:text-light-error hover:bg-light-error-container/70"
                                                title="Remover página adicional"
                                            >
                                                <Trash className="w-3.5 h-3.5" />
                                            </Button>
                                        </div>
                                    </div>

                                    <div className="space-y-1.5">
                                        <label className="text-xs uppercase text-muted-foreground font-bold">
                                            Nome da Página <span className="text-[10px] font-normal normal-case text-light-on-surface-variant">(identificação visível no Agendar)</span>
                                        </label>
                                        <Input
                                            value={acc.nome}
                                            onChange={(e) => handleUpdateExtraSocialAccount(acc.id, "nome", e.target.value)}
                                            placeholder={`Ex: Filial / Unidade ${idx + 2} (@usuario)`}
                                        />
                                    </div>

                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                        <div className="space-y-1.5">
                                            <label className="text-xs uppercase text-muted-foreground font-bold">Facebook ID</label>
                                            <Input
                                                value={acc.facebookId}
                                                onChange={(e) => handleUpdateExtraSocialAccount(acc.id, "facebookId", e.target.value)}
                                                placeholder="ID da página do Facebook"
                                            />
                                        </div>
                                        <div className="space-y-1.5">
                                            <label className="text-xs uppercase text-muted-foreground font-bold">Instagram ID</label>
                                            <Input
                                                value={acc.instagramId}
                                                onChange={(e) => handleUpdateExtraSocialAccount(acc.id, "instagramId", e.target.value)}
                                                placeholder="ID da conta do Instagram"
                                            />
                                        </div>
                                    </div>

                                    <div className="space-y-1.5">
                                        <label className="text-xs uppercase text-muted-foreground font-bold">Token de Acesso</label>
                                        <textarea
                                            value={acc.token}
                                            onChange={(e) => handleUpdateExtraSocialAccount(acc.id, "token", e.target.value)}
                                            className="w-full h-20 rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                                            placeholder="EAAB..."
                                        />
                                    </div>
                                </div>
                            ))}
                        </div>
                        {/* LINHA 1: GUIAS (Guia Stories e Guia Feed) */}
                        <div className="space-y-2">
                            <label className="text-xs uppercase text-muted-foreground font-bold">Guia Stories</label>
                            <div className="flex items-center gap-2">
                                <Button
                                    variant="outline"
                                    className="flex-1 relative h-10 border-dashed border-light-secondary-container hover:border-light-primary"
                                    disabled={isUploading.stories}
                                    onClick={() => document.getElementById('upload-guide-stories')?.click()}
                                >
                                    {isUploading.stories ? <Loader2 className="w-4 h-4 animate-spin" /> : <><Upload className="w-4 h-4 mr-2" /> {guideStories ? 'Alterar Imagem' : 'Subir Imagem'}</>}
                                </Button>
                                <input
                                    type="file"
                                    id="upload-guide-stories"
                                    className="hidden"
                                    accept="image/*"
                                    onChange={(e) => handleFileUpload(e, 'stories')}
                                />
                                {guideStories && (
                                    <div className="w-10 h-10 rounded border border-light-secondary-container overflow-hidden cursor-pointer" onClick={() => window.open(guideStories, '_blank')}>
                                        <img src={guideStories} alt="Preview" className="w-full h-full object-cover" />
                                    </div>
                                )}
                            </div>
                        </div>
                        <div className="space-y-2">
                            <label className="text-xs uppercase text-muted-foreground font-bold">Guia Feed</label>
                            <div className="flex items-center gap-2">
                                <Button
                                    variant="outline"
                                    className="flex-1 relative h-10 border-dashed border-light-secondary-container hover:border-light-primary"
                                    disabled={isUploading.feed}
                                    onClick={() => document.getElementById('upload-guide-feed')?.click()}
                                >
                                    {isUploading.feed ? <Loader2 className="w-4 h-4 animate-spin" /> : <><Upload className="w-4 h-4 mr-2" /> {guideFeed ? 'Alterar Imagem' : 'Subir Imagem'}</>}
                                </Button>
                                <input
                                    type="file"
                                    id="upload-guide-feed"
                                    className="hidden"
                                    accept="image/*"
                                    onChange={(e) => handleFileUpload(e, 'feed')}
                                />
                                {guideFeed && (
                                    <div className="w-10 h-10 rounded border border-light-secondary-container overflow-hidden cursor-pointer" onClick={() => window.open(guideFeed, '_blank')}>
                                        <img src={guideFeed} alt="Preview" className="w-full h-full object-cover" />
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* LINHA 2: STORIES (Stories Segunda e Stories Sábado) */}
                        <div className="space-y-2">
                            <label className="text-xs uppercase text-muted-foreground font-bold">Stories Segunda</label>
                            <div className="flex items-center gap-2">
                                <Button
                                    variant="outline"
                                    className="flex-1 relative h-10 border-dashed border-light-secondary-container hover:border-light-primary"
                                    disabled={isUploading.storiesSegunda}
                                    onClick={() => document.getElementById('upload-guide-stories-segunda')?.click()}
                                >
                                    {isUploading.storiesSegunda ? <Loader2 className="w-4 h-4 animate-spin" /> : <><Upload className="w-4 h-4 mr-2" /> {guideStoriesSegunda ? 'Alterar Imagem' : 'Subir Imagem'}</>}
                                </Button>
                                <input
                                    type="file"
                                    id="upload-guide-stories-segunda"
                                    className="hidden"
                                    accept="image/*"
                                    onChange={(e) => handleFileUpload(e, 'storiesSegunda')}
                                />
                                {guideStoriesSegunda && (
                                    <div className="w-10 h-10 rounded border border-light-secondary-container overflow-hidden cursor-pointer" onClick={() => window.open(guideStoriesSegunda, '_blank')}>
                                        <img src={guideStoriesSegunda} alt="Preview" className="w-full h-full object-cover" />
                                    </div>
                                )}
                            </div>
                        </div>
                        <div className="space-y-2">
                            <label className="text-xs uppercase text-muted-foreground font-bold">Stories Sábado</label>
                            <div className="flex items-center gap-2">
                                <Button
                                    variant="outline"
                                    className="flex-1 relative h-10 border-dashed border-light-secondary-container hover:border-light-primary"
                                    disabled={isUploading.storiesSabado}
                                    onClick={() => document.getElementById('upload-guide-stories-sabado')?.click()}
                                >
                                    {isUploading.storiesSabado ? <Loader2 className="w-4 h-4 animate-spin" /> : <><Upload className="w-4 h-4 mr-2" /> {guideStoriesSabado ? 'Alterar Imagem' : 'Subir Imagem'}</>}
                                </Button>
                                <input
                                    type="file"
                                    id="upload-guide-stories-sabado"
                                    className="hidden"
                                    accept="image/*"
                                    onChange={(e) => handleFileUpload(e, 'storiesSabado')}
                                />
                                {guideStoriesSabado && (
                                    <div className="w-10 h-10 rounded border border-light-secondary-container overflow-hidden cursor-pointer" onClick={() => window.open(guideStoriesSabado, '_blank')}>
                                        <img src={guideStoriesSabado} alt="Preview" className="w-full h-full object-cover" />
                                    </div>
                                )}
                            </div>
                        </div>
                        <div className="space-y-3 col-span-2 bg-white/[0.02] border border-light-outline-variant p-3 rounded-lg">
                            <div className="flex items-center gap-2">
                                <input
                                    type="checkbox"
                                    id="clienteAtivo"
                                    checked={clienteAtivo}
                                    onChange={(e) => setClienteAtivo(e.target.checked)}
                                    className="w-4 h-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500 bg-background"
                                />
                                <label htmlFor="clienteAtivo" className="text-xs uppercase text-muted-foreground font-bold cursor-pointer">
                                    Cliente Ativo
                                </label>
                            </div>

                            <div className="flex items-center gap-2 pt-1 border-t border-light-outline-variant">
                                <input
                                    type="checkbox"
                                    id="storiesQuartaSextaDomingo"
                                    checked={storiesQuartaSextaDomingo}
                                    onChange={(e) => setStoriesQuartaSextaDomingo(e.target.checked)}
                                    className="w-4 h-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500 bg-background"
                                />
                                <label htmlFor="storiesQuartaSextaDomingo" className="text-xs uppercase text-light-primary font-bold cursor-pointer flex items-center gap-1.5">
                                    <span>Stories (Quarta, Sexta e Domingo)</span>
                                    <span className="text-[10px] lowercase font-normal text-light-on-surface-variant">
                                        ({storiesQuartaSextaDomingo ? "ativo para disparo" : "desativado"})
                                    </span>
                                </label>
                            </div>
                        </div>
                    </div>

                    {/* SEÇÃO LAYOUTS & TEMPLATES RENDERFORM */}
                    <div className="border-t border-border pt-4">
                        <ClientLayoutsEditor
                            layouts={layouts}
                            onChange={setLayouts}
                            clientColumnsFallback={columns}
                        />
                    </div>

                                        {/* SEÇÃO INTEGRAÇÕES */}
                    <div className="space-y-4 pt-6 border-t border-light-secondary-container">
                        <div>
                            <h3 className="text-lg font-medium text-light-on-surface flex items-center">
                                Integrações (Estoque)
                            </h3>
                            <p className="text-sm text-light-on-surface-variant">Configure a conexão com sistemas externos de estoque.</p>
                        </div>
                        <div className="space-y-4">
                            <div>
                                <label className="block text-sm font-medium mb-1">Tipo de Integração</label>
                                <select 
                                    className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                                    value={integracaoTipo}
                                    onChange={(e) => setIntegracaoTipo(e.target.value)}
                                >
                                    <option value="none">Nenhuma</option>
                                    <option value="BNDV">BNDV</option>
                                    <option value="BOOM">Boom Sistemas</option>
                                    <option value="LOJA_CONECTADA">Loja Conectada</option>
                                    <option value="AUTOCERTO">AutoCerto</option>
                                    <option value="REVENDA_MAIS">Revenda Mais</option>
                                    <option value="AUTOCONF">AutoConf</option>
                                    <option value="NOCODB">NocoDB</option>
                                    <option value="WEBMOTORS">WebMotors (n8n)</option>
                                    <option value="ACCENTO">Accento ERP (Catálogo JSON)</option>
                                    <option value="XML_PROSPERITA">XML Estoque (Prosperità / Fecho)</option>
                                    <option value="OLX">OLX (Cache Diário + n8n)</option>
                                </select>
                            </div>

                            {integracaoTipo === "AUTOCERTO" && (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-light-surface-container-low p-4 rounded-md border border-light-outline-variant mt-4">
                                    <div className="md:col-span-2">
                                        <h4 className="font-semibold text-sm text-light-primary mb-1">Configuração AutoCerto</h4>
                                        <p className="text-xs text-muted-foreground">Você pode conectar via <strong>URL do XML</strong> ou via <strong>API (Usuário e Senha)</strong>.</p>
                                    </div>
                                    <div className="md:col-span-2">
                                        <label className="block text-sm font-medium mb-1">URL do XML (Recomendado)</label>
                                        <Input
                                            value={autocertoXmlUrl}
                                            onChange={(e) => setAutocertoXmlUrl(e.target.value)}
                                            placeholder="https://sistema.autocerto.com/xml/Anuncios?idcliente=...&cnpj=...&chave=..."
                                            className="bg-light-surface border-light-outline-variant text-light-on-surface font-mono text-xs"
                                        />
                                        <p className="text-[11px] text-muted-foreground mt-1">Se preenchido, o estoque será lido diretamente do XML da AutoCerto.</p>
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium mb-1">Usuário da API (Opcional)</label>
                                        <Input
                                            value={autocertoUsername}
                                            onChange={(e) => setAutocertoUsername(e.target.value)}
                                            placeholder="Ex: apidmixdois@autocerto.com"
                                            className="bg-light-surface border-light-outline-variant text-light-on-surface"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium mb-1">Senha da API (Opcional)</label>
                                        <Input
                                            type="password"
                                            value={autocertoPassword}
                                            onChange={(e) => setAutocertoPassword(e.target.value)}
                                            placeholder="Senha"
                                            className="bg-light-surface border-light-outline-variant text-light-on-surface"
                                        />
                                    </div>
                                </div>
                            )}

                            {integracaoTipo === "REVENDA_MAIS" && (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-light-surface-container-low p-4 rounded-md border border-light-outline-variant mt-4">
                                    <div className="md:col-span-2">
                                        <h4 className="font-semibold text-sm text-light-primary mb-2">Credenciais Revenda Mais</h4>
                                    </div>
                                    <div className="md:col-span-2">
                                        <label className="block text-sm font-medium mb-1">URL da API (XML)</label>
                                        <Input
                                            value={revendaMaisUrl}
                                            onChange={(e) => setRevendaMaisUrl(e.target.value)}
                                            placeholder="URL que retorna o XML"
                                            className="bg-light-surface border-light-outline-variant text-light-on-surface"
                                        />
                                    </div>
                                </div>
                            )}

                            {integracaoTipo === "NOCODB" && (
                                <div className="space-y-4 bg-light-surface-container-low p-4 rounded-md border border-light-outline-variant mt-4">
                                    <div>
                                        <h4 className="font-semibold text-sm text-light-primary mb-1">Configuração NocoDB</h4>
                                        <p className="text-xs text-muted-foreground">
                                            Selecione a base do cliente e marque as tabelas que compõem o estoque (ex: estoque ativo e inativo).
                                        </p>
                                    </div>

                                    {/* Seletor de Base / Projeto */}
                                    <div>
                                        <div className="flex items-center justify-between mb-1">
                                            <label className="block text-sm font-medium">Base / Projeto no NocoDB</label>
                                            {isLoadingNocoBases && (
                                                <span className="text-[11px] text-light-primary flex items-center">
                                                    <Loader2 className="w-3 h-3 animate-spin mr-1" /> Carregando bases...
                                                </span>
                                            )}
                                        </div>
                                        <select
                                            className="flex h-10 w-full rounded-md border border-light-outline-variant bg-light-surface px-3 py-2 text-sm text-light-on-surface focus:outline-none focus:ring-2 focus:ring-indigo-500"
                                            value={boomCustomerKey}
                                            onChange={(e) => {
                                                setBoomCustomerKey(e.target.value);
                                                setRevendaMaisUrl(""); // Reset selected tables on base change
                                                setNocodbInstancia(""); // Reset instance filter on base change
                                            }}
                                        >
                                            <option value="">Selecione uma base...</option>
                                            {nocoBases.map((b) => (
                                                <option key={b.id} value={b.title}>
                                                    {b.title} ({b.id})
                                                </option>
                                            ))}
                                            {boomCustomerKey && !nocoBases.some(b => b.title === boomCustomerKey || b.id === boomCustomerKey) && (
                                                <option value={boomCustomerKey}>{boomCustomerKey}</option>
                                            )}
                                        </select>
                                    </div>

                                    {/* Seleção de Tabelas */}
                                    {boomCustomerKey && (
                                        <div>
                                            <div className="flex items-center justify-between mb-2">
                                                <label className="block text-sm font-medium">Tabelas de Estoque Selecionadas</label>
                                                {isLoadingNocoTables && (
                                                    <span className="text-[11px] text-light-primary flex items-center">
                                                        <Loader2 className="w-3 h-3 animate-spin mr-1" /> Carregando tabelas...
                                                    </span>
                                                )}
                                            </div>

                                            {nocoTables.length > 0 ? (
                                                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 bg-light-surface/60 p-3 rounded-lg border border-light-outline-variant">
                                                    {nocoTables.map((tbl) => {
                                                        const selectedList = revendaMaisUrl
                                                            ? revendaMaisUrl.split(",").map(s => s.trim().toLowerCase())
                                                            : [];
                                                        const isChecked = selectedList.includes(tbl.title.toLowerCase()) || selectedList.includes(tbl.id.toLowerCase());

                                                        return (
                                                            <label
                                                                key={tbl.id}
                                                                className={cn(
                                                                    "flex items-center space-x-2.5 p-2 rounded-md border cursor-pointer transition-colors text-xs font-medium",
                                                                    isChecked
                                                                        ? "bg-indigo-600/20 border-light-secondary-container text-light-on-primary-soft"
                                                                        : "bg-light-surface-container-low border-light-outline-variant text-light-on-surface hover:bg-light-surface-container/40"
                                                                )}
                                                            >
                                                                <input
                                                                    type="checkbox"
                                                                    checked={isChecked}
                                                                    onChange={(e) => {
                                                                        let current = revendaMaisUrl
                                                                            ? revendaMaisUrl.split(",").map(s => s.trim()).filter(Boolean)
                                                                            : [];
                                                                        if (e.target.checked) {
                                                                            if (!current.includes(tbl.title)) current.push(tbl.title);
                                                                        } else {
                                                                            current = current.filter(t => t.toLowerCase() !== tbl.title.toLowerCase() && t.toLowerCase() !== tbl.id.toLowerCase());
                                                                        }
                                                                        setRevendaMaisUrl(current.join(","));
                                                                    }}
                                                                    className="w-4 h-4 rounded border-light-outline-variant bg-light-surface-container text-indigo-600 focus:ring-0"
                                                                />
                                                                <div className="flex-1 truncate">
                                                                    <span>{tbl.title}</span>
                                                                    {tbl.title.includes("inativo") && (
                                                                        <span className="ml-2 text-[10px] text-on-warning-container bg-warning-container/70 px-1.5 py-0.5 rounded">Inativo</span>
                                                                    )}
                                                                    {tbl.title.endsWith("_estoque") && (
                                                                        <span className="ml-2 text-[10px] text-on-success-container bg-success-container/60 px-1.5 py-0.5 rounded">Ativo</span>
                                                                    )}
                                                                </div>
                                                            </label>
                                                        );
                                                    })}
                                                </div>
                                            ) : (
                                                !isLoadingNocoTables && (
                                                    <p className="text-xs text-light-on-surface-variant bg-light-surface-container-low p-3 rounded border border-light-outline-variant">
                                                        Nenhuma tabela personalizada encontrada nesta base.
                                                    </p>
                                                )
                                            )}

                                            <div className="mt-2">
                                                <span className="text-[11px] text-light-on-surface-variant">
                                                    Tabelas ativas na sincronização:{" "}
                                                    <strong className="text-light-primary font-mono">
                                                        {revendaMaisUrl || "(Nenhuma selecionada)"}
                                                    </strong>
                                                </span>
                                            </div>

                                            {/* Filtro por Instância (para bases compartilhadas com múltiplos clientes) */}
                                            <div className="mt-4 pt-4 border-t border-indigo-500/15">
                                                <div className="flex items-center justify-between mb-1">
                                                    <label className="block text-sm font-medium">
                                                        Filtro por Instância <span className="text-xs font-normal text-light-on-surface-variant">(campo <code className="text-light-primary">instancia</code> — opcional)</span>
                                                    </label>
                                                    {isLoadingNocoInstancias && (
                                                        <span className="text-[11px] text-light-primary flex items-center">
                                                            <Loader2 className="w-3 h-3 animate-spin mr-1" /> Buscando instâncias...
                                                        </span>
                                                    )}
                                                </div>
                                                <p className="text-xs text-muted-foreground mb-2">
                                                    Use quando a tabela de estoque contém veículos de vários clientes. Deixe vazio para puxar todos os registros da tabela.
                                                </p>
                                                <div className="flex gap-2">
                                                    <Input
                                                        value={nocodbInstancia}
                                                        onChange={(e) => setNocodbInstancia(e.target.value)}
                                                        placeholder="Ex: Davi, PittaMotos, Styllo..."
                                                        className="bg-light-surface border-light-outline-variant text-light-on-surface"
                                                    />
                                                    {nocodbInstancia && (
                                                        <Button
                                                            type="button"
                                                            variant="outline"
                                                            size="sm"
                                                            onClick={() => setNocodbInstancia("")}
                                                            className="border-light-outline-variant text-light-on-surface hover:text-light-on-surface shrink-0"
                                                        >
                                                            Limpar
                                                        </Button>
                                                    )}
                                                </div>

                                                {nocoInstancias.length > 0 && (
                                                    <div className="mt-2.5">
                                                        <span className="text-[11px] text-light-on-surface-variant block mb-1.5">
                                                            Instâncias encontradas na tabela (clique para selecionar):
                                                        </span>
                                                        <div className="flex flex-wrap gap-1.5">
                                                            {nocoInstancias.map((inst) => {
                                                                const isSelected = nocodbInstancia.trim().toLowerCase() === inst.toLowerCase();
                                                                return (
                                                                    <button
                                                                        key={inst}
                                                                        type="button"
                                                                        onClick={() => setNocodbInstancia(isSelected ? "" : inst)}
                                                                        className={cn(
                                                                            "px-2.5 py-1 rounded-md text-xs font-medium border transition-colors",
                                                                            isSelected
                                                                                ? "bg-indigo-600/30 border-indigo-400 text-indigo-100"
                                                                                : "bg-light-surface/70 border-light-outline-variant text-light-on-surface hover:border-light-primary hover:text-white"
                                                                        )}
                                                                    >
                                                                        {inst}
                                                                    </button>
                                                                );
                                                            })}
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}

                            {integracaoTipo === "AUTOCONF" && (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-light-surface-container-low p-4 rounded-md border border-light-outline-variant mt-4">
                                    <div className="md:col-span-2">
                                        <h4 className="font-semibold text-sm text-light-primary mb-2">Configuração AutoConf</h4>
                                    </div>
                                    <div className="md:col-span-2">
                                        <label className="block text-sm font-medium mb-1">URL do XML</label>
                                        <Input
                                            value={revendaMaisUrl}
                                            onChange={(e) => setRevendaMaisUrl(e.target.value)}
                                            placeholder="Link/URL do feed XML do AutoConf"
                                            className="bg-light-surface border-light-outline-variant text-light-on-surface"
                                        />
                                        <p className="text-xs text-muted-foreground mt-1">Cole aqui o link do XML gerado pelo AutoConf.</p>
                                    </div>
                                </div>
                            )}

                            {integracaoTipo === "ACCENTO" && (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-light-surface-container-low p-4 rounded-md border border-light-outline-variant mt-4">
                                    <div className="md:col-span-2">
                                        <h4 className="font-semibold text-sm text-light-primary mb-2">Configuração Accento ERP</h4>
                                    </div>
                                    <div className="md:col-span-2">
                                        <label className="block text-sm font-medium mb-1">URL do Catálogo Público (GET)</label>
                                        <Input
                                            value={revendaMaisUrl}
                                            onChange={(e) => setRevendaMaisUrl(e.target.value)}
                                            placeholder="https://cliente.accentoerp.tech/api/public/catalog/...?type=vehicles"
                                            className="bg-light-surface border-light-outline-variant text-light-on-surface font-mono text-xs"
                                        />
                                        <p className="text-xs text-muted-foreground mt-1">URL pública da API do Accento ERP que retorna os veículos em JSON.</p>
                                    </div>
                                </div>
                            )}

                            {integracaoTipo === "OLX" && (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-light-surface-container-low p-4 rounded-md border border-light-outline-variant mt-4">
                                    <div className="md:col-span-2">
                                        <h4 className="font-semibold text-sm text-light-primary mb-1">Configuração OLX (via n8n + Cache Diário)</h4>
                                        <p className="text-xs text-muted-foreground">
                                            O estoque é atualizado automaticamente todos os dias às 05:00 e fica salvo para leitura instantânea.
                                        </p>
                                    </div>
                                    <div className="md:col-span-2">
                                        <label className="block text-sm font-medium mb-1">Auth OLX *</label>
                                        <Input
                                            value={olxAuth}
                                            onChange={(e) => setOlxAuth(e.target.value)}
                                            placeholder="Cole aqui o token/auth da loja na OLX"
                                            className="bg-light-surface border-light-outline-variant text-light-on-surface font-mono text-xs"
                                        />
                                    </div>
                                </div>
                            )}

                            {integracaoTipo === "XML_PROSPERITA" && (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-light-surface-container-low p-4 rounded-md border border-light-outline-variant mt-4">
                                    <div className="md:col-span-2">
                                        <h4 className="font-semibold text-sm text-light-primary mb-2">Configuração XML Estoque (Prosperità / Fecho)</h4>
                                    </div>
                                    <div className="md:col-span-2">
                                        <label className="block text-sm font-medium mb-1">URL do XML de Estoque (GET)</label>
                                        <Input
                                            value={revendaMaisUrl}
                                            onChange={(e) => setRevendaMaisUrl(e.target.value)}
                                            placeholder="https://prosperitacollection.com.br/estoque.xml"
                                            className="bg-light-surface border-light-outline-variant text-light-on-surface font-mono text-xs"
                                        />
                                        <p className="text-xs text-muted-foreground mt-1">URL pública do feed XML no padrão &lt;estoque&gt;&lt;veiculo&gt;.</p>
                                    </div>
                                </div>
                            )}

                            {integracaoTipo === "WEBMOTORS" && (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-light-surface-container-low p-4 rounded-md border border-light-outline-variant mt-4">
                                    <div className="md:col-span-2">
                                        <h4 className="font-semibold text-sm text-light-primary mb-1">Configuração WebMotors (via n8n)</h4>
                                        <p className="text-xs text-muted-foreground">
                                            Integração com raspador/API do WebMotors via fluxo n8n com suporte a paginação automática.
                                        </p>
                                    </div>
                                    <div className="md:col-span-2">
                                        <label className="block text-sm font-medium mb-1">URL do Webhook n8n (Opcional)</label>
                                        <Input
                                            value={revendaMaisUrl}
                                            onChange={(e) => setRevendaMaisUrl(e.target.value)}
                                            placeholder="https://n8n-webhook.vpsdesignonline.com.br/webhook/estoque-api-webmotors"
                                            className="bg-light-surface border-light-outline-variant text-light-on-surface font-mono text-xs"
                                        />
                                        <p className="text-[11px] text-muted-foreground mt-1">
                                            Se deixar em branco, usará o webhook padrão configurado: <code className="text-light-primary">.../webhook/estoque-api-webmotors</code>.
                                        </p>
                                    </div>
                                    <div className="md:col-span-2">
                                        <label className="block text-sm font-medium mb-1">Link de Busca / Loja na WebMotors (Opcional)</label>
                                        <Input
                                            value={boomUrl}
                                            onChange={(e) => setBoomUrl(e.target.value)}
                                            placeholder="Ex: https://www.webmotors.com.br/motos/sp?idrevendedor=..."
                                            className="bg-light-surface border-light-outline-variant text-light-on-surface font-mono text-xs"
                                        />
                                        <p className="text-[11px] text-muted-foreground mt-1">
                                            Link direto da loja na WebMotors passado no corpo da requisição ao n8n.
                                        </p>
                                    </div>
                                </div>
                            )}

                            {integracaoTipo === "LOJA_CONECTADA" && (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-light-surface-container-low p-4 rounded-md border border-light-outline-variant mt-4">
                                    <div className="md:col-span-2">
                                        <h4 className="font-semibold text-sm text-light-primary mb-2">Credenciais Loja Conectada</h4>
                                    </div>
                                    <div className="md:col-span-2">
                                        <label className="block text-sm font-medium mb-1">Token de Autorização</label>
                                        <Input
                                            value={lojaConectadaToken}
                                            onChange={(e) => setLojaConectadaToken(e.target.value)}
                                            placeholder="Token da Loja Conectada"
                                            className="bg-light-surface border-light-outline-variant text-light-on-surface"
                                        />
                                    </div>
                                </div>
                            )}

                            {integracaoTipo === "BOOM" && (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-light-surface-container-low p-4 rounded-md border border-light-outline-variant mt-4">
                                    <div className="md:col-span-2">
                                        <h4 className="font-semibold text-sm text-light-primary mb-2">Credenciais Boom Sistemas</h4>
                                    </div>
                                    <div className="md:col-span-2">
                                        <label className="block text-sm font-medium mb-1">URL da API</label>
                                        <Input
                                            value={boomUrl}
                                            onChange={(e) => setBoomUrl(e.target.value)}
                                            placeholder="Ex: https://boomsistemas.com.br/api/integration-api/xml/MotosPrime-..."
                                            className="bg-light-surface border-light-outline-variant text-light-on-surface"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium mb-1">Customer Key</label>
                                        <Input
                                            value={boomCustomerKey}
                                            onChange={(e) => setBoomCustomerKey(e.target.value)}
                                            placeholder="Ex: MotosPrime-0WxGYEtQCDS4Iji"
                                            className="bg-light-surface border-light-outline-variant text-light-on-surface"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium mb-1">Token</label>
                                        <Input
                                            value={boomToken}
                                            onChange={(e) => setBoomToken(e.target.value)}
                                            placeholder="Ex: eyJhbG..."
                                            className="bg-light-surface border-light-outline-variant text-light-on-surface"
                                            type="password"
                                        />
                                    </div>
                                </div>
                            )}
                            {integracaoTipo === "BNDV" && (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-light-surface-container-low p-4 rounded-md border border-light-outline-variant">
                                    <div className="md:col-span-2">
                                        <h4 className="font-semibold text-sm text-light-primary mb-2">Credenciais BNDV</h4>
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium mb-1">Customer Key</label>
                                        <Input
                                            value={bndvCustomerKey}
                                            onChange={(e) => setBndvCustomerKey(e.target.value)}
                                            placeholder="Ex: {customerKey}"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium mb-1">External Key</label>
                                        <Input
                                            value={bndvExternalKey}
                                            onChange={(e) => setBndvExternalKey(e.target.value)}
                                            placeholder="Chave external key"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium mb-1">Password</label>
                                        <Input
                                            type="password"
                                            value={bndvPassword}
                                            onChange={(e) => setBndvPassword(e.target.value)}
                                            placeholder="Senha do cliente"
                                        />
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="flex justify-end pt-4 border-t border-light-outline-variant gap-2">
                        <button
                            type="button"
                            onClick={() => setIsModalOpen(false)}
                            className="px-4 py-2 rounded-lg border border-light-outline-variant bg-light-surface text-light-on-surface hover:bg-light-surface-container font-label text-label-sm transition-colors"
                        >
                            Cancelar
                        </button>
                        <button
                            type="button"
                            onClick={handleSave}
                            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#0037B0] hover:bg-[#1D4ED8] text-white font-label text-label-sm transition-colors"
                        >
                            <Save className="w-4 h-4" />
                            <span>Salvar Cliente</span>
                        </button>
                    </div>
                </div>
            </Modal>
        </section>
    );
}
