"use client";

import { useState, useEffect, useMemo } from "react";
import { useStore } from "@/lib/store-context";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Upload, X, Loader2, Save, Car, LayoutList, Plus, Search, Filter, Trash2, Clock, History, AlertCircle, Pencil, RefreshCw } from "lucide-react";
import { getPresignedUrlAction } from "@/app/actions/upload";
import { getGosTasksAction, getClickupListStatusesAction, updateClickupTaskStatusAction, updateClickupTaskDataAction } from "@/app/actions/clickup";
import { getVeiculoByTaskIdAction, updateVeiculoDadosAction } from "@/app/actions/veiculo";
import { RefazerVersionModal } from "@/components/features/RefazerVersionModal";
import {
    extractDesignVersions,
    getTargetColumnsForDesignState,
    isImageUrlString,
    normalizeColumnKey,
    type DesignVersion,
} from "@/lib/designState";

export default function VeiculosPage() {
    const { user, clients } = useStore();
    const [activeTab, setActiveTab] = useState<"lista" | "novo">("lista");
    
    // Lista GOS
    const [tasks, setTasks] = useState<any[]>([]);
    const [statuses, setStatuses] = useState<any[]>([]);
    const [isLoadingTasks, setIsLoadingTasks] = useState(false);
    
    // Filters
    const [searchQuery, setSearchQuery] = useState("");
    const [filterClients, setFilterClients] = useState<string[]>([]);
    const [filterStatuses, setFilterStatuses] = useState<string[]>([]);
    const [filterAssignees, setFilterAssignees] = useState<string[]>([]);

    // Novo Veículo
        type VehicleRowData = {
        id: string;
        textFields: Record<string, string>;
        extraValor: string;
        observacoesGOS: string;
        contemVideo: boolean;
        imageFiles: File[];
    };

    const [selectedClientId, setSelectedClientId] = useState("");
    const [selectedLayoutId, setSelectedLayoutId] = useState<string>("");
    const [activeClient, setActiveClient] = useState<any>(null);
    const [vehicles, setVehicles] = useState<VehicleRowData[]>([]);
    const [isSaving, setIsSaving] = useState(false);

    useEffect(() => {
        if (activeTab === "lista") {
            loadGosData();
        }
    }, [activeTab]);

    const loadGosData = async () => {
        setIsLoadingTasks(true);
        const [tasksRes, statusesRes] = await Promise.all([
            getGosTasksAction(),
            getClickupListStatusesAction()
        ]);
        
        if (tasksRes.success) {
            setTasks(tasksRes.data || []);
        }
        if (statusesRes.success) {
            setStatuses(statusesRes.statuses || []);
        }
        setIsLoadingTasks(false);
    };

    
    // Edit Modal State
    const [editingTask, setEditingTask] = useState<any>(null);
    const [editingVeiculo, setEditingVeiculo] = useState<any>(null);
    const [isSavingEdit, setIsSavingEdit] = useState(false);

    // History Modal State
    const [historyModalTask, setHistoryModalTask] = useState<any>(null);
    const [historyVeiculo, setHistoryVeiculo] = useState<any>(null);
    const [isLoadingHistory, setIsLoadingHistory] = useState(false);

    // Refazer Version Picker Modal State
    const [refazerModal, setRefazerModal] = useState<{
        vehicleId: string;
        vehicleTitle: string;
        versions: DesignVersion[];
    } | null>(null);

    const handleHistoryClick = async (task: any) => {
        setHistoryModalTask(task);
        setIsLoadingHistory(true);
        setHistoryVeiculo(null);
        try {
            const res = await getVeiculoByTaskIdAction(task.id);
            if (res.success && res.data) {
                setHistoryVeiculo(res.data);
            } else {
                setHistoryVeiculo(null);
            }
        } catch (e) {
            console.error("Erro ao carregar histórico:", e);
        } finally {
            setIsLoadingHistory(false);
        }
    };

    const handleEditClick = async (task: any) => {
        setEditingTask(task);
        const res = await getVeiculoByTaskIdAction(task.id);
        if (res.success && res.data) {
            const loaded = { ...res.data };
            // Garante que o formulário de edição exiba sempre as informações da última versão salva
            const { versions, isVersioned } = extractDesignVersions(loaded.design_state, {
                fallbackDados: loaded.dados,
            });
            const latestVer = versions[versions.length - 1];
            if (isVersioned && latestVer?.resumoDados && Object.keys(latestVer.resumoDados).length > 0) {
                loaded.dados = {
                    ...(loaded.dados || {}),
                    ...latestVer.resumoDados,
                };
            }
            setEditingVeiculo(loaded);
        } else {
            setEditingVeiculo(null);
            alert("Veículo não encontrado no banco de dados.");
        }
    };

    const handleSaveEdit = async () => {
        if (!editingTask || !editingVeiculo) return;
        setIsSavingEdit(true);
        try {
            // Update DB
            const userName = user?.name || user?.email || "Usuário";
            const sbRes = await updateVeiculoDadosAction(editingVeiculo.id, editingVeiculo.dados, userName);
            if (!sbRes.success) throw new Error("Erro no DB: " + sbRes.error);

            // Fetch dynamic fields for ClickUp update (name, color, year, price, obs)
            const d = editingVeiculo.dados;
            const getFieldVal = (d: any, keywords: string[]) => {
                let key = Object.keys(d).find(k => keywords.some(kw => k.toLowerCase() === kw.toLowerCase() || k.toLowerCase().startsWith(kw.toLowerCase())));
                if (key) return d[key];
                return "";
            };
            const nome = getFieldVal(d, ['vei', 'nome']) || "";
            const cor = getFieldVal(d, ['cor']) || "";
            const ano = getFieldVal(d, ['ano']) || "";
            const preco = getFieldVal(d, ['pre', 'valor']) || "";

            // Update ClickUp
            const ckRes = await updateClickupTaskDataAction(editingTask.id, {
                nomeVeiculo: nome,
                cor: cor,
                ano: ano,
                precoFormatado: preco,
                observacoesGOS: editingVeiculo.observacoesGOS || ""
            });
            if (!ckRes.success) throw new Error("Erro no ClickUp: " + ckRes.error);

            const versionMsg = sbRes.newVersionNumber
                ? `\n\nNova Versão ${sbRes.newVersionNumber} criada com os dados atualizados nas ${sbRes.rowCount} linha${sbRes.rowCount === 1 ? "" : "s"} (mantendo as imagens da última geração).`
                : "";
            alert("Veículo atualizado com sucesso!" + versionMsg);
            setEditingTask(null);
            setEditingVeiculo(null);
            loadGosData();
        } catch(e: any) {
            alert(e.message);
        } finally {
            setIsSavingEdit(false);
        }
    };

    // Filter derivations
    const assignees = useMemo(() => {
        const map = new Map();
        tasks.forEach(t => {
            t.assignees?.forEach((a: any) => {
                if (!map.has(a.id)) map.set(a.id, a);
            });
        });
        return Array.from(map.values());
    }, [tasks]);

    const filteredTasks = useMemo(() => {
        const activeClickupIds = new Set(
            clients.filter(c => c.clienteAtivo !== false && c.clickupTarefaId).map(c => String(c.clickupTarefaId))
        );
        const allKnownClickupIds = new Set(
            clients.filter(c => c.clickupTarefaId).map(c => String(c.clickupTarefaId))
        );

        return tasks.filter(t => {
            // Oculta tarefas cujo cliente esteja desativado no cadastro
            if (t.clientId) {
                const cIdStr = String(t.clientId);
                if (allKnownClickupIds.has(cIdStr) && !activeClickupIds.has(cIdStr)) {
                    return false;
                }
            }
            if (searchQuery.trim()) {
                const q = searchQuery.trim().toLowerCase();
                const matchesName = String(t.name || '').toLowerCase().includes(q);
                const matchesId = String(t.id || '').toLowerCase().includes(q);
                if (!matchesName && !matchesId) return false;
            }
            if (filterClients.length > 0) {
                const cId = t.clientId ? t.clientId.toString() : "";
                if (!filterClients.includes(cId)) return false;
            }
            if (filterStatuses.length > 0) {
                const tStat = String(t.status || '').trim().toLowerCase();
                if (!filterStatuses.some(s => String(s || '').trim().toLowerCase() === tStat)) return false;
            }
            if (filterAssignees.length > 0) {
                const taskAssigneeIds = t.assignees?.map((a:any) => a.id.toString()) || [];
                if (!filterAssignees.some(id => taskAssigneeIds.includes(id.toString()))) return false;
            }
            return true;
        });
    }, [tasks, searchQuery, filterClients, filterStatuses, filterAssignees]);

    const handleStatusChange = async (taskId: string, newStatus: string) => {
        // Optimistic update
        setTasks(prev => prev.map(t => t.id === taskId ? { ...t, status: newStatus } : t));
        const res = await updateClickupTaskStatusAction(taskId, newStatus);
        if (!res.success) {
            alert("Erro ao alterar status: " + res.error);
            // Revert on error
            loadGosData(); 
        }
    };

    // Form functions
    useEffect(() => {
        if (selectedClientId) {
            const client = clients.find(c => c.id === selectedClientId);
            setActiveClient(client);
            if (client?.layouts && client.layouts.length > 0) {
                setSelectedLayoutId(client.layouts[0].id);
            } else {
                setSelectedLayoutId("");
            }
            setVehicles([{
                id: Math.random().toString(),
                textFields: {},
                extraValor: "",
                observacoesGOS: "",
                contemVideo: false,
                imageFiles: []
            }]);
        } else {
            setActiveClient(null);
            setSelectedLayoutId("");
        }
    }, [selectedClientId, clients]);

    const activeColumns = useMemo(() => {
        if (!activeClient) return [];
        if (activeClient.layouts && activeClient.layouts.length > 0) {
            const l = activeClient.layouts.find((lay: any) => lay.id === selectedLayoutId) || activeClient.layouts[0];
            return l.columns || [];
        }
        return activeClient.columns || [];
    }, [activeClient, selectedLayoutId]);

    const handleVehicleChange = (vId: string, field: string, value: any) => {
        setVehicles(prev => prev.map(v => v.id === vId ? { ...v, [field]: value } : v));
    };

    const handleVehicleTextChange = (vId: string, colId: string, value: string) => {
        setVehicles(prev => prev.map(v => v.id === vId ? { ...v, textFields: { ...v.textFields, [colId]: value } } : v));
    };

    const handleVehicleImageChange = (vId: string, files: File[]) => {
        setVehicles(prev => prev.map(v => v.id === vId ? { ...v, imageFiles: [...v.imageFiles, ...files] } : v));
    };

    const removeVehicleImage = (vId: string, fileIdx: number) => {
        setVehicles(prev => prev.map(v => v.id === vId ? { ...v, imageFiles: v.imageFiles.filter((_, i) => i !== fileIdx) } : v));
    };

    const addVehicleRow = () => {
        setVehicles(prev => [...prev, {
            id: Math.random().toString(),
            textFields: {},
            extraValor: "",
            observacoesGOS: "",
            contemVideo: false,
            imageFiles: []
        }]);
    };

    const removeVehicleRow = (vId: string) => {
        setVehicles(prev => prev.filter(v => v.id !== vId));
    };

    const uploadFileToR2 = async (file: File): Promise<string> => {
        const fileName = `${Date.now()}_${file.name.replace(/[^a-zA-Z0-9.-]/g, "_")}`;
        const filePath = `temp-files/${fileName}`;
        const res = await getPresignedUrlAction(filePath, file.type);
        if (!res.success) throw new Error(res.error);
        const uploadRes = await fetch(res.signedUrl!, { method: 'PUT', body: file, headers: { 'Content-Type': file.type } });
        if (!uploadRes.ok) throw new Error("Erro no upload do R2");
        return res.publicUrl!;
    };

    const handleSave = async () => {
        if (!activeClient || !activeClient.clickupTarefaId) {
            alert("Cliente não possui integração com ClickUp configurada (Tarefa não vinculada).");
            return;
        }
        if (vehicles.length === 0) return;

        setIsSaving(true);
        try {
            const { createClickupTaskAction } = await import("@/app/actions/clickup");
            const { supabase } = await import("@/lib/supabase");

            for (const v of vehicles) {
                const uploadedUrls = [];
                for (const file of v.imageFiles) {
                    uploadedUrls.push(await uploadFileToR2(file));
                }

                const dados: any = {};
                activeColumns.forEach((col: any) => {
                    if (col.type === "text" || col.type === "checkbox") {
                        if (col.name.toLowerCase() !== "formato") {
                            dados[col.name] = v.textFields[col.id] || "";
                        }
                    }
                });

                if (selectedLayoutId) {
                    const l = activeClient.layouts?.find((lay: any) => lay.id === selectedLayoutId);
                    if (l) {
                        dados._layoutId = l.id;
                        dados._layoutNome = l.nome;
                        dados._layoutTipo = l.tipo;
                    }
                }

                const getFieldVal = (d: any, keywords: string[]) => {
                    let key = Object.keys(d).find(k => keywords.some(kw => k.toLowerCase() === kw.toLowerCase() || k.toLowerCase().startsWith(kw.toLowerCase())));
                    if (key) return d[key];
                    key = Object.keys(d).find(k => keywords.some(kw => new RegExp(`\\b${kw}\\b`, 'i').test(k)));
                    return key ? d[key] : null;
                };

                const nome = getFieldVal(dados, ['nome', 'carro', 'titulo', 'modelo']) || Object.values(dados)[0] as string || "Veículo";
                const cor = getFieldVal(dados, ['cor']) || "";
                const ano = getFieldVal(dados, ['ano']) || "";
                const preco = getFieldVal(dados, ['pre', 'valor']) || v.extraValor || "";

                const clickupRes = await createClickupTaskAction({
                    nomeVeiculo: nome, 
                    cor, 
                    ano, 
                    precoFormatado: preco, 
                    clienteClickupId: activeClient.clickupTarefaId,
                    observacoesGOS: v.observacoesGOS,
                    contemVideo: v.contemVideo
                });

                if (!clickupRes.success) throw new Error("Erro ClickUp: " + clickupRes.error);

                const historicoInicial = [{
                    data: new Date().toISOString(),
                    usuario: user?.name || user?.email || "Operador",
                    acao: "CRIADO_MANUAL",
                    titulo: "Veículo Criado em Veículos",
                    detalhes: `Cadastrado manualmente e enviado para ClickUp (${clickupRes.data?.taskId || ""}) com ${uploadedUrls.length} fotos.`
                }];

                const { error: sbError } = await supabase.from("VeiculoOperador").insert([{
                    clienteId: activeClient.id, 
                    dados: dados, 
                    fotos: uploadedUrls, 
                    clickupTaskId: clickupRes.data?.taskId, 
                    importado: false,
                    historico: historicoInicial
                }]);

                if (sbError) throw sbError;
            }

            alert("Veículo(s) adicionado(s) com sucesso!");
            setVehicles([{
                id: Math.random().toString(),
                textFields: {},
                extraValor: "",
                observacoesGOS: "",
                contemVideo: false,
                imageFiles: []
            }]);
            setActiveTab("lista");
            loadGosData();
        } catch (e: any) {
            alert("Erro ao salvar: " + e.message);
        } finally {
            setIsSaving(false);
        }
    };

    const getStatusSelectStyle = (statusStr: string) => {
        const s = String(statusStr || "").toLowerCase();
        if (s.includes("anúncio") || s.includes("anuncio")) {
            return "bg-light-primary-soft border-light-primary text-light-on-primary-soft";
        }
        if (s.includes("arte") || s.includes("edição") || s.includes("edicao") || s.includes("ajuste") || s.includes("pendente")) {
            return "bg-warning-container border-warning text-on-warning-container";
        }
        if (s.includes("conclu") || s.includes("publicado") || s.includes("aprovado") || s.includes("pronto")) {
            return "bg-success-container border-success text-on-success-container";
        }
        return "bg-light-surface-container-low border-light-outline-variant text-light-on-surface";
    };

    if (!user) return null;
    const availableClients = clients.filter(c => c.clickupTarefaId && c.clienteAtivo !== false).sort((a, b) => a.name.localeCompare(b.name));

    return (
        <div className="flex flex-col gap-gutter-lg pb-16 animate-in fade-in duration-300">
            {/* Page Header + Sub-Tab Toggle */}
            <header className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg flex flex-wrap items-center justify-between gap-gutter-md">
                <div className="flex items-center gap-gutter-md">
                    <div className="w-11 h-11 rounded-md bg-light-primary-soft text-light-primary flex items-center justify-center shrink-0">
                        <Car className="w-5 h-5" />
                    </div>
                    <div className="flex flex-col gap-gutter-xs">
                        <h1 className="font-headline text-headline-lg text-light-on-surface">
                            Veículos e Estoque GOS
                        </h1>
                        <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
                            Acompanhe tarefas no GOS, altere status, ou adicione novos veículos ao estoque.
                        </p>
                    </div>
                </div>

                <div className="inline-flex items-center p-gutter-xs rounded-lg bg-light-surface-container-low border border-light-outline-variant gap-gutter-xs">
                    <button
                        type="button"
                        aria-pressed={activeTab === "lista"}
                        onClick={() => setActiveTab("lista")}
                        className={`inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-md font-label text-label-sm transition-colors duration-state-change ${
                            activeTab === "lista"
                                ? "bg-light-primary text-light-on-primary shadow-sm"
                                : "text-light-on-surface-variant hover:text-light-on-surface"
                        }`}
                    >
                        <LayoutList className="w-4 h-4" />
                        <span>Painel GOS</span>
                    </button>
                    <button
                        type="button"
                        aria-pressed={activeTab === "novo"}
                        onClick={() => setActiveTab("novo")}
                        className={`inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-md font-label text-label-sm transition-colors duration-state-change ${
                            activeTab === "novo"
                                ? "bg-light-primary text-light-on-primary shadow-sm"
                                : "text-light-on-surface-variant hover:text-light-on-surface"
                        }`}
                    >
                        <Plus className="w-4 h-4" />
                        <span>Adicionar Veículo</span>
                    </button>
                </div>
            </header>

            {activeTab === "lista" && (
                <div className="flex flex-col gap-gutter-lg animate-in fade-in duration-300">
                    {/* Filtros Card */}
                    <section aria-label="Filtros" className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
                        <h2 className="font-title text-title-md text-light-on-surface">Filtros</h2>

                        <div className="relative">
                            <Search className="w-4 h-4 text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                                type="search"
                                placeholder="Pesquisar por nome do veículo ou ID do ClickUp..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="w-full pl-10 pr-10 py-gutter-sm rounded-lg bg-light-surface-container-low border border-light-outline-variant text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-1 focus:ring-light-primary outline-none"
                            />
                            {searchQuery && (
                                <button
                                    type="button"
                                    onClick={() => setSearchQuery("")}
                                    className="absolute right-3 top-1/2 -translate-y-1/2 text-light-on-surface-variant hover:text-light-on-surface transition-colors"
                                    title="Limpar pesquisa"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            )}
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-md">
                            <div className="flex flex-col gap-gutter-xs">
                                <span className="font-label text-label-sm text-light-on-surface-variant">Cliente</span>
                                <MultiSelectDropdown
                                    options={availableClients}
                                    selected={filterClients}
                                    onChange={setFilterClients}
                                    placeholder="Todos os Clientes"
                                    renderLabel={(c: any) => c.name}
                                    valueKey="clickupTarefaId"
                                />
                            </div>
                            <div className="flex flex-col gap-gutter-xs">
                                <span className="font-label text-label-sm text-light-on-surface-variant">Responsável</span>
                                <MultiSelectDropdown
                                    options={assignees}
                                    selected={filterAssignees}
                                    onChange={setFilterAssignees}
                                    placeholder="Todos os Responsáveis"
                                    renderLabel={(a: any) => a.username}
                                    valueKey={(a: any) => a.id.toString()}
                                />
                            </div>
                            <div className="flex flex-col gap-gutter-xs">
                                <span className="font-label text-label-sm text-light-on-surface-variant">Status</span>
                                <MultiSelectDropdown
                                    options={statuses}
                                    selected={filterStatuses}
                                    onChange={setFilterStatuses}
                                    placeholder="Todos os Status"
                                    renderLabel={(s: any) => s.status.toUpperCase()}
                                    valueKey="status"
                                />
                            </div>
                        </div>
                    </section>

                    {isLoadingTasks ? (
                        <div className="flex flex-col items-center justify-center py-20 text-light-primary">
                            <Loader2 className="w-8 h-8 animate-spin mb-4" />
                            <p className="text-body-md text-light-on-surface-variant">Carregando tarefas do ClickUp...</p>
                        </div>
                    ) : (
                        <section aria-label="Tarefas no GOS" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-gutter-md items-stretch">
                            {filteredTasks.length === 0 ? (
                                <div className="col-span-full text-center py-12 text-light-on-surface-variant bg-light-surface border border-dashed border-light-outline-variant rounded-md">
                                    Nenhum veículo encontrado com os filtros atuais.
                                </div>
                            ) : (
                                filteredTasks.map(task => {
                                    const cClient = availableClients.find(c => c.clickupTarefaId === task.clientId);
                                    return (
                                        <article
                                            key={task.id}
                                            className="h-full bg-light-surface border border-light-outline-variant rounded-md p-gutter-md flex flex-col justify-between gap-gutter-md hover:border-light-primary transition-colors duration-state-change"
                                        >
                                            <div className="flex items-start justify-between gap-gutter-sm">
                                                <div className="flex flex-col gap-gutter-xs min-w-0">
                                                    <h3 className="font-label text-label-lg text-light-on-surface line-clamp-2" title={task.name}>
                                                        {task.name}
                                                    </h3>
                                                    <span
                                                        className={`font-label text-label-sm uppercase truncate ${
                                                            cClient ? "text-light-primary" : "text-light-on-surface-variant"
                                                        }`}
                                                    >
                                                        {cClient ? cClient.name : "Cliente Não Vinculado"}
                                                    </span>
                                                </div>

                                                <div className="flex items-center gap-gutter-xs shrink-0">
                                                    <button
                                                        type="button"
                                                        onClick={() => handleHistoryClick(task)}
                                                        className="p-1.5 rounded text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-primary transition-colors"
                                                        title="Ver Histórico / Logs"
                                                        aria-label="Histórico"
                                                    >
                                                        <Clock className="w-4 h-4" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleEditClick(task)}
                                                        className="p-1.5 rounded text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-primary transition-colors"
                                                        title="Editar Veículo"
                                                        aria-label="Editar"
                                                    >
                                                        <Pencil className="w-4 h-4" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={async () => {
                                                            const res = await getVeiculoByTaskIdAction(task.id);
                                                            if (res.success && res.data) {
                                                                if (!res.data.design_state) {
                                                                    const proceed = confirm("Este veículo ainda não possui arte gerada anteriormente no sistema (não há imagens prontas para refazer).\n\nDeseja abrir o Gerador para importar pela primeira vez?");
                                                                    if (proceed) {
                                                                        const targetClientId = res.data.clienteId || "";
                                                                        window.location.href = `/dashboard?selectedClient=${targetClientId}`;
                                                                    }
                                                                } else {
                                                                    const targetClient = clients.find(c => c.id === res.data.clienteId);
                                                                    const initialExtracted = extractDesignVersions(res.data.design_state, {
                                                                        fallbackDados: res.data.dados,
                                                                        fallbackCreatedAt: res.data.createdAt,
                                                                    });
                                                                    const latestRows = initialExtracted.versions[initialExtracted.versions.length - 1]?.rows || [];
                                                                    const { targetColumns } = getTargetColumnsForDesignState(
                                                                        targetClient,
                                                                        latestRows,
                                                                        res.data.dados?._layoutId || null
                                                                    );
                                                                    const { versions } = extractDesignVersions(res.data.design_state, {
                                                                        fallbackDados: res.data.dados,
                                                                        fallbackColumns: targetColumns,
                                                                        fallbackCreatedAt: res.data.createdAt,
                                                                    });

                                                                    if (versions.length === 0) {
                                                                        window.location.href = `/dashboard?refazerId=${res.data.id}`;
                                                                    } else {
                                                                        setRefazerModal({
                                                                            vehicleId: res.data.id,
                                                                            vehicleTitle: task.name,
                                                                            versions,
                                                                        });
                                                                    }
                                                                }
                                                            } else {
                                                                alert("Veículo não encontrado no banco de dados.");
                                                            }
                                                        }}
                                                        className="p-1.5 rounded text-light-on-surface-variant hover:bg-success-container hover:text-on-success-container transition-colors"
                                                        title="Refazer Design (Escolher Versão)"
                                                        aria-label="Refazer Design"
                                                    >
                                                        <RefreshCw className="w-4 h-4" />
                                                    </button>

                                                    {task.assignees?.length > 0 && (
                                                        <div className="flex -space-x-1.5 ml-0.5">
                                                            {task.assignees.map((a: any) => (
                                                                <span
                                                                    key={a.id}
                                                                    className="w-7 h-7 rounded-full bg-light-primary-soft text-light-on-primary-soft border border-light-surface font-label text-label-sm flex items-center justify-center"
                                                                    title={a.username}
                                                                >
                                                                    {a.initials}
                                                                </span>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>

                                            <label className="flex flex-col gap-gutter-xs mt-auto">
                                                <span className="font-label text-label-sm text-light-on-surface-variant uppercase">
                                                    Status Atual (ClickUp)
                                                </span>
                                                <select
                                                    value={task.status}
                                                    onChange={(e) => handleStatusChange(task.id, e.target.value)}
                                                    className={`w-full px-gutter-sm py-1.5 rounded-lg border font-label text-label-sm outline-none cursor-pointer transition-colors ${getStatusSelectStyle(task.status)}`}
                                                >
                                                    {statuses.map(s => (
                                                        <option key={s.id} value={s.status} className="bg-white text-slate-900">
                                                            {s.status.toUpperCase()}
                                                        </option>
                                                    ))}
                                                </select>
                                            </label>
                                        </article>
                                    );
                                })
                            )}
                        </section>
                    )}
                </div>
            )}

            {activeTab === "novo" && (
                <div className="flex flex-col gap-gutter-lg animate-in fade-in duration-300">
                    {/* Selecione o Cliente */}
                    <section aria-label="Selecione o Cliente" className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm">
                        <label htmlFor="cliente-add-v1" className="flex flex-col gap-gutter-xs">
                            <span className="font-title text-title-md text-light-on-surface">Selecione o Cliente</span>
                            <span className="font-body text-body-sm text-light-on-surface-variant">
                                Os veículos cadastrados serão vinculados ao estoque e layout deste cliente.
                            </span>
                        </label>
                        <select
                            id="cliente-add-v1"
                            className="w-full max-w-xl px-gutter-md py-gutter-sm rounded-lg bg-light-surface-container-low border border-light-outline-variant text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary outline-none"
                            value={selectedClientId}
                            onChange={(e) => setSelectedClientId(e.target.value)}
                        >
                            <option value="">-- Escolha um cliente --</option>
                            {availableClients.filter(c => c.clienteAtivo !== false).map((c) => (
                                <option key={c.id} value={c.id}>{c.name}</option>
                            ))}
                        </select>
                    </section>

                    {activeClient && (
                        <section aria-label="Preencha as Informações" className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-lg">
                            <div className="flex flex-wrap items-center justify-between gap-gutter-md pb-gutter-md border-b border-light-outline-variant">
                                <div className="flex flex-col gap-gutter-xs">
                                    <h2 className="font-headline text-headline-md text-light-on-surface">Preencha as Informações</h2>
                                    <p className="font-body text-body-sm text-light-on-surface-variant">
                                        Informe os dados do veículo para gerar o anúncio e sincronizar com o GOS.
                                    </p>
                                </div>

                                {activeClient.layouts && activeClient.layouts.length > 0 && (
                                    <label className="flex items-center gap-gutter-sm">
                                        <span className="font-label text-label-sm text-light-on-surface-variant uppercase">Layout:</span>
                                        <select
                                            value={selectedLayoutId}
                                            onChange={(e) => setSelectedLayoutId(e.target.value)}
                                            className="px-gutter-md py-gutter-xs rounded-lg bg-light-surface-container-low border border-light-outline-variant text-body-sm text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary outline-none"
                                        >
                                            {activeClient.layouts.map((lay: any) => (
                                                <option key={lay.id} value={lay.id}>
                                                    {lay.nome} ({lay.tipo})
                                                </option>
                                            ))}
                                        </select>
                                    </label>
                                )}
                            </div>

                            {/* Formato em linha horizontal (todos os campos do veículo na mesma linha) */}
                            <div className="overflow-x-auto w-full pb-3">
                                <div className="min-w-max flex flex-col gap-3">
                                    {/* Cabeçalho das colunas */}
                                    <div className="flex items-center gap-3 px-3 py-2 rounded-lg bg-light-surface-container border border-light-outline-variant font-label text-label-sm text-light-on-surface-variant uppercase">
                                        {activeColumns.map((c: any) =>
                                            c.name.toLowerCase() !== 'formato' && (c.type === 'text' || c.type === 'checkbox') && (
                                                <div key={c.id} className="w-44 shrink-0">{c.name}</div>
                                            )
                                        )}
                                        {!activeColumns.some((col: any) => col.name.toLowerCase().includes('valor') || col.name.toLowerCase().includes('preço') || col.name.toLowerCase().includes('preco')) && (
                                            <div className="w-36 shrink-0">Valor (ClickUp)</div>
                                        )}
                                        <div className="w-56 shrink-0">Observações - GOS</div>
                                        <div className="w-28 shrink-0 text-center">Contém Vídeo?</div>
                                        <div className="w-52 shrink-0">Fotos</div>
                                        <div className="w-10 shrink-0"></div>
                                    </div>

                                    {/* Linhas de veículos */}
                                    {vehicles.map((v, i) => (
                                        <div
                                            key={v.id}
                                            className="flex items-start gap-3 bg-light-surface-container-low p-3 rounded-lg border border-light-outline-variant hover:border-light-primary/50 transition-colors"
                                        >
                                            {activeColumns.map((c: any) => {
                                                if (c.name.toLowerCase() === 'formato') return null;
                                                if (c.type !== 'text' && c.type !== 'checkbox') return null;
                                                return (
                                                    <div key={c.id} className="w-44 shrink-0">
                                                        {c.type === "checkbox" ? (
                                                            <div className="flex items-center gap-3 h-9 px-2.5 rounded-lg bg-light-surface border border-light-outline-variant">
                                                                <label className="flex items-center gap-1.5 cursor-pointer text-body-sm text-light-on-surface">
                                                                    <input
                                                                        type="checkbox"
                                                                        className="w-4 h-4 rounded border-light-outline-variant text-light-primary focus:ring-light-primary"
                                                                        checked={(v.textFields[c.id] || "").includes("Stories")}
                                                                        onChange={(e) => {
                                                                            let current = v.textFields[c.id] ? v.textFields[c.id].split(', ') : [];
                                                                            if (e.target.checked) { if (!current.includes("Stories")) current.push("Stories"); }
                                                                            else { current = current.filter(x => x !== "Stories"); }
                                                                            handleVehicleTextChange(v.id, c.id, current.join(', '));
                                                                        }}
                                                                    />
                                                                    Stories
                                                                </label>
                                                                <label className="flex items-center gap-1.5 cursor-pointer text-body-sm text-light-on-surface">
                                                                    <input
                                                                        type="checkbox"
                                                                        className="w-4 h-4 rounded border-light-outline-variant text-light-primary focus:ring-light-primary"
                                                                        checked={(v.textFields[c.id] || "").includes("Feed")}
                                                                        onChange={(e) => {
                                                                            let current = v.textFields[c.id] ? v.textFields[c.id].split(', ') : [];
                                                                            if (e.target.checked) { if (!current.includes("Feed")) current.push("Feed"); }
                                                                            else { current = current.filter(x => x !== "Feed"); }
                                                                            handleVehicleTextChange(v.id, c.id, current.join(', '));
                                                                        }}
                                                                    />
                                                                    Feed
                                                                </label>
                                                            </div>
                                                        ) : (
                                                            <input
                                                                type="text"
                                                                className="w-full h-9 px-3 rounded-lg bg-light-surface border border-light-outline-variant text-body-sm text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:ring-1 focus:ring-light-primary outline-none"
                                                                value={v.textFields[c.id] || ''}
                                                                onChange={(e) => handleVehicleTextChange(v.id, c.id, e.target.value)}
                                                                placeholder={`${c.name}`}
                                                            />
                                                        )}
                                                    </div>
                                                );
                                            })}

                                            {!activeColumns.some((col: any) => col.name.toLowerCase().includes('valor') || col.name.toLowerCase().includes('preço') || col.name.toLowerCase().includes('preco')) && (
                                                <div className="w-36 shrink-0">
                                                    <input
                                                        type="text"
                                                        className="w-full h-9 px-3 rounded-lg bg-light-surface border border-light-outline-variant text-body-sm text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:ring-1 focus:ring-light-primary outline-none"
                                                        value={v.extraValor}
                                                        onChange={(e) => handleVehicleChange(v.id, 'extraValor', e.target.value)}
                                                        placeholder="R$ 0,00"
                                                    />
                                                </div>
                                            )}

                                            <div className="w-56 shrink-0">
                                                <input
                                                    type="text"
                                                    className="w-full h-9 px-3 rounded-lg bg-light-surface border border-light-outline-variant text-body-sm text-light-on-surface placeholder:text-light-outline focus:border-light-primary focus:ring-1 focus:ring-light-primary outline-none"
                                                    value={v.observacoesGOS}
                                                    onChange={(e) => handleVehicleChange(v.id, 'observacoesGOS', e.target.value)}
                                                    placeholder="Opcional..."
                                                />
                                            </div>

                                            <div className="w-28 shrink-0 flex items-center justify-center h-9 bg-light-surface border border-light-outline-variant rounded-lg">
                                                <label className="flex items-center gap-2 cursor-pointer text-body-sm text-light-on-surface w-full h-full justify-center select-none">
                                                    <input
                                                        type="checkbox"
                                                        className="w-4 h-4 rounded border-light-outline-variant text-light-primary focus:ring-light-primary"
                                                        checked={v.contemVideo}
                                                        onChange={(e) => handleVehicleChange(v.id, 'contemVideo', e.target.checked)}
                                                    />
                                                    <span>Sim</span>
                                                </label>
                                            </div>

                                            <div className="w-52 shrink-0 flex flex-col gap-2">
                                                <label className="h-9 w-full flex items-center justify-center bg-light-primary-soft hover:bg-light-secondary-container text-light-on-primary-soft rounded-lg border border-dashed border-light-primary cursor-pointer font-label text-label-sm transition-colors">
                                                    <Upload className="w-3.5 h-3.5 mr-2" />
                                                    {v.imageFiles.length > 0 ? `${v.imageFiles.length} foto(s)` : 'Anexar Fotos'}
                                                    <input
                                                        type="file"
                                                        multiple
                                                        accept="image/*"
                                                        className="hidden"
                                                        onChange={(e) => {
                                                            if (e.target.files) handleVehicleImageChange(v.id, Array.from(e.target.files));
                                                        }}
                                                    />
                                                </label>
                                                {v.imageFiles.length > 0 && (
                                                    <div className="flex flex-wrap gap-1.5">
                                                        {v.imageFiles.map((file, idx) => (
                                                            <div key={idx} className="relative w-9 h-9 group/img">
                                                                <img
                                                                    src={URL.createObjectURL(file)}
                                                                    alt={`Foto ${idx + 1}`}
                                                                    className="w-full h-full object-cover rounded border border-light-outline-variant"
                                                                />
                                                                <button
                                                                    type="button"
                                                                    onClick={() => removeVehicleImage(v.id, idx)}
                                                                    className="absolute -top-1.5 -right-1.5 bg-light-error text-white rounded-full w-4 h-4 flex items-center justify-center opacity-0 group-hover/img:opacity-100 transition-opacity z-10 shadow"
                                                                >
                                                                    <X className="w-2.5 h-2.5" />
                                                                </button>
                                                            </div>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>

                                            <div className="w-10 shrink-0 flex items-center justify-center h-9">
                                                {vehicles.length > 1 && (
                                                    <button
                                                        type="button"
                                                        onClick={() => removeVehicleRow(v.id)}
                                                        className="p-2 text-light-on-surface-variant hover:text-light-error hover:bg-light-error-container rounded-lg transition-colors"
                                                        title="Remover linha"
                                                    >
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-gutter-md pt-gutter-sm border-t border-light-outline-variant">
                                <button
                                    type="button"
                                    onClick={addVehicleRow}
                                    className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded-lg bg-light-primary-soft text-light-on-primary-soft hover:bg-light-secondary-container font-label text-label-sm transition-colors duration-state-change"
                                >
                                    <Plus className="w-4 h-4" />
                                    <span>Adicionar Mais Um Veículo</span>
                                </button>

                                <button
                                    type="button"
                                    onClick={handleSave}
                                    disabled={isSaving}
                                    className="inline-flex items-center justify-center gap-gutter-sm px-gutter-lg py-gutter-sm rounded-lg bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-lg transition-colors duration-state-change disabled:opacity-60"
                                >
                                    {isSaving ? (
                                        <Loader2 className="w-4 h-4 animate-spin" />
                                    ) : (
                                        <Save className="w-4 h-4" />
                                    )}
                                    <span>{isSaving ? "Salvando e Processando..." : "Salvar Veículo"}</span>
                                </button>
                            </div>
                        </section>
                    )}
                </div>
            )}

            {/* Modal Editar Veículo (V1 Light) */}
            {editingTask && (
                <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
                    <div className="bg-light-surface border border-light-outline-variant rounded-xl p-6 max-w-lg w-full max-h-[90vh] overflow-y-auto shadow-2xl">
                        <div className="flex justify-between items-center pb-4 border-b border-light-outline-variant mb-4">
                            <h2 className="font-headline text-headline-md text-light-on-surface">Editar Veículo</h2>
                            <button onClick={() => setEditingTask(null)} className="text-light-on-surface-variant hover:text-light-on-surface p-1">
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        {editingVeiculo ? (
                            <div className="space-y-4">
                                <p className="text-body-sm text-light-on-surface-variant">
                                    Modifique os dados abaixo. As alterações serão salvas no banco de dados e refletidas na tarefa do ClickUp vinculada.
                                </p>

                                {(() => {
                                    const { versions } = extractDesignVersions(editingVeiculo.design_state, {
                                        fallbackDados: editingVeiculo.dados,
                                    });
                                    const latestVer = versions[versions.length - 1];
                                    if (!latestVer) return null;
                                    return (
                                        <div className="bg-light-primary-soft border border-light-primary/30 rounded-lg p-3 text-body-sm text-light-on-primary-soft space-y-1">
                                            <div className="font-label font-bold">
                                                Última versão ativa: Versão {latestVer.versionNumber} ({latestVer.rowCount} {latestVer.rowCount === 1 ? "linha" : "linhas"})
                                            </div>
                                            <p className="text-xs text-light-on-primary-soft/80">
                                                Edite aqui apenas uma vez: ao salvar, será criada automaticamente a <strong>Versão {latestVer.versionNumber + 1}</strong> aplicando os novos dados em todas as {latestVer.rowCount} {latestVer.rowCount === 1 ? "linha" : "linhas"} e mantendo as imagens da última geração.
                                            </p>
                                        </div>
                                    );
                                })()}

                                {Object.keys(editingVeiculo.dados || {})
                                    .filter((k) => {
                                        if (k.startsWith("_") || k === "clickup_status_updated") return false;
                                        if (isImageUrlString(editingVeiculo.dados[k])) return false;
                                        const kn = normalizeColumnKey(k);
                                        if (kn === "formato" || kn.includes("imagem") || kn.includes("foto")) return false;
                                        return true;
                                    })
                                    .map(k => (
                                        <div key={k} className="space-y-1">
                                            <Label className="font-label text-label-sm text-light-on-surface-variant">{k}</Label>
                                            <Input
                                                value={editingVeiculo.dados[k] ?? ""}
                                                onChange={(e) => {
                                                    const newDados = { ...editingVeiculo.dados };
                                                    newDados[k] = e.target.value;
                                                    setEditingVeiculo({ ...editingVeiculo, dados: newDados });
                                                }}
                                                className="bg-light-surface-container-low border-light-outline-variant text-light-on-surface"
                                            />
                                        </div>
                                    ))}

                                <div className="pt-4 flex justify-end gap-2 border-t border-light-outline-variant">
                                    <button
                                        type="button"
                                        onClick={() => setEditingTask(null)}
                                        className="inline-flex items-center justify-center px-4 py-2 rounded-lg border border-light-outline-variant bg-light-surface text-light-on-surface hover:bg-light-surface-container font-label text-label-sm transition-colors"
                                    >
                                        Cancelar
                                    </button>
                                    <button
                                        type="button"
                                        onClick={handleSaveEdit}
                                        disabled={isSavingEdit}
                                        className="inline-flex items-center justify-center px-4 py-2 rounded-lg bg-[#0037B0] hover:bg-[#1D4ED8] text-white font-label text-label-sm font-semibold shadow-sm transition-colors disabled:opacity-50"
                                    >
                                        {isSavingEdit ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
                                        Salvar Alterações
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <div className="flex flex-col items-center justify-center p-8 text-light-on-surface-variant">
                                <Loader2 className="w-8 h-8 animate-spin mb-2 text-light-primary" />
                                <p className="text-body-sm">Carregando dados do veículo...</p>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Modal Histórico do Veículo (V1 Light) */}
            {historyModalTask && (
                <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
                    <div className="bg-light-surface border border-light-outline-variant rounded-xl p-6 max-w-xl w-full max-h-[85vh] flex flex-col shadow-2xl">
                        <div className="flex justify-between items-start pb-4 border-b border-light-outline-variant mb-4">
                            <div>
                                <div className="flex items-center gap-2">
                                    <History className="w-5 h-5 text-light-primary" />
                                    <h2 className="font-headline text-headline-md text-light-on-surface">Histórico do Veículo</h2>
                                </div>
                                <p className="text-body-sm text-light-on-surface-variant mt-1 line-clamp-1">{historyModalTask.name}</p>
                            </div>
                            <button onClick={() => setHistoryModalTask(null)} className="text-light-on-surface-variant hover:text-light-on-surface p-1">
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <div className="flex-1 overflow-y-auto pr-1 space-y-4">
                            {isLoadingHistory ? (
                                <div className="flex flex-col items-center justify-center py-12 text-light-primary">
                                    <Loader2 className="w-8 h-8 animate-spin mb-3" />
                                    <p className="text-body-sm text-light-on-surface-variant">Consultando histórico do veículo...</p>
                                </div>
                            ) : !historyVeiculo ? (
                                <div className="text-center py-12 text-light-on-surface-variant space-y-2">
                                    <AlertCircle className="w-8 h-8 mx-auto text-light-outline" />
                                    <p className="text-body-sm">Veículo não encontrado no banco de dados local.</p>
                                </div>
                            ) : (!historyVeiculo.historico || !Array.isArray(historyVeiculo.historico) || historyVeiculo.historico.length === 0) ? (
                                <div className="text-center py-12 text-light-on-surface-variant space-y-2">
                                    <History className="w-8 h-8 mx-auto text-light-outline" />
                                    <p className="text-body-md text-light-on-surface font-medium">Nenhum evento registrado ainda.</p>
                                    <p className="text-body-sm">
                                        Criado em: {historyVeiculo.createdAt ? new Date(historyVeiculo.createdAt).toLocaleString('pt-BR') : 'Data não informada'}
                                    </p>
                                    <p className="text-body-sm">
                                        Status de Artes: {historyVeiculo.design_state ? "Possui artes geradas" : "Nenhuma arte gerada ainda"}
                                    </p>
                                </div>
                            ) : (
                                <div className="relative pl-6 space-y-5 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-light-outline-variant">
                                    {historyVeiculo.historico.slice().reverse().map((item: any, idx: number) => {
                                        const badgeConfig = (() => {
                                            switch (item.acao) {
                                                case "CRIADO_MANUAL":
                                                    return { bg: "bg-light-primary-soft text-light-on-primary-soft border-light-primary/30", dot: "bg-light-primary", label: "Criação Manual" };
                                                case "CRIADO_ESTOQUE":
                                                case "CRIADO_ESTOQUE_API":
                                                    return { bg: "bg-success-container text-on-success-container border-success/30", dot: "bg-success", label: "Estoque API" };
                                                case "IMPORTADO_TABELA":
                                                    return { bg: "bg-light-secondary-container text-light-on-secondary-container border-light-primary/30", dot: "bg-light-primary-container", label: "Importado p/ Tabela" };
                                                case "GERADO_IMAGEM":
                                                    return { bg: "bg-purple-100 text-purple-800 border-purple-200", dot: "bg-purple-600", label: "Artes Geradas" };
                                                case "REFEITO_IMAGEM":
                                                    return { bg: "bg-warning-container text-on-warning-container border-warning/30", dot: "bg-warning", label: "Arte Refeita" };
                                                case "EDITADO_DADOS":
                                                    return { bg: "bg-cyan-100 text-cyan-800 border-cyan-200", dot: "bg-cyan-600", label: "Dados Editados" };
                                                default:
                                                    return { bg: "bg-light-surface-container text-light-on-surface-variant border-light-outline-variant", dot: "bg-light-outline", label: item.acao || "Ação" };
                                            }
                                        })();

                                        const dateStr = item.data ? new Date(item.data).toLocaleString('pt-BR') : 'Agora';

                                        return (
                                            <div key={idx} className="relative">
                                                <div className={`absolute -left-[19px] top-1.5 w-3 h-3 rounded-full border-2 border-light-surface ${badgeConfig.dot}`} />
                                                <div className="bg-light-surface-container-low border border-light-outline-variant rounded-lg p-3 space-y-1.5">
                                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                                        <span className={`font-label text-[11px] font-semibold px-2 py-0.5 rounded-full border ${badgeConfig.bg}`}>
                                                            {badgeConfig.label}
                                                        </span>
                                                        <span className="font-mono text-mono-sm text-light-on-surface-variant">
                                                            {dateStr}
                                                        </span>
                                                    </div>
                                                    <h4 className="font-label text-label-lg text-light-on-surface">{item.titulo}</h4>

                                                    {item.metadata?.alteracoes && Array.isArray(item.metadata.alteracoes) && item.metadata.alteracoes.length > 0 ? (
                                                        <div className="mt-2 space-y-1.5 bg-light-surface p-2.5 rounded border border-light-outline-variant text-xs">
                                                            <div className="text-[10px] font-bold uppercase tracking-wider text-light-primary mb-1">
                                                                Campos modificados:
                                                            </div>
                                                            {item.metadata.alteracoes.map((alt: any, aIdx: number) => (
                                                                <div key={aIdx} className="grid grid-cols-1 sm:grid-cols-3 gap-1 py-1 border-b border-light-outline-variant/50 last:border-0 font-mono text-[11px]">
                                                                    <span className="text-light-on-surface-variant font-sans font-medium">{alt.campo}:</span>
                                                                    <span className="text-light-error line-through truncate" title={alt.anterior}>{alt.anterior}</span>
                                                                    <span className="text-success font-bold truncate" title={alt.novo}>➔ {alt.novo}</span>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    ) : item.metadata?.campos && Array.isArray(item.metadata.campos) && item.metadata.campos.length > 0 ? (
                                                        <div className="mt-2 space-y-1 bg-light-surface p-2.5 rounded border border-light-outline-variant text-xs">
                                                            <div className="text-[10px] font-bold uppercase tracking-wider text-light-primary mb-1 flex items-center justify-between">
                                                                <span>Dados preenchidos no gerador:</span>
                                                                {item.metadata.totalLinhas && (
                                                                    <span className="text-light-on-surface-variant font-normal">Tabela: {item.metadata.totalLinhas} linha(s)</span>
                                                                )}
                                                            </div>
                                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 pt-1">
                                                                {item.metadata.campos.map((c: any, cIdx: number) => (
                                                                    <div key={cIdx} className="flex items-baseline justify-between gap-1 text-[11px] border-b border-light-outline-variant/50 py-0.5">
                                                                        <span className="text-light-on-surface-variant truncate">{c.campo}:</span>
                                                                        <span className="text-light-on-surface font-medium truncate max-w-[150px]" title={c.valor}>{c.valor}</span>
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        </div>
                                                    ) : item.detalhes ? (
                                                        <p className="text-body-sm text-light-on-surface-variant whitespace-pre-wrap leading-relaxed">
                                                            {item.detalhes}
                                                        </p>
                                                    ) : null}

                                                    <div className="pt-1 flex items-center text-[11px] text-light-on-surface-variant">
                                                        <span className="mr-1">Por:</span>
                                                        <span className="text-light-primary font-semibold">{item.usuario || "Sistema"}</span>
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>

                        <div className="pt-4 border-t border-light-outline-variant flex justify-end">
                            <button
                                type="button"
                                onClick={() => setHistoryModalTask(null)}
                                className="inline-flex items-center justify-center px-4 py-2 rounded-lg border border-light-outline-variant bg-light-surface text-light-on-surface hover:bg-light-surface-container font-label text-label-sm transition-colors"
                            >
                                Fechar
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <RefazerVersionModal
                theme="light"
                isOpen={!!refazerModal}
                onClose={() => setRefazerModal(null)}
                vehicleTitle={refazerModal?.vehicleTitle || ""}
                versions={refazerModal?.versions || []}
                onSelectVersion={(ver) => {
                    if (!refazerModal) return;
                    const targetUrl = `/dashboard?refazerId=${encodeURIComponent(refazerModal.vehicleId)}&versao=${encodeURIComponent(ver.id)}`;
                    setRefazerModal(null);
                    window.location.href = targetUrl;
                }}
            />
        </div>
    );
}

function MultiSelectDropdown({ options, selected, onChange, placeholder, renderLabel, valueKey }: any) {
    const [open, setOpen] = useState(false);
    const toggleOpt = (val: string) => {
        if (selected.includes(val)) {
            onChange(selected.filter((v: string) => v !== val));
        } else {
            onChange([...selected, val]);
        }
    };
    return (
        <div className="relative">
            <div
                className="w-full bg-light-surface-container-low border border-light-outline-variant rounded-lg px-gutter-md py-gutter-sm text-light-on-surface flex justify-between items-center cursor-pointer select-none hover:border-light-primary transition-colors"
                onClick={() => setOpen(!open)}
            >
                <span className="truncate text-body-sm">
                    {selected.length === 0 ? placeholder : `${selected.length} selecionado(s)`}
                </span>
                <span className="text-xs text-light-on-surface-variant">▼</span>
            </div>
            {open && (
                <>
                    <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
                    <div className="absolute top-full left-0 w-full mt-1 bg-light-surface border border-light-outline-variant rounded-lg shadow-xl z-50 max-h-60 overflow-y-auto p-1 space-y-0.5">
                        <div
                            className="flex items-center gap-2 p-2 hover:bg-light-primary-soft rounded-md cursor-pointer transition-colors"
                            onClick={() => { onChange([]); setOpen(false); }}
                        >
                            <input type="checkbox" checked={selected.length === 0} readOnly className="pointer-events-none w-4 h-4 rounded border-light-outline-variant text-light-primary" />
                            <span className="text-body-sm text-light-on-surface font-medium">Todos</span>
                        </div>
                        {options.map((opt: any, i: number) => {
                            const val = typeof valueKey === 'function' ? valueKey(opt) : opt[valueKey];
                            const label = renderLabel(opt);
                            return (
                                <div
                                    key={i}
                                    className="flex items-center gap-2 p-2 hover:bg-light-primary-soft rounded-md cursor-pointer transition-colors"
                                    onClick={() => toggleOpt(val)}
                                >
                                    <input type="checkbox" checked={selected.includes(val)} readOnly className="pointer-events-none w-4 h-4 rounded border-light-outline-variant text-light-primary" />
                                    <span className="text-body-sm text-light-on-surface truncate">{label}</span>
                                </div>
                            );
                        })}
                    </div>
                </>
            )}
        </div>
    );
}
