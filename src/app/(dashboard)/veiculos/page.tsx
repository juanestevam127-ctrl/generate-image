"use client";

import { useState, useEffect, useMemo } from "react";
import { useStore } from "@/lib/store-context";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Upload, X, Loader2, Save, Car, LayoutList, Plus, Search, Filter, Trash2, Clock, History, AlertCircle } from "lucide-react";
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

    if (!user) return null;
    const availableClients = clients.filter(c => c.clickupTarefaId && c.clienteAtivo !== false).sort((a, b) => a.name.localeCompare(b.name));

    return (
        <div className="space-y-6 pb-20">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight text-white mb-1 flex items-center">
                        <Car className="mr-2 text-indigo-400 w-8 h-8" />
                        Veículos e Estoque GOS
                    </h1>
                    <p className="text-muted-foreground">
                        Acompanhe tarefas no GOS, altere status, ou adicione novos veículos ao estoque.
                    </p>
                </div>
                <div className="bg-white/5 p-1 rounded-lg border border-white/10 flex space-x-1">
                    <button
                        onClick={() => setActiveTab("lista")}
                        className={`px-4 py-2 text-sm font-medium rounded-md transition-all flex items-center gap-2 ${activeTab === "lista" ? "bg-indigo-600 text-white shadow-lg" : "text-gray-400 hover:text-white"}`}
                    >
                        <LayoutList className="w-4 h-4" /> Painel GOS
                    </button>
                    <button
                        onClick={() => setActiveTab("novo")}
                        className={`px-4 py-2 text-sm font-medium rounded-md transition-all flex items-center gap-2 ${activeTab === "novo" ? "bg-indigo-600 text-white shadow-lg" : "text-gray-400 hover:text-white"}`}
                    >
                        <Plus className="w-4 h-4" /> Adicionar Veículo
                    </button>
                </div>
            </div>

            {activeTab === "lista" && (
                <div className="space-y-4 animate-in fade-in slide-in-from-bottom-4 duration-500">
                    <Card className="bg-zinc-900 border-white/10 shadow-xl">
                        <CardHeader className="pb-4">
                            <CardTitle className="text-white text-lg">Filtros</CardTitle>
                        </CardHeader>
                        <CardContent className="space-y-4">
                            <div className="relative">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                                <Input 
                                    type="text"
                                    placeholder="Pesquisar por nome do veículo ou ID do ClickUp..."
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    className="pl-9 pr-9 bg-zinc-800/80 border-white/10 text-white placeholder:text-gray-500 focus-visible:ring-indigo-500"
                                />
                                {searchQuery && (
                                    <button 
                                        onClick={() => setSearchQuery("")}
                                        className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white transition-colors"
                                        title="Limpar pesquisa"
                                    >
                                        <X className="w-4 h-4" />
                                    </button>
                                )}
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                <div className="space-y-1">
                                    <Label className="text-gray-400">Cliente</Label>
                                    <MultiSelectDropdown 
                                        options={availableClients}
                                        selected={filterClients}
                                        onChange={setFilterClients}
                                        placeholder="Todos os Clientes"
                                        renderLabel={(c: any) => c.name}
                                        valueKey="clickupTarefaId"
                                    />
                                </div>
                                <div className="space-y-1">
                                    <Label className="text-gray-400">Responsável</Label>
                                    <MultiSelectDropdown 
                                        options={assignees}
                                        selected={filterAssignees}
                                        onChange={setFilterAssignees}
                                        placeholder="Todos os Responsáveis"
                                        renderLabel={(a: any) => a.username}
                                        valueKey={(a: any) => a.id.toString()}
                                    />
                                </div>
                                <div className="space-y-1">
                                    <Label className="text-gray-400">Status</Label>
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
                        </CardContent>
                    </Card>

                    {isLoadingTasks ? (
                        <div className="flex flex-col items-center justify-center py-20 text-indigo-400">
                            <Loader2 className="w-8 h-8 animate-spin mb-4" />
                            <p>Carregando tarefas do ClickUp...</p>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            {filteredTasks.length === 0 ? (
                                <div className="col-span-full text-center py-12 text-gray-500">
                                    Nenhum veículo encontrado com os filtros atuais.
                                </div>
                            ) : (
                                filteredTasks.map(task => {
                                    const cClient = availableClients.find(c => c.clickupTarefaId === task.clientId);
                                    return (
                                        <Card key={task.id} className="bg-zinc-900 border-white/10 p-4 flex flex-col space-y-4 shadow-xl hover:border-indigo-500/50 transition-colors">
                                            <div className="flex justify-between items-start">
                                                <div>
                                                    <h3 className="text-white font-bold text-sm mb-1 line-clamp-2" title={task.name}>{task.name}</h3>
                                                    <p className="text-xs text-indigo-300 font-semibold">{cClient ? cClient.name : "Cliente Não Vinculado"}</p>
                                                </div>
                                                  <div className="flex items-center gap-1">
                                                        <button onClick={() => handleHistoryClick(task)} className="p-1.5 text-amber-400 hover:bg-amber-500/20 rounded transition-colors" title="Ver Histórico / Logs">
                                                            <Clock className="w-4 h-4" />
                                                        </button>
                                                        <button onClick={() => handleEditClick(task)} className="p-1.5 text-indigo-400 hover:bg-indigo-500/20 rounded transition-colors" title="Editar Veículo">
                                                            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"></path></svg>
                                                        </button>
                                                        <button onClick={async () => {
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
                                                        }} className="p-1.5 text-green-400 hover:bg-green-500/20 rounded transition-colors" title="Refazer Design (Escolher Versão)">
                                                            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 2v6h6"></path><path d="M21 12A9 9 0 0 0 6 5.3L3 8"></path><path d="M21 22v-6h-6"></path><path d="M3 12a9 9 0 0 0 15 6.7l3-2.7"></path></svg>
                                                        </button>
                                                  </div>
                                                {task.assignees?.length > 0 && (
                                                    <div className="flex -space-x-2">
                                                        {task.assignees.map((a: any) => (
                                                            <div key={a.id} className="w-8 h-8 rounded-full flex items-center justify-center text-[10px] font-bold border border-black text-white" style={{ backgroundColor: a.color || '#666' }} title={a.username}>
                                                                {a.initials}
                                                            </div>
                                                        ))}
                                                    </div>
                                                )}
                                            </div>
                                            
                                            <div className="pt-2 mt-auto">
                                                <Label className="text-[10px] text-gray-400 mb-1 block uppercase tracking-wider">Status Atual (ClickUp)</Label>
                                                <select 
                                                    value={task.status} 
                                                    onChange={(e) => handleStatusChange(task.id, e.target.value)}
                                                    className="w-full text-xs bg-black/50 border border-white/5 rounded p-2 text-white outline-none cursor-pointer hover:bg-black transition-colors"
                                                    style={{ borderLeft: `4px solid ${task.statusColor || '#666'}` }}
                                                >
                                                    {statuses.map(s => (
                                                        <option key={s.id} value={s.status}>{s.status.toUpperCase()}</option>
                                                    ))}
                                                </select>
                                            </div>
                                        </Card>
                                    );
                                })
                            )}
                        </div>
                    )}
                </div>
            )}

            {activeTab === "novo" && (
                <div className="animate-in fade-in slide-in-from-bottom-4 duration-500 max-w-4xl">
                    <Card className="bg-zinc-900 border-white/10 shadow-xl overflow-hidden">
                        <CardHeader className="bg-black/20 border-b border-white/5">
                            <CardTitle className="text-white">Selecione o Cliente</CardTitle>
                        </CardHeader>
                        <CardContent className="p-6">
                            <select
                                className="w-full bg-black/50 border border-white/10 rounded-md p-3 text-white outline-none focus:border-indigo-500"
                                value={selectedClientId}
                                onChange={(e) => setSelectedClientId(e.target.value)}
                            >
                                <option value="">-- Escolha um cliente --</option>
                                {availableClients.filter(c => c.clienteAtivo !== false).map((c) => (
                                    <option key={c.id} value={c.id}>{c.name}</option>
                                ))}
                            </select>
                        </CardContent>
                    </Card>

                    {activeClient && (
                        <Card className="bg-zinc-900 border-white/10 shadow-xl overflow-hidden mt-6">
                            <CardHeader className="bg-black/20 border-b border-white/5 flex flex-row items-center justify-between">
                                <CardTitle className="text-white">Preencha as Informações</CardTitle>
                                {activeClient.layouts && activeClient.layouts.length > 0 && (
                                    <div className="flex items-center gap-2">
                                        <span className="text-xs text-muted-foreground uppercase font-bold">Layout:</span>
                                        <select
                                            value={selectedLayoutId}
                                            onChange={(e) => setSelectedLayoutId(e.target.value)}
                                            className="bg-black/60 border border-indigo-500/30 text-indigo-200 text-xs rounded px-2.5 py-1.5 focus:outline-none focus:border-indigo-400 font-semibold"
                                        >
                                            {activeClient.layouts.map((lay: any) => (
                                                <option key={lay.id} value={lay.id}>
                                                    {lay.nome} ({lay.tipo})
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                )}
                            </CardHeader>
                            <CardContent className="p-6">
                                <div className="overflow-x-auto w-full pb-4 scrollbar-thin scrollbar-thumb-white/10 scrollbar-track-transparent">
                                    <div className="min-w-max flex flex-col gap-3">
                                        <div className="flex items-center gap-3 px-3 text-sm font-medium text-gray-400 border-b border-white/5 pb-2">
                                            {activeColumns.map((c: any) => c.name.toLowerCase() !== 'formato' && (c.type === 'text' || c.type === 'checkbox') && (
                                                <div key={c.id} className="w-44 shrink-0">{c.name}</div>
                                            ))}
                                            {!activeColumns.some((col: any) => col.name.toLowerCase().includes('valor') || col.name.toLowerCase().includes('preço') || col.name.toLowerCase().includes('preco')) && (
                                                <div className="w-32 shrink-0">Valor (ClickUp)</div>
                                            )}
                                            <div className="w-56 shrink-0">Observações - GOS</div>
                                            <div className="w-24 shrink-0">Contém Vídeo?</div>
                                            <div className="w-52 shrink-0">Fotos</div>
                                            <div className="w-10 shrink-0"></div>
                                        </div>

                                        {vehicles.map((v, i) => (
                                            <div key={v.id} className="flex items-start gap-3 bg-black/20 p-3 rounded-lg border border-white/5 relative group hover:bg-black/30 transition-colors">
                                                {activeColumns.map((c: any) => {
                                                    if (c.name.toLowerCase() === 'formato') return null;
                                                    if (c.type !== 'text' && c.type !== 'checkbox') return null;
                                                    return (
                                                        <div key={c.id} className="w-44 shrink-0">
                                                            {c.type === "checkbox" ? (
                                                                <div className="flex items-center gap-4 h-9">
                                                                    <label className="flex items-center gap-2 cursor-pointer text-xs text-gray-300">
                                                                        <input 
                                                                            type="checkbox" 
                                                                            className="w-4 h-4 rounded border-white/10 bg-black/50 text-indigo-600"
                                                                            checked={(v.textFields[c.id] || "").includes("Stories")}
                                                                            onChange={(e) => {
                                                                                let current = v.textFields[c.id] ? v.textFields[c.id].split(', ') : [];
                                                                                if (e.target.checked) { if (!current.includes("Stories")) current.push("Stories"); }
                                                                                else { current = current.filter(x => x !== "Stories"); }
                                                                                handleVehicleTextChange(v.id, c.id, current.join(', '));
                                                                            }}
                                                                        /> Stories
                                                                    </label>
                                                                    <label className="flex items-center gap-2 cursor-pointer text-xs text-gray-300">
                                                                        <input 
                                                                            type="checkbox" 
                                                                            className="w-4 h-4 rounded border-white/10 bg-black/50 text-indigo-600"
                                                                            checked={(v.textFields[c.id] || "").includes("Feed")}
                                                                            onChange={(e) => {
                                                                                let current = v.textFields[c.id] ? v.textFields[c.id].split(', ') : [];
                                                                                if (e.target.checked) { if (!current.includes("Feed")) current.push("Feed"); }
                                                                                else { current = current.filter(x => x !== "Feed"); }
                                                                                handleVehicleTextChange(v.id, c.id, current.join(', '));
                                                                            }}
                                                                        /> Feed
                                                                    </label>
                                                                </div>
                                                            ) : (
                                                                <Input type="text" className="h-9 bg-black/50 text-xs border-white/10" value={v.textFields[c.id] || ''} onChange={(e) => handleVehicleTextChange(v.id, c.id, e.target.value)} placeholder={`${c.name}`} />
                                                            )}
                                                        </div>
                                                    )
                                                })}
                                                
                                                {!activeColumns.some((col: any) => col.name.toLowerCase().includes('valor') || col.name.toLowerCase().includes('preço') || col.name.toLowerCase().includes('preco')) && (
                                                    <div className="w-32 shrink-0">
                                                        <Input className="h-9 bg-black/50 text-xs border-white/10" value={v.extraValor} onChange={(e) => handleVehicleChange(v.id, 'extraValor', e.target.value)} placeholder="R$ 0,00" />
                                                    </div>
                                                )}

                                                <div className="w-56 shrink-0">
                                                    <Input className="h-9 bg-black/50 text-xs border-white/10" value={v.observacoesGOS} onChange={(e) => handleVehicleChange(v.id, 'observacoesGOS', e.target.value)} placeholder="Opcional..." />
                                                </div>

                                                <div className="w-24 shrink-0 flex items-center justify-center h-9 bg-black/30 border border-white/5 rounded">
                                                    <label className="flex items-center gap-2 cursor-pointer text-xs text-gray-300 w-full h-full justify-center">
                                                        <input type="checkbox" className="w-4 h-4 rounded border-white/10 bg-black/50 text-indigo-600 focus:ring-indigo-500" checked={v.contemVideo} onChange={(e) => handleVehicleChange(v.id, 'contemVideo', e.target.checked)} />
                                                        Sim
                                                    </label>
                                                </div>

                                                <div className="w-52 shrink-0 flex flex-col gap-2">
                                                    <label className="h-9 w-full flex items-center justify-center bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-400 rounded border border-indigo-500/20 cursor-pointer text-xs font-semibold transition-colors">
                                                        <Upload className="w-3 h-3 mr-2" /> {v.imageFiles.length > 0 ? `${v.imageFiles.length} foto(s)` : 'Anexar Fotos'}
                                                        <input type="file" multiple accept="image/*" className="hidden" onChange={(e) => {
                                                            if (e.target.files) handleVehicleImageChange(v.id, Array.from(e.target.files));
                                                        }} />
                                                    </label>
                                                    {v.imageFiles.length > 0 && (
                                                        <div className="flex flex-wrap gap-1.5">
                                                            {v.imageFiles.map((file, idx) => (
                                                                <div key={idx} className="relative w-8 h-8 group/img">
                                                                    <img src={URL.createObjectURL(file)} className="w-full h-full object-cover rounded shadow-sm border border-white/10" />
                                                                    <button onClick={() => removeVehicleImage(v.id, idx)} className="absolute -top-1.5 -right-1.5 bg-red-500 hover:bg-red-600 rounded-full w-4 h-4 flex items-center justify-center opacity-0 group-hover/img:opacity-100 transition-opacity z-10 shadow-lg">
                                                                        <X className="w-2.5 h-2.5 text-white"/>
                                                                    </button>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>

                                                <div className="w-10 shrink-0 flex items-start justify-center pt-1">
                                                    {vehicles.length > 1 && (
                                                        <button onClick={() => removeVehicleRow(v.id)} className="p-2 text-gray-500 hover:text-red-400 hover:bg-red-500/10 rounded transition-all" title="Remover linha">
                                                            <Trash2 className="w-4 h-4" />
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                    
                                    <div className="mt-4 border-t border-white/5 pt-4">
                                        <Button variant="outline" onClick={addVehicleRow} className="bg-white/5 border-white/10 hover:bg-white/10 text-white text-xs h-9 px-4">
                                            <Plus className="w-4 h-4 mr-2" /> Adicionar Mais Um Veículo
                                        </Button>
                                    </div>
                                </div>

                                <div className="pt-6 border-t border-white/10">
                                    <Button 
                                        onClick={handleSave} 
                                        disabled={isSaving}
                                        variant="secondary"
                                        className="w-full h-12 bg-gray-200 hover:bg-gray-300 text-indigo-900 text-lg font-bold shadow-lg transition-all active:scale-[0.98]"
                                    >
                                        {isSaving ? (
                                            <Loader2 className="w-5 h-5 mr-2 animate-spin text-indigo-900" />
                                        ) : (
                                            <Save className="w-5 h-5 mr-2 text-indigo-900" />
                                        )}
                                        {isSaving ? "Salvando e Processando..." : "Salvar Veículo"}
                                    </Button>
                                </div>
                            </CardContent>
                        </Card>
                    )}
                </div>

            )}


            {editingTask && (
                <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4">
                    <div className="bg-zinc-900 border border-white/10 rounded-xl p-6 max-w-lg w-full max-h-[90vh] overflow-y-auto">
                        <div className="flex justify-between items-center mb-4">
                            <h2 className="text-xl font-bold text-white">Editar Veículo</h2>
                            <button onClick={() => setEditingTask(null)} className="text-gray-400 hover:text-white"><X className="w-5 h-5"/></button>
                        </div>
                        {editingVeiculo ? (
                            <div className="space-y-4">
                                <p className="text-sm text-gray-400">Modifique os dados abaixo. As alterações serão salvas no banco de dados e refletidas na tarefa do ClickUp vinculada.</p>

                                {(() => {
                                    const { versions } = extractDesignVersions(editingVeiculo.design_state, {
                                        fallbackDados: editingVeiculo.dados,
                                    });
                                    const latestVer = versions[versions.length - 1];
                                    if (!latestVer) return null;
                                    return (
                                        <div className="bg-cyan-500/10 border border-cyan-500/30 rounded-lg p-3 text-xs text-cyan-200 space-y-1">
                                            <div className="font-bold text-cyan-300">
                                                Última versão ativa: Versão {latestVer.versionNumber} ({latestVer.rowCount} {latestVer.rowCount === 1 ? "linha" : "linhas"})
                                            </div>
                                            <p className="text-cyan-100/80">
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
                                            <Label className="text-gray-300">{k}</Label>
                                            <Input 
                                                value={editingVeiculo.dados[k] ?? ""} 
                                                onChange={(e) => {
                                                    const newDados = {...editingVeiculo.dados};
                                                    newDados[k] = e.target.value;
                                                    setEditingVeiculo({...editingVeiculo, dados: newDados});
                                                }}
                                                className="bg-black/50 border-white/10 text-white"
                                            />
                                        </div>
                                    ))}

                                <div className="pt-4 flex justify-end gap-2 border-t border-white/10">
                                    <Button variant="ghost" onClick={() => setEditingTask(null)} className="text-gray-400 hover:text-white">Cancelar</Button>
                                    <Button onClick={handleSaveEdit} disabled={isSavingEdit} variant="secondary" className="bg-gray-200 hover:bg-gray-300 text-indigo-900 font-bold">
                                        {isSavingEdit ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Save className="w-4 h-4 mr-2" />}
                                        Salvar Alterações
                                    </Button>
                                </div>
                            </div>
                        ) : (
                            <div className="flex flex-col items-center justify-center p-8 text-gray-400">
                                <Loader2 className="w-8 h-8 animate-spin mb-2 text-indigo-500" />
                                <p>Carregando dados do veículo...</p>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {historyModalTask && (
                <div className="fixed inset-0 bg-black/80 flex items-center justify-center z-50 p-4">
                    <div className="bg-zinc-900 border border-white/10 rounded-xl p-6 max-w-xl w-full max-h-[85vh] flex flex-col shadow-2xl">
                        <div className="flex justify-between items-start pb-4 border-b border-white/10 mb-4">
                            <div>
                                <div className="flex items-center gap-2">
                                    <History className="w-5 h-5 text-amber-400" />
                                    <h2 className="text-lg font-bold text-white">Histórico do Veículo</h2>
                                </div>
                                <p className="text-xs text-gray-400 mt-1 line-clamp-1">{historyModalTask.name}</p>
                            </div>
                            <button onClick={() => setHistoryModalTask(null)} className="text-gray-400 hover:text-white p-1">
                                <X className="w-5 h-5"/>
                            </button>
                        </div>

                        <div className="flex-1 overflow-y-auto pr-1 space-y-4">
                            {isLoadingHistory ? (
                                <div className="flex flex-col items-center justify-center py-12 text-amber-400">
                                    <Loader2 className="w-8 h-8 animate-spin mb-3" />
                                    <p className="text-sm text-gray-400">Consultando histórico do veículo...</p>
                                </div>
                            ) : !historyVeiculo ? (
                                <div className="text-center py-12 text-gray-400 space-y-2">
                                    <AlertCircle className="w-8 h-8 mx-auto text-gray-500" />
                                    <p className="text-sm">Veículo não encontrado no banco de dados local.</p>
                                </div>
                            ) : (!historyVeiculo.historico || !Array.isArray(historyVeiculo.historico) || historyVeiculo.historico.length === 0) ? (
                                <div className="text-center py-12 text-gray-400 space-y-2">
                                    <History className="w-8 h-8 mx-auto text-gray-600" />
                                    <p className="text-sm text-gray-300 font-medium">Nenhum evento registrado ainda.</p>
                                    <p className="text-xs text-gray-500">
                                        Criado em: {historyVeiculo.createdAt ? new Date(historyVeiculo.createdAt).toLocaleString('pt-BR') : 'Data não informada'}
                                    </p>
                                    <p className="text-xs text-gray-500">
                                        Status de Artes: {historyVeiculo.design_state ? "Possui artes geradas" : "Nenhuma arte gerada ainda"}
                                    </p>
                                </div>
                            ) : (
                                <div className="relative pl-6 space-y-6 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-white/10">
                                    {historyVeiculo.historico.slice().reverse().map((item: any, idx: number) => {
                                        const badgeConfig = (() => {
                                            switch (item.acao) {
                                                case "CRIADO_MANUAL":
                                                    return { bg: "bg-blue-500/20 text-blue-300 border-blue-500/30", dot: "bg-blue-500", label: "Criação Manual" };
                                                case "CRIADO_ESTOQUE":
                                                case "CRIADO_ESTOQUE_API":
                                                    return { bg: "bg-emerald-500/20 text-emerald-300 border-emerald-500/30", dot: "bg-emerald-500", label: "Estoque API" };
                                                case "IMPORTADO_TABELA":
                                                    return { bg: "bg-indigo-500/20 text-indigo-300 border-indigo-500/30", dot: "bg-indigo-500", label: "Importado p/ Tabela" };
                                                case "GERADO_IMAGEM":
                                                    return { bg: "bg-purple-500/20 text-purple-300 border-purple-500/30", dot: "bg-purple-500", label: "Artes Geradas" };
                                                case "REFEITO_IMAGEM":
                                                    return { bg: "bg-amber-500/20 text-amber-300 border-amber-500/30", dot: "bg-amber-500", label: "Arte Refeita" };
                                                case "EDITADO_DADOS":
                                                    return { bg: "bg-cyan-500/20 text-cyan-300 border-cyan-500/30", dot: "bg-cyan-500", label: "Dados Editados" };
                                                default:
                                                    return { bg: "bg-zinc-700 text-zinc-300 border-zinc-600", dot: "bg-zinc-400", label: item.acao || "Ação" };
                                            }
                                        })();

                                        const dateStr = item.data ? new Date(item.data).toLocaleString('pt-BR') : 'Agora';

                                        return (
                                            <div key={idx} className="relative group">
                                                <div className={`absolute -left-[19px] top-1.5 w-3 h-3 rounded-full border-2 border-zinc-900 ${badgeConfig.dot}`} />
                                                <div className="bg-zinc-800/60 border border-white/5 rounded-lg p-3 hover:border-white/10 transition-colors space-y-1.5">
                                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                                        <span className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${badgeConfig.bg}`}>
                                                            {badgeConfig.label}
                                                        </span>
                                                        <span className="text-[11px] text-gray-400 font-mono">
                                                            {dateStr}
                                                        </span>
                                                    </div>
                                                    <h4 className="text-sm font-semibold text-white">{item.titulo}</h4>

                                                    {/* Visualização rica de Diferenças (Diff) */}
                                                    {item.metadata?.alteracoes && Array.isArray(item.metadata.alteracoes) && item.metadata.alteracoes.length > 0 ? (
                                                        <div className="mt-2 space-y-1.5 bg-black/40 p-2.5 rounded border border-white/5 text-xs">
                                                            <div className="text-[10px] font-bold uppercase tracking-wider text-cyan-400 mb-1 flex items-center gap-1">
                                                                <span>Campos modificados:</span>
                                                            </div>
                                                            {item.metadata.alteracoes.map((alt: any, aIdx: number) => (
                                                                <div key={aIdx} className="grid grid-cols-1 sm:grid-cols-3 gap-1 py-1 border-b border-white/5 last:border-0 font-mono text-[11px]">
                                                                    <span className="text-gray-400 font-sans font-medium">{alt.campo}:</span>
                                                                    <span className="text-red-400/80 line-through truncate" title={alt.anterior}>{alt.anterior}</span>
                                                                    <span className="text-emerald-400 font-bold truncate" title={alt.novo}>➔ {alt.novo}</span>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    ) : item.metadata?.campos && Array.isArray(item.metadata.campos) && item.metadata.campos.length > 0 ? (
                                                        /* Visualização rica de Campos preenchidos na geração/refazer */
                                                        <div className="mt-2 space-y-1 bg-black/40 p-2.5 rounded border border-white/5 text-xs">
                                                            <div className="text-[10px] font-bold uppercase tracking-wider text-purple-300 mb-1 flex items-center justify-between">
                                                                <span>Dados preenchidos no gerador:</span>
                                                                {item.metadata.totalLinhas && (
                                                                    <span className="text-gray-400 font-normal">Tabela: {item.metadata.totalLinhas} linha(s)</span>
                                                                )}
                                                            </div>
                                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1 text-[11px] pt-1">
                                                                {item.metadata.campos.map((c: any, cIdx: number) => (
                                                                    <div key={cIdx} className="flex items-baseline justify-between gap-1 py-0.5 border-b border-white/5">
                                                                        <span className="text-gray-400 truncate">{c.campo}:</span>
                                                                        <span className="text-white font-medium truncate max-w-[150px]" title={c.valor}>{c.valor}</span>
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        </div>
                                                    ) : item.detalhes ? (
                                                        <p className="text-xs text-gray-300 whitespace-pre-wrap">{item.detalhes}</p>
                                                    ) : null}

                                                    <div className="pt-1 flex items-center text-[11px] text-gray-400">
                                                        <span className="text-gray-500 mr-1">Por:</span>
                                                        <span className="text-indigo-300 font-medium">{item.usuario || "Sistema"}</span>
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>

                        <div className="pt-4 border-t border-white/10 flex justify-end">
                            <Button variant="ghost" onClick={() => setHistoryModalTask(null)} className="text-gray-300 hover:text-white">
                                Fechar
                            </Button>
                        </div>
                    </div>
                </div>
            )}

            <RefazerVersionModal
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
            <div className="w-full bg-black/50 border border-white/10 rounded-md p-2 text-white flex justify-between items-center cursor-pointer select-none min-h-[42px]" onClick={() => setOpen(!open)}>
                <span className="truncate text-sm">
                    {selected.length === 0 ? placeholder : `${selected.length} selecionado(s)`}
                </span>
                <span className="text-xs text-gray-400">▼</span>
            </div>
            {open && (
                <>
                    <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
                    <div className="absolute top-full left-0 w-full mt-1 bg-zinc-800 border border-white/10 rounded-md shadow-2xl z-50 max-h-60 overflow-y-auto p-1 space-y-1">
                        <div className="flex items-center gap-2 p-2 hover:bg-white/5 rounded cursor-pointer transition-colors" onClick={() => { onChange([]); setOpen(false); }}>
                            <input type="checkbox" checked={selected.length === 0} readOnly className="pointer-events-none w-4 h-4 rounded border-white/20 bg-black/50 text-indigo-500 focus:ring-indigo-500" />
                            <span className="text-sm text-gray-200">Todos</span>
                        </div>
                        {options.map((opt: any, i: number) => {
                            const val = typeof valueKey === 'function' ? valueKey(opt) : opt[valueKey];
                            const label = renderLabel(opt);
                            return (
                                <div key={i} className="flex items-center gap-2 p-2 hover:bg-white/5 rounded cursor-pointer transition-colors" onClick={() => toggleOpt(val)}>
                                    <input type="checkbox" checked={selected.includes(val)} readOnly className="pointer-events-none w-4 h-4 rounded border-white/20 bg-black/50 text-indigo-500 focus:ring-indigo-500" />
                                    <span className="text-sm text-gray-200 truncate">{label}</span>
                                </div>
                            );
                        })}
                    </div>
                </>
            )}

        </div>
    );
}
