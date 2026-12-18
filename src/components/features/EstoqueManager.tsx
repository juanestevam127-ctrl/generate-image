"use client";

import React, { useState } from "react";
import { useStore } from "@/lib/store-context";
import { 
    fetchBndvInventoryAction, 
    fetchBoomInventoryAction, 
    fetchLojaConectadaInventoryAction, 
    fetchAutoCertoInventoryAction, 
    fetchRevendaMaisInventoryAction,
    fetchAutoConfInventoryAction,
    fetchNocoDbInventoryAction,
    fetchWebMotorsInventoryAction,
    fetchAccentoInventoryAction,
    fetchProsperitaXmlInventoryAction,
    fetchOlxInventoryAction,
    triggerOlxSyncAction,
    syncAndCacheEstoqueVehiclesAction,
    importEstoqueVehiclesAction,
    linkEstoqueVehicleToClickupAction,
    unlinkEstoqueVehicleAction
} from "@/app/actions/estoque";
import { getVeiculosOperadorByClienteAction } from "@/app/actions/veiculo";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { 
    Loader2, 
    RefreshCw, 
    Car, 
    Info, 
    Image as ImageIcon, 
    Download, 
    CheckCircle2, 
    UploadCloud, 
    CheckSquare, 
    Square, 
    Video, 
    ExternalLink,
    Filter,
    Search,
    Link as LinkIcon,
    Unlink
} from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { cn } from "@/lib/utils";

export function EstoqueManager() {
    const { clients } = useStore();
    const [selectedClientId, setSelectedClientId] = useState("");
    const [isLoading, setIsLoading] = useState(false);
    const [vehicles, setVehicles] = useState<any[]>([]);
    const [error, setError] = useState<string | null>(null);
    const [olxStatusSync, setOlxStatusSync] = useState<string>("idle");
    const [olxUltimaAtualizacao, setOlxUltimaAtualizacao] = useState<string | null>(null);
    const [isTriggeringOlx, setIsTriggeringOlx] = useState(false);
    const [selectedVehicle, setSelectedVehicle] = useState<any | null>(null);
    const [isDownloading, setIsDownloading] = useState(false);
    const [downloadingSingle, setDownloadingSingle] = useState<number | null>(null);

    // Multi-selection
    const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
    const [searchTerm, setSearchTerm] = useState("");

    // Clickup Tracking State: map from externalKey/plate/name to { clickupTaskId, status, statusColor }
    const [importedTracking, setImportedTracking] = useState<Record<string, { taskId: string; status: string; statusColor?: string }>>({});
    
    // Import Modal State
    const [importModalOpen, setImportModalOpen] = useState(false);
    const [isImporting, setIsImporting] = useState(false);
    const [vehiclesToImport, setVehiclesToImport] = useState<any[]>([]);
    const [selectedLayoutId, setSelectedLayoutId] = useState<string>("");
    const [customTextFields, setCustomTextFields] = useState<Record<string, Record<string, string>>>({});
    const [importContemVideoMap, setImportContemVideoMap] = useState<Record<string, boolean>>({});
    const [importObservacoesMap, setImportObservacoesMap] = useState<Record<string, string>>({});

    // Link Task Modal State
    const [linkModalVehicle, setLinkModalVehicle] = useState<any | null>(null);
    const [manualTaskIdInput, setManualTaskIdInput] = useState("");
    const [isLinking, setIsLinking] = useState(false);

    const activeClient = clients.find(c => c.id === selectedClientId);

    // Filtra clientes ativos que têm integração de estoque configurada
    const integratedClients = clients
        .filter(c => c.clienteAtivo !== false && c.integracaoTipo && c.integracaoTipo !== "none")
        .sort((a, b) => a.name.localeCompare(b.name));

    const parsePictures = (pictureJs: string) => {
        if (!pictureJs) return [];
        try {
            const parsed = JSON.parse(pictureJs);
            return Array.isArray(parsed) ? parsed : [];
        } catch (e) {
            return [];
        }
    };

    const parseItems = (itemJs: string) => {
        if (!itemJs) return [];
        try {
            const parsed = JSON.parse(itemJs);
            return Array.isArray(parsed) ? parsed : [];
        } catch (e) {
            return [];
        }
    };

    const downloadSingleImage = async (url: string, index: number) => {
        setDownloadingSingle(index);
        try {
            const proxyUrl = `/api/proxy-image?url=${encodeURIComponent(url)}`;
            const res = await fetch(proxyUrl);
            if (!res.ok) throw new Error("Failed to fetch image");
            const blob = await res.blob();
            const blobUrl = window.URL.createObjectURL(blob);
            const a = document.createElement("a");
            a.style.display = "none";
            a.href = blobUrl;
            a.download = `veiculo_foto_${index + 1}.jpg`;
            document.body.appendChild(a);
            a.click();
            window.URL.revokeObjectURL(blobUrl);
            document.body.removeChild(a);
        } catch (err) {
            console.error("Erro ao baixar foto:", err);
            alert("Erro ao baixar a foto.");
        } finally {
            setDownloadingSingle(null);
        }
    };

    const handleDownloadImages = async (pictures: any[]) => {
        setIsDownloading(true);
        try {
            for (let i = 0; i < pictures.length; i++) {
                const pic = pictures[i];
                const proxyUrl = `/api/proxy-image?url=${encodeURIComponent(pic.Link)}`;
                const res = await fetch(proxyUrl);
                if (!res.ok) continue;
                const blob = await res.blob();
                const blobUrl = window.URL.createObjectURL(blob);
                const a = document.createElement("a");
                a.style.display = "none";
                a.href = blobUrl;
                a.download = `veiculo_foto_${i + 1}.jpg`;
                document.body.appendChild(a);
                a.click();
                window.URL.revokeObjectURL(blobUrl);
                document.body.removeChild(a);
                await new Promise(r => setTimeout(r, 200)); 
            }
        } catch (err) {
            console.error("Erro ao baixar fotos:", err);
            alert("Erro ao baixar algumas fotos.");
        } finally {
            setIsDownloading(false);
        }
    };

    // Recarrega status dos veículos importados no ClickUp
    const refreshImportedTracking = async (clientId: string, currentVehicles: any[]) => {
        try {
            const opRes = await getVeiculosOperadorByClienteAction(clientId);
            if (!opRes.success || !opRes.data) return;

            const existingOps = opRes.data;
            const mapping: Record<string, { taskId: string; status: string; statusColor?: string }> = {};
            const statusesMap: Record<string, { status: string; statusColor?: string }> = {};

            existingOps.forEach((op: any) => {
                if (op.clickupTaskId) {
                    statusesMap[op.clickupTaskId] = {
                        status: op.statusClickup || op.status_clickup || "Importado",
                    };
                }
            });

            function cleanStr(s: any): string {
                return String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
            }

            currentVehicles.forEach((v) => {
                const vKey = String(v.vehicleExternalKey || "");
                if (!vKey) return;

                // 1. Casa direto pela chave externa (_externalKey)
                let match = existingOps.find((op: any) => {
                    const d = op.dados || {};
                    return d._externalKey && String(d._externalKey) === vKey;
                });

                // 2. Se não casou por chave (ex: XML com IDs novos), tenta casar por Marca + Modelo + Ano/Cor
                if (!match) {
                    const vMarca = cleanStr(v.markName);
                    const vModel = cleanStr(v.modelName);
                    const vAno = cleanStr(String(v.year || '').split('/')[0]);
                    const vCor = cleanStr(v.color);

                    match = existingOps.find((op: any) => {
                        const d = op.dados || {};
                        const dbMarca = cleanStr(d.Marca);
                        const dbModel = cleanStr(d['Nome do Veiculo'] || d['Título']);
                        const dbAno = cleanStr(String(d.Ano || '').split('/')[0]);
                        const dbCor = cleanStr(d.Cor);

                        const marcaMatch = vMarca && dbMarca && (vMarca.includes(dbMarca) || dbMarca.includes(vMarca));
                        const modelMatch = vModel && dbModel && (vModel.includes(dbModel) || dbModel.includes(vModel));
                        const anoMatch = !vAno || !dbAno || vAno === dbAno;
                        const corMatch = !vCor || !dbCor || vCor === dbCor;

                        return marcaMatch && modelMatch && anoMatch && corMatch;
                    });
                }

                if (match && match.clickupTaskId) {
                    const st = statusesMap[match.clickupTaskId] || { status: "Vinculado", statusColor: "#6366f1" };
                    mapping[vKey] = {
                        taskId: match.clickupTaskId,
                        status: st.status,
                        statusColor: st.statusColor
                    };
                }
            });

            setImportedTracking(mapping);
        } catch (err) {
            console.error("Error loading imported tracking:", err);
        }
    };

    const handleSync = async () => {
        if (!selectedClientId) return;
        setIsLoading(true);
        setError(null);
        setVehicles([]);
        setSelectedKeys([]);
        setImportedTracking({});
        
        const client = clients.find(c => c.id === selectedClientId);
        let fetchedList: any[] = [];
        
        try {
            if (client?.integracaoTipo === "BNDV") {
                const result = await fetchBndvInventoryAction(selectedClientId);
                if (result.success && result.data) {
                    fetchedList = result.data;
                } else {
                    setError(result.error || "Erro ao sincronizar estoque.");
                }
            } else if (client?.integracaoTipo === "BOOM") {
                const result = await fetchBoomInventoryAction(selectedClientId);
                if (result.success && result.data) {
                    fetchedList = result.data;
                } else {
                    setError(result.error || "Erro ao sincronizar estoque.");
                }
            } else if (client?.integracaoTipo === "LOJA_CONECTADA") {
                const result = await fetchLojaConectadaInventoryAction(selectedClientId);
                if (result.success && result.data) {
                    fetchedList = result.data;
                } else {
                    setError(result.error || "Erro ao sincronizar estoque da Loja Conectada.");
                }
            } else if (client?.integracaoTipo === "AUTOCERTO") {
                const result = await fetchAutoCertoInventoryAction(selectedClientId);
                if (result.success && result.data) {
                    fetchedList = result.data;
                } else {
                    setError(result.error || "Erro ao sincronizar estoque AutoCerto.");
                }
            } else if (client?.integracaoTipo === "REVENDA_MAIS") {
                const result = await fetchRevendaMaisInventoryAction(selectedClientId);
                if (result.success && result.data) {
                    fetchedList = result.data;
                } else {
                    setError(result.error || "Erro ao sincronizar estoque Revenda Mais.");
                }
            } else if (client?.integracaoTipo === "NOCODB") {
                const result = await fetchNocoDbInventoryAction(selectedClientId);
                if (result.success && result.data) {
                    fetchedList = result.data;
                } else {
                    setError(result.error || "Erro ao sincronizar estoque do NocoDB.");
                }
            } else if (client?.integracaoTipo === "AUTOCONF") {
                const result = await fetchAutoConfInventoryAction(selectedClientId);
                if (result.success && result.data) {
                    fetchedList = result.data;
                } else {
                    setError(result.error || "Erro ao sincronizar estoque AutoConf.");
                }
            } else if (client?.integracaoTipo === "WEBMOTORS") {
                const result = await fetchWebMotorsInventoryAction(selectedClientId);
                if (result.success && result.data) {
                    fetchedList = result.data;
                } else {
                    setError(result.error || "Erro ao sincronizar estoque WebMotors.");
                }
            } else if (client?.integracaoTipo === "ACCENTO") {
                const result = await fetchAccentoInventoryAction(selectedClientId);
                if (result.success && result.data) {
                    fetchedList = result.data;
                } else {
                    setError(result.error || "Erro ao sincronizar estoque Accento ERP.");
                }
            } else if (client?.integracaoTipo === "XML_PROSPERITA") {
                const result = await fetchProsperitaXmlInventoryAction(selectedClientId);
                if (result.success && result.data) {
                    fetchedList = result.data;
                } else {
                    setError(result.error || "Erro ao sincronizar estoque XML.");
                }
            } else if (client?.integracaoTipo === "OLX") {
                const result = await fetchOlxInventoryAction(selectedClientId);
                if (result.success && result.data) {
                    fetchedList = result.data;
                    setOlxStatusSync(result.olxStatusSync || "idle");
                    setOlxUltimaAtualizacao(result.olxUltimaAtualizacao || null);
                } else {
                    setError(result.error || "Erro ao carregar estoque OLX salvo.");
                }
            } else {
                setError("Integração não suportada ainda.");
            }

            setVehicles(fetchedList);
            if (fetchedList.length > 0) {
                await Promise.all([
                    refreshImportedTracking(selectedClientId, fetchedList),
                    syncAndCacheEstoqueVehiclesAction(selectedClientId, fetchedList),
                ]);
            }
        } catch (e: any) {
            setError("Erro interno ao sincronizar: " + e.message);
        } finally {
            setIsLoading(false);
        }
    };

    // Selection handlers
    const toggleSelectAll = () => {
        const unimported = filteredVehicles.filter(v => !importedTracking[String(v.vehicleExternalKey)]);
        if (selectedKeys.length === unimported.length && unimported.length > 0) {
            setSelectedKeys([]);
        } else {
            setSelectedKeys(unimported.map(v => String(v.vehicleExternalKey)));
        }
    };

    const toggleSelectVehicle = (key: string, e?: React.MouseEvent) => {
        if (e) e.stopPropagation();
        if (importedTracking[key]) return; // Já importado
        setSelectedKeys(prev => 
            prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]
        );
    };

    // Open Import Modal
    const openImportModal = (vehicleList: any[]) => {
        if (!activeClient?.clickupTarefaId) {
            alert("Atenção: Este cliente não possui a Tarefa de Serviços do ClickUp vinculada no cadastro de clientes!");
            return;
        }
        setVehiclesToImport(vehicleList);

        const defaultLayoutId = activeClient.layouts && activeClient.layouts.length > 0 ? activeClient.layouts[0].id : "";
        setSelectedLayoutId(defaultLayoutId);

        recomputeInitialFields(vehicleList, defaultLayoutId);
        setImportModalOpen(true);
    };

    const recomputeInitialFields = (vehicleList: any[], layoutId: string) => {
        if (!activeClient) return;

        const targetLayout = activeClient.layouts?.find(l => l.id === layoutId);
        const currentCols = (targetLayout && targetLayout.columns && targetLayout.columns.length > 0)
            ? targetLayout.columns
            : activeClient.columns;

        // Inicializa mapeamento com base nas colunas
        const initialCustom: Record<string, Record<string, string>> = {};
        const initialVideo: Record<string, boolean> = {};
        const initialObs: Record<string, string> = {};

        vehicleList.forEach(v => {
            const vKey = String(v.vehicleExternalKey);
            initialCustom[vKey] = {};
            initialVideo[vKey] = false;
            initialObs[vKey] = "";

            currentCols.forEach((col: any) => {
                if (col.type === "text" || col.type === "checkbox") {
                    const cName = col.name.toLowerCase();
                    if (cName.includes("marca") || cName.includes("fabricante")) {
                        initialCustom[vKey][col.id] = v.markName && v.markName !== "N/A" ? v.markName : "";
                    } else if (cName.includes("nome") || cName.includes("veiculo") || cName.includes("veículo") || cName.includes("modelo") || cName.includes("carro")) {
                        initialCustom[vKey][col.id] = (v.markName && v.markName !== "N/A" ? `${v.markName} ` : "") + (v.modelName || v.versionName || "");
                    } else if (cName.includes("ano")) {
                        initialCustom[vKey][col.id] = v.year ? String(v.year) : "";
                    } else if (cName.includes("cor")) {
                        initialCustom[vKey][col.id] = v.color && v.color !== "N/A" ? v.color : "";
                    } else if (cName.includes("pre") || cName.includes("valor")) {
                        initialCustom[vKey][col.id] = v.saleValue ? new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v.saleValue) : "";
                    } else if (cName.includes("km") || cName.includes("quilo")) {
                        initialCustom[vKey][col.id] = v.km ? `${v.km.toLocaleString('pt-BR')} km` : "";
                    } else if (cName.includes("cambio") || cName.includes("câmbio")) {
                        initialCustom[vKey][col.id] = v.transmissionName && v.transmissionName !== "N/A" ? v.transmissionName : "";
                    } else if (cName.includes("combustivel") || cName.includes("combustível")) {
                        initialCustom[vKey][col.id] = v.fuelName && v.fuelName !== "N/A" ? v.fuelName : "";
                    } else if (cName.includes("placa")) {
                        initialCustom[vKey][col.id] = v.plate && v.plate !== "N/A" ? v.plate : "";
                    }
                }
            });

            // Valor extra caso o cliente não tenha coluna de valor
            const hasValorCol = currentCols.some((col: any) => col.name.toLowerCase().includes('valor') || col.name.toLowerCase().includes('preço') || col.name.toLowerCase().includes('preco'));
            if (!hasValorCol) {
                initialCustom[vKey]["_extraValor"] = v.saleValue ? new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v.saleValue) : "";
            }
        });

        setCustomTextFields(initialCustom);
        setImportContemVideoMap(initialVideo);
        setImportObservacoesMap(initialObs);
    };

    // Execute Import
    const handleExecuteImport = async () => {
        if (!activeClient || vehiclesToImport.length === 0) return;
        setIsImporting(true);

        try {
            const payloadItems = vehiclesToImport.map(v => {
                const vKey = String(v.vehicleExternalKey);
                return {
                    vehicle: v,
                    textFields: customTextFields[vKey] || {},
                    observacoesGOS: importObservacoesMap[vKey] || "",
                    contemVideo: !!importContemVideoMap[vKey]
                };
            });

            const res = await importEstoqueVehiclesAction({
                clienteId: activeClient.id,
                items: payloadItems
            });

            if (!res.success) {
                throw new Error(res.error || "Erro ao importar veículos.");
            }

            alert(`${vehiclesToImport.length} veículo(s) importado(s) com sucesso para o ClickUp!`);
            setImportModalOpen(false);
            setSelectedKeys([]);
            if (selectedVehicle) setSelectedVehicle(null);

            // Atualiza status na tela
            await refreshImportedTracking(activeClient.id, vehicles);

        } catch (err: any) {
            alert("Erro durante importação: " + err.message);
        } finally {
            setIsImporting(false);
        }
    };

    // Open Link Task Modal
    const openLinkModal = (vehicle: any, e?: React.MouseEvent) => {
        if (e) e.stopPropagation();
        const vKey = String(vehicle.vehicleExternalKey || "");
        const currentTracking = importedTracking[vKey];
        setLinkModalVehicle(vehicle);
        setManualTaskIdInput(currentTracking ? currentTracking.taskId : "");
    };

    // Confirm Link Task
    const handleConfirmLink = async () => {
        if (!activeClient || !linkModalVehicle || !manualTaskIdInput.trim()) return;
        setIsLinking(true);

        try {
            const res = await linkEstoqueVehicleToClickupAction({
                clienteId: activeClient.id,
                vehicle: linkModalVehicle,
                clickupTaskId: manualTaskIdInput.trim()
            });

            if (!res.success) {
                throw new Error(res.error || "Erro ao vincular tarefa.");
            }

            const vKey = String(linkModalVehicle.vehicleExternalKey || "");
            setImportedTracking(prev => ({
                ...prev,
                [vKey]: {
                    taskId: res.data!.taskId,
                    status: res.data!.status,
                    statusColor: res.data!.statusColor
                }
            }));

            // Remove de seleções caso estivesse marcado
            setSelectedKeys(prev => prev.filter(k => k !== vKey));
            setLinkModalVehicle(null);
            alert("Veículo vinculado com sucesso à tarefa do ClickUp!");
        } catch (err: any) {
            alert("Erro ao vincular: " + err.message);
        } finally {
            setIsLinking(false);
        }
    };

    // Unlink Task
    const handleUnlink = async () => {
        if (!activeClient || !linkModalVehicle) return;
        if (!confirm("Deseja realmente desvincular este veículo da tarefa do ClickUp?")) return;
        setIsLinking(true);

        try {
            const vKey = String(linkModalVehicle.vehicleExternalKey || "");
            const res = await unlinkEstoqueVehicleAction({
                clienteId: activeClient.id,
                vehicleExternalKey: vKey
            });

            if (!res.success) {
                throw new Error(res.error || "Erro ao desvincular.");
            }

            setImportedTracking(prev => {
                const updated = { ...prev };
                delete updated[vKey];
                return updated;
            });

            setLinkModalVehicle(null);
            alert("Vínculo removido com sucesso!");
        } catch (err: any) {
            alert("Erro ao desvincular: " + err.message);
        } finally {
            setIsLinking(false);
        }
    };

    const filteredVehicles = vehicles.filter(v => {
        if (!searchTerm) return true;
        const term = searchTerm.toLowerCase();
        return (
            v.markName?.toLowerCase().includes(term) ||
            v.modelName?.toLowerCase().includes(term) ||
            v.versionName?.toLowerCase().includes(term) ||
            v.plate?.toLowerCase().includes(term) ||
            String(v.year)?.toLowerCase().includes(term)
        );
    });

    const unimportedCount = filteredVehicles.filter(v => !importedTracking[String(v.vehicleExternalKey)]).length;

    return (
        <div className="flex flex-col gap-gutter-lg animate-in fade-in duration-300">
            {/* Page Header + Sync Bar */}
            <header className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md">
                <div className="flex flex-wrap items-center justify-between gap-gutter-md">
                    <div className="flex items-center gap-gutter-md">
                        <div className="w-11 h-11 rounded-md bg-light-primary-soft text-light-primary flex items-center justify-center shrink-0">
                            <Car className="w-5 h-5" />
                        </div>
                        <div className="flex flex-col gap-gutter-xs">
                            <h1 className="font-headline text-headline-lg text-light-on-surface">
                                Estoque dos Clientes
                            </h1>
                            <p className="font-body text-body-md text-light-on-surface-variant">
                                Sincronize o estoque integrado da loja e importe veículos para produção e disparo.
                            </p>
                        </div>
                    </div>
                </div>

                {integratedClients.length === 0 ? (
                    <div className="p-4 bg-warning-container border border-warning/30 rounded-lg text-on-warning-container text-body-sm flex gap-2">
                        <Info className="w-4 h-4 mt-0.5 shrink-0" />
                        <p>
                            Nenhum cliente possui integração de estoque configurada. Vá em Configurações Gerais - Gerenciar Clientes e adicione as credenciais de integração.
                        </p>
                    </div>
                ) : (
                    <div className="pt-gutter-md border-t border-light-outline-variant flex flex-wrap items-end gap-gutter-md">
                        <label htmlFor="select-cliente-estoque" className="flex-1 min-w-[260px] flex flex-col gap-gutter-xs">
                            <span className="font-label text-label-sm text-light-on-surface-variant">
                                Sincronizar Estoque Integrado — Cliente
                            </span>
                            <select
                                id="select-cliente-estoque"
                                className="w-full px-gutter-md py-gutter-sm rounded-lg bg-light-surface-container-low border border-light-outline-variant text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary outline-none"
                                value={selectedClientId}
                                onChange={(e) => {
                                    setSelectedClientId(e.target.value);
                                    setVehicles([]);
                                    setSelectedKeys([]);
                                    setImportedTracking({});
                                }}
                            >
                                <option value="">Selecione um cliente...</option>
                                {integratedClients.map(c => (
                                    <option key={c.id} value={c.id}>{c.name}</option>
                                ))}
                            </select>
                        </label>

                        <button
                            type="button"
                            onClick={handleSync}
                            disabled={!selectedClientId || isLoading}
                            className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded-lg bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-lg transition-colors duration-state-change ease-state-change disabled:opacity-50 w-full md:w-auto"
                        >
                            {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                            <span>Sincronizar Estoque</span>
                        </button>
                    </div>
                )}

                    {activeClient?.integracaoTipo === "OLX" && (
                        <div className="mt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-blue-200 bg-blue-50/80 px-4 py-3 text-xs">
                            <div className="flex flex-col gap-0.5">
                                <span className="font-bold text-blue-950">
                                    Estoque OLX em Cache (atualizado automaticamente às 05:00)
                                </span>
                                <span className="text-blue-800">
                                    {olxUltimaAtualizacao
                                        ? `Última atualização: ${new Date(olxUltimaAtualizacao).toLocaleString("pt-BR")}`
                                        : "Ainda não foi sincronizado nenhuma vez."}
                                    {olxStatusSync === "atualizando" && " • Atualização em andamento..."}
                                </span>
                            </div>
                            <button
                                type="button"
                                disabled={isTriggeringOlx || olxStatusSync === "atualizando"}
                                onClick={async () => {
                                    if (!selectedClientId) return;
                                    setIsTriggeringOlx(true);
                                    try {
                                        const origin = typeof window !== "undefined" ? window.location.origin : undefined;
                                        const res = await triggerOlxSyncAction(selectedClientId, origin);
                                        if (res.success) {
                                            setOlxStatusSync("atualizando");
                                            alert(res.message || "Atualização solicitada! Pode levar de 10 a 20 minutos.");
                                        } else {
                                            alert(res.error || "Erro ao solicitar atualização da OLX.");
                                        }
                                    } finally {
                                        setIsTriggeringOlx(false);
                                    }
                                }}
                                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#0037B0] hover:bg-[#1D4ED8] text-white font-bold shadow-xs transition-colors disabled:opacity-60 shrink-0"
                            >
                                {(isTriggeringOlx || olxStatusSync === "atualizando") ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                    <RefreshCw className="w-3.5 h-3.5" />
                                )}
                                <span>
                                    {olxStatusSync === "atualizando"
                                        ? "Atualizando na OLX (10-20 min)..."
                                        : "Não encontrou o veículo? Atualizar estoque"}
                                </span>
                            </button>
                        </div>
                    )}

                {error && (
                    <div className="p-3 bg-light-error-container border border-light-error/30 text-light-on-error-container rounded-lg text-body-sm">
                        {error}
                    </div>
                )}
            </header>

            {vehicles.length > 0 && (
                <section aria-label="Veículos no Estoque" className="bg-light-surface border border-light-outline-variant rounded-md overflow-hidden flex flex-col">
                    {/* Toolbar */}
                    <div className="p-gutter-md border-b border-light-outline-variant flex flex-wrap items-center justify-between gap-gutter-md">
                        <div className="flex items-center gap-gutter-sm">
                            <h2 className="font-title text-title-md text-light-on-surface">Veículos no Estoque</h2>
                            <span className="px-gutter-sm py-0.5 rounded-full bg-light-primary-soft text-light-on-primary-soft font-label text-label-sm tabular-nums">
                                {filteredVehicles.length}
                            </span>
                            {selectedKeys.length > 0 && (
                                <span className="px-gutter-sm py-0.5 rounded-full bg-light-secondary-container text-light-on-secondary-container font-label text-label-sm tabular-nums">
                                    {selectedKeys.length} selecionado(s)
                                </span>
                            )}
                        </div>

                        <div className="flex flex-wrap items-center gap-gutter-sm">
                            <div className="relative min-w-[240px]">
                                <Search className="w-4 h-4 text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                                <input
                                    type="search"
                                    placeholder="Buscar por modelo, marca..."
                                    value={searchTerm}
                                    onChange={(e) => setSearchTerm(e.target.value)}
                                    className="w-full pl-10 pr-gutter-md py-1.5 rounded-lg bg-light-surface-container-low border border-light-outline-variant text-body-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-1 focus:ring-light-primary outline-none"
                                />
                            </div>

                            <button
                                type="button"
                                onClick={toggleSelectAll}
                                className="inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded-lg border border-light-outline-variant bg-light-surface-container-low text-light-on-surface hover:border-light-primary font-label text-label-sm transition-colors duration-state-change"
                            >
                                {selectedKeys.length === unimportedCount && unimportedCount > 0 ? (
                                    <CheckSquare className="w-4 h-4 text-light-primary" />
                                ) : (
                                    <Square className="w-4 h-4 text-light-primary" />
                                )}
                                <span>Selecionar Disponíveis ({unimportedCount})</span>
                            </button>

                            {selectedKeys.length > 0 && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        const selectedVehiclesList = vehicles.filter(v => selectedKeys.includes(String(v.vehicleExternalKey)));
                                        openImportModal(selectedVehiclesList);
                                    }}
                                    className="inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded-lg bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-sm transition-colors duration-state-change"
                                >
                                    <UploadCloud className="w-4 h-4" />
                                    <span>Importar Selecionados ({selectedKeys.length})</span>
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Table */}
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse">
                            <thead className="bg-light-surface-container border-b border-light-outline-variant">
                                <tr>
                                    <th scope="col" className="px-gutter-md py-gutter-sm w-10">
                                        <input
                                            type="checkbox"
                                            aria-label="Selecionar todos"
                                            checked={selectedKeys.length === unimportedCount && unimportedCount > 0}
                                            onChange={toggleSelectAll}
                                            className="w-4 h-4 rounded border-light-outline-variant text-light-primary focus:ring-light-primary cursor-pointer"
                                        />
                                    </th>
                                    <th scope="col" className="px-gutter-sm py-gutter-sm text-light-on-surface-variant uppercase font-label text-label-sm">Foto</th>
                                    <th scope="col" className="px-gutter-md py-gutter-sm text-light-on-surface-variant uppercase font-label text-label-sm">Veículo / Modelo</th>
                                    <th scope="col" className="px-gutter-md py-gutter-sm text-light-on-surface-variant uppercase font-label text-label-sm">Ano</th>
                                    <th scope="col" className="px-gutter-md py-gutter-sm text-light-on-surface-variant uppercase font-label text-label-sm">KM</th>
                                    <th scope="col" className="px-gutter-md py-gutter-sm text-light-on-surface-variant uppercase font-label text-label-sm">Preço</th>
                                    <th scope="col" className="px-gutter-md py-gutter-sm text-light-on-surface-variant uppercase font-label text-label-sm">Placa</th>
                                    <th scope="col" className="px-gutter-md py-gutter-sm text-light-on-surface-variant uppercase font-label text-label-sm">ClickUp</th>
                                    <th scope="col" className="px-gutter-md py-gutter-sm text-light-on-surface-variant uppercase font-label text-label-sm text-right">Ação</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-light-outline-variant">
                                {filteredVehicles.map((v, idx) => {
                                    const vKey = String(v.vehicleExternalKey || idx);
                                    const pictures = parsePictures(v.pictureJs);
                                    const principalPic = pictures.find((p: any) => p.Principal === "true") || pictures[0];
                                    const isImported = !!importedTracking[vKey];
                                    const tracking = importedTracking[vKey];
                                    const isSelected = selectedKeys.includes(vKey);

                                    return (
                                        <tr
                                            key={vKey}
                                            className={cn(
                                                "hover:bg-light-primary-soft transition-colors duration-state-change cursor-pointer group",
                                                isSelected && "bg-light-primary-soft/80"
                                            )}
                                            onClick={() => setSelectedVehicle(v)}
                                        >
                                            <td className="px-gutter-md py-gutter-md" onClick={(e) => e.stopPropagation()}>
                                                <input
                                                    type="checkbox"
                                                    disabled={isImported}
                                                    checked={isSelected}
                                                    onChange={() => toggleSelectVehicle(vKey)}
                                                    className={cn(
                                                        "w-4 h-4 rounded border-light-outline-variant text-light-primary focus:ring-light-primary",
                                                        isImported ? "opacity-30 cursor-not-allowed" : "cursor-pointer"
                                                    )}
                                                />
                                            </td>

                                            <td className="px-gutter-sm py-gutter-md">
                                                <div className="relative w-14 h-11 rounded overflow-hidden border border-light-outline-variant bg-light-surface-container shrink-0">
                                                    {principalPic ? (
                                                        <img
                                                            src={principalPic.Link}
                                                            alt={`${v.markName} ${v.modelName}`}
                                                            referrerPolicy="no-referrer"
                                                            className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                                                        />
                                                    ) : (
                                                        <div className="w-full h-full flex items-center justify-center text-light-outline">
                                                            <ImageIcon className="w-4 h-4" />
                                                        </div>
                                                    )}
                                                    {pictures.length > 0 && (
                                                        <span className="absolute bottom-0 right-0 px-gutter-xs bg-navy-rail text-light-on-primary font-mono text-[10px] leading-4 tabular-nums">
                                                            {pictures.length}
                                                        </span>
                                                    )}
                                                </div>
                                            </td>

                                            <td className="px-gutter-md py-gutter-md">
                                                <div className="flex flex-col">
                                                    <span className="font-label text-label-sm text-light-primary uppercase">
                                                        {v.markName || "N/A"}
                                                    </span>
                                                    <div className="flex items-center gap-2">
                                                        <span className="font-label text-label-lg text-light-on-surface">
                                                            {v.modelName}
                                                        </span>
                                                        {v._estoqueStatus && (
                                                            <span
                                                                className={cn(
                                                                    "text-[10px] uppercase font-bold px-1.5 py-0.5 rounded-full",
                                                                    v._estoqueStatus === "ativo"
                                                                        ? "bg-success-container text-on-success-container"
                                                                        : "bg-warning-container text-on-warning-container"
                                                                )}
                                                            >
                                                                {v._estoqueStatus}
                                                            </span>
                                                        )}
                                                    </div>
                                                    {v.versionName && v.versionName !== v.modelName && (
                                                        <span className="font-body text-body-sm text-light-on-surface-variant line-clamp-1 max-w-xs">
                                                            {v.versionName}
                                                        </span>
                                                    )}
                                                </div>
                                            </td>

                                            <td className="px-gutter-md py-gutter-md font-mono text-mono-sm text-light-on-surface tabular-nums whitespace-nowrap">
                                                {v.year || "—"}
                                            </td>

                                            <td className="px-gutter-md py-gutter-md font-mono text-mono-sm text-light-on-surface-variant tabular-nums whitespace-nowrap">
                                                {v.km ? `${v.km.toLocaleString('pt-BR')} km` : "0 km"}
                                            </td>

                                            <td className="px-gutter-md py-gutter-md font-label text-label-lg text-on-success-container tabular-nums whitespace-nowrap">
                                                {v.saleValue ? new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v.saleValue) : "Sob consulta"}
                                            </td>

                                            <td className="px-gutter-md py-gutter-md font-mono text-mono-sm text-light-on-surface-variant uppercase tabular-nums whitespace-nowrap">
                                                {v.plate && v.plate !== "N/A" ? v.plate : (v.finalPlate ? `Final ${v.finalPlate}` : "—")}
                                            </td>

                                            <td className="px-gutter-sm py-gutter-md min-w-[140px] whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                                                {isImported ? (
                                                    <div
                                                        onClick={(e) => openLinkModal(v, e)}
                                                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-label-sm border bg-light-primary-soft border-light-primary/30 text-light-on-primary-soft hover:bg-light-secondary-container cursor-pointer transition-colors group/status"
                                                        title="Clique para alterar ou desvincular a tarefa do ClickUp"
                                                    >
                                                        <span
                                                            className="w-2 h-2 rounded-full shrink-0"
                                                            style={{ backgroundColor: tracking.statusColor || "#0037B0" }}
                                                        />
                                                        <span className="capitalize">{tracking.status}</span>
                                                        <span className="text-[10px] font-mono opacity-75">#{tracking.taskId}</span>
                                                        <LinkIcon className="w-3 h-3 ml-0.5 opacity-0 group-hover/status:opacity-100 transition-opacity text-light-primary" />
                                                    </div>
                                                ) : (
                                                    <button
                                                        type="button"
                                                        onClick={(e) => openLinkModal(v, e)}
                                                        className="inline-flex items-center gap-gutter-xs text-light-on-surface-variant hover:text-light-primary font-label text-label-sm transition-colors"
                                                        title="Vincular este veículo a uma tarefa existente no ClickUp"
                                                    >
                                                        <LinkIcon className="w-3.5 h-3.5" />
                                                        <span>Vincular tarefa</span>
                                                    </button>
                                                )}
                                            </td>

                                            <td className="px-gutter-md py-gutter-md text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                                                {isImported ? (
                                                    <span className="inline-flex items-center gap-1 px-gutter-sm py-1.5 rounded-lg bg-success-container text-on-success-container font-label text-label-sm">
                                                        <CheckCircle2 className="w-3.5 h-3.5" />
                                                        <span>Importado</span>
                                                    </span>
                                                ) : (
                                                    <button
                                                        type="button"
                                                        onClick={() => openImportModal([v])}
                                                        className="inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded-lg bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-sm transition-colors duration-state-change"
                                                    >
                                                        <UploadCloud className="w-3.5 h-3.5" />
                                                        <span>Importar</span>
                                                    </button>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </section>
            )}

            {/* MODAL DE IMPORTAÇÃO */}
            <Modal
                theme="light"
                isOpen={importModalOpen}
                onClose={() => !isImporting && setImportModalOpen(false)}
                title={`Importar ${vehiclesToImport.length} veículo(s) para o ClickUp`}
                className="max-w-6xl w-[95vw]"
            >
                <div className="space-y-5">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 bg-light-primary-soft border border-light-primary/25 rounded-lg text-xs text-light-on-primary-soft">
                        <div className="flex items-start gap-2.5">
                            <Info className="w-4 h-4 shrink-0 mt-0.5 text-light-primary" />
                            <div>
                                <p className="font-semibold mb-0.5">Mapeamento em Linhas por Veículo</p>
                                <p className="text-light-on-primary-soft/80">
                                    Preencha ou revise as informações nas colunas abaixo. Cada linha possui seu próprio campo de <strong>Observações</strong> e a opção individual <strong>Contém Vídeo</strong>.
                                </p>
                            </div>
                        </div>

                        {activeClient?.layouts && activeClient.layouts.length > 0 && (
                            <div className="flex items-center gap-2 shrink-0 bg-light-surface border border-light-outline-variant px-3 py-1.5 rounded-lg">
                                <label className="text-xs font-semibold text-light-on-surface whitespace-nowrap">
                                    Layout:
                                </label>
                                <select
                                    value={selectedLayoutId}
                                    onChange={(e) => {
                                        const newLayoutId = e.target.value;
                                        setSelectedLayoutId(newLayoutId);
                                        recomputeInitialFields(vehiclesToImport, newLayoutId);
                                    }}
                                    className="bg-light-surface-container-low border border-light-outline-variant rounded px-2.5 py-1 text-xs text-light-on-surface focus:ring-1 focus:ring-light-primary outline-none"
                                >
                                    <option value="">Padrão (Colunas do Cliente)</option>
                                    {activeClient.layouts.map(lay => (
                                        <option key={lay.id} value={lay.id}>
                                            {lay.tipo === 'feed' ? '🖼️ Feed' : lay.tipo === 'stories' ? '📱 Stories' : lay.tipo === 'vendido' ? '🏷️ Vendido' : '✨'} - {lay.nome}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        )}
                    </div>

                    <div className="overflow-x-auto w-full pb-4 max-h-[60vh]">
                        <div className="min-w-max flex flex-col gap-2.5">
                            {(() => {
                                const targetLayout = activeClient?.layouts?.find(l => l.id === selectedLayoutId);
                                const currentCols = (targetLayout && targetLayout.columns && targetLayout.columns.length > 0)
                                    ? targetLayout.columns
                                    : (activeClient?.columns || []);

                                return (
                                    <div className="flex items-center gap-3 px-3 text-xs font-semibold text-light-on-surface-variant border-b border-light-outline-variant pb-2">
                                        <div className="w-16 shrink-0">Foto</div>
                                        {currentCols.map((c: any) => {
                                            if (c.name.toLowerCase() === 'formato') return null;
                                            if (c.type !== 'text' && c.type !== 'checkbox') return null;
                                            return (
                                                <div key={c.id} className="w-44 shrink-0">
                                                    {c.name}
                                                </div>
                                            );
                                        })}
                                        {!currentCols.some((col: any) => col.name.toLowerCase().includes('valor') || col.name.toLowerCase().includes('preço') || col.name.toLowerCase().includes('preco')) && (
                                            <div className="w-32 shrink-0">Valor (ClickUp)</div>
                                        )}
                                        <div className="w-56 shrink-0">Observações - GOS</div>
                                        <div className="w-24 shrink-0 text-center">Contém Vídeo?</div>
                                    </div>
                                );
                            })()}

                            {vehiclesToImport.map((v) => {
                                const vKey = String(v.vehicleExternalKey);
                                const pics = parsePictures(v.pictureJs);
                                const principalPic = pics.find((p: any) => p.Principal === "true") || pics[0];
                                const fields = customTextFields[vKey] || {};

                                const targetLayout = activeClient?.layouts?.find(l => l.id === selectedLayoutId);
                                const currentCols = (targetLayout && targetLayout.columns && targetLayout.columns.length > 0)
                                    ? targetLayout.columns
                                    : (activeClient?.columns || []);

                                return (
                                    <div
                                        key={vKey}
                                        className="flex items-center gap-3 bg-light-surface-container-low p-2.5 rounded-lg border border-light-outline-variant hover:border-light-primary/50 transition-colors"
                                    >
                                        <div className="w-16 shrink-0 flex items-center justify-center">
                                            <div className="w-14 h-10 rounded overflow-hidden bg-light-surface border border-light-outline-variant relative shrink-0">
                                                {principalPic ? (
                                                    <img src={principalPic.Link} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                                                ) : (
                                                    <div className="w-full h-full flex items-center justify-center text-light-outline">
                                                        <ImageIcon className="w-3.5 h-3.5" />
                                                    </div>
                                                )}
                                                {pics.length > 0 && (
                                                    <span className="absolute bottom-0 right-0 bg-navy-rail text-[9px] px-1 rounded-tl text-white font-mono">
                                                        {pics.length}
                                                    </span>
                                                )}
                                            </div>
                                        </div>

                                        {currentCols.map((c: any) => {
                                            if (c.name.toLowerCase() === 'formato') return null;
                                            if (c.type !== 'text' && c.type !== 'checkbox') return null;

                                            return (
                                                <div key={c.id} className="w-44 shrink-0">
                                                    {c.type === "checkbox" ? (
                                                        <div className="flex items-center gap-3 h-9 px-2 bg-light-surface border border-light-outline-variant rounded">
                                                            <label className="flex items-center gap-1.5 cursor-pointer text-xs text-light-on-surface">
                                                                <input
                                                                    type="checkbox"
                                                                    className="w-3.5 h-3.5 rounded border-light-outline-variant text-light-primary"
                                                                    checked={(fields[c.id] || "").includes("Stories")}
                                                                    onChange={(e) => {
                                                                        let current = fields[c.id] ? fields[c.id].split(', ') : [];
                                                                        if (e.target.checked) { if (!current.includes("Stories")) current.push("Stories"); }
                                                                        else { current = current.filter(x => x !== "Stories"); }
                                                                        const newVal = current.join(', ');
                                                                        setCustomTextFields(prev => ({
                                                                            ...prev,
                                                                            [vKey]: { ...prev[vKey], [c.id]: newVal }
                                                                        }));
                                                                    }}
                                                                /> Stories
                                                            </label>
                                                            <label className="flex items-center gap-1.5 cursor-pointer text-xs text-light-on-surface">
                                                                <input
                                                                    type="checkbox"
                                                                    className="w-3.5 h-3.5 rounded border-light-outline-variant text-light-primary"
                                                                    checked={(fields[c.id] || "").includes("Feed")}
                                                                    onChange={(e) => {
                                                                        let current = fields[c.id] ? fields[c.id].split(', ') : [];
                                                                        if (e.target.checked) { if (!current.includes("Feed")) current.push("Feed"); }
                                                                        else { current = current.filter(x => x !== "Feed"); }
                                                                        const newVal = current.join(', ');
                                                                        setCustomTextFields(prev => ({
                                                                            ...prev,
                                                                            [vKey]: { ...prev[vKey], [c.id]: newVal }
                                                                        }));
                                                                    }}
                                                                /> Feed
                                                            </label>
                                                        </div>
                                                    ) : (
                                                        <Input
                                                            type="text"
                                                            className="h-9 bg-light-surface border-light-outline-variant text-xs text-light-on-surface"
                                                            value={fields[c.id] || ''}
                                                            onChange={(e) => {
                                                                const val = e.target.value;
                                                                setCustomTextFields(prev => ({
                                                                    ...prev,
                                                                    [vKey]: { ...prev[vKey], [c.id]: val }
                                                                }));
                                                            }}
                                                            placeholder={`${c.name}`}
                                                        />
                                                    )}
                                                </div>
                                            );
                                        })}

                                        {!currentCols.some((col: any) => col.name.toLowerCase().includes('valor') || col.name.toLowerCase().includes('preço') || col.name.toLowerCase().includes('preco')) && (
                                            <div className="w-32 shrink-0">
                                                <Input
                                                    className="h-9 bg-light-surface border-light-outline-variant text-xs text-light-on-surface"
                                                    value={fields["_extraValor"] || ''}
                                                    onChange={(e) => {
                                                        const val = e.target.value;
                                                        setCustomTextFields(prev => ({
                                                            ...prev,
                                                            [vKey]: { ...prev[vKey], _extraValor: val }
                                                        }));
                                                    }}
                                                    placeholder="R$ 0,00"
                                                />
                                            </div>
                                        )}

                                        <div className="w-56 shrink-0">
                                            <Input
                                                className="h-9 bg-light-surface border-light-outline-variant text-xs text-light-on-surface"
                                                value={importObservacoesMap[vKey] || ''}
                                                onChange={(e) => {
                                                    const val = e.target.value;
                                                    setImportObservacoesMap(prev => ({ ...prev, [vKey]: val }));
                                                }}
                                                placeholder="Observações GOS..."
                                            />
                                        </div>

                                        <div className="w-24 shrink-0 flex items-center justify-center h-9 bg-light-surface border border-light-outline-variant rounded">
                                            <label className="flex items-center gap-1.5 cursor-pointer text-xs text-light-on-surface w-full h-full justify-center select-none">
                                                <input
                                                    type="checkbox"
                                                    className="w-4 h-4 rounded border-light-outline-variant text-light-primary focus:ring-0 cursor-pointer"
                                                    checked={!!importContemVideoMap[vKey]}
                                                    onChange={(e) => {
                                                        const checked = e.target.checked;
                                                        setImportContemVideoMap(prev => ({ ...prev, [vKey]: checked }));
                                                    }}
                                                />
                                                Sim
                                            </label>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    <div className="flex justify-end gap-3 pt-3 border-t border-light-outline-variant">
                        <button
                            type="button"
                            onClick={() => setImportModalOpen(false)}
                            disabled={isImporting}
                            className="inline-flex items-center justify-center px-4 py-2 rounded-lg border border-light-outline-variant bg-light-surface text-light-on-surface hover:bg-light-surface-container font-label text-label-sm transition-colors disabled:opacity-50"
                        >
                            Cancelar
                        </button>
                        <button
                            type="button"
                            onClick={handleExecuteImport}
                            disabled={isImporting}
                            className="inline-flex items-center justify-center px-4 py-2 rounded-lg bg-[#0037B0] hover:bg-[#1D4ED8] text-white font-label text-label-sm font-semibold shadow-sm transition-colors disabled:opacity-50"
                        >
                            {isImporting ? (
                                <>
                                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                    Importando para o ClickUp...
                                </>
                            ) : (
                                <>
                                    <UploadCloud className="w-4 h-4 mr-2" />
                                    Confirmar Importação ({vehiclesToImport.length})
                                </>
                            )}
                        </button>
                    </div>
                </div>
            </Modal>

            {/* MODAL DE DETALHES DO VEÍCULO */}
            {selectedVehicle && (
                <Modal
                    theme="light"
                    isOpen={!!selectedVehicle}
                    onClose={() => setSelectedVehicle(null)}
                    title={`${selectedVehicle.markName} ${selectedVehicle.modelName}`}
                    className="max-w-4xl"
                >
                    <div className="flex flex-col space-y-6 pb-4">
                        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-light-surface-container-low p-4 rounded-lg border border-light-outline-variant">
                            <div>
                                <h2 className="font-display text-2xl font-bold text-on-success-container mb-1 tabular-nums">
                                    {selectedVehicle.saleValue ? new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(selectedVehicle.saleValue) : "Sob consulta"}
                                </h2>
                                <p className="text-light-on-surface font-medium text-sm mb-0.5">
                                    {selectedVehicle.versionName}
                                </p>
                                <p className="text-light-on-surface-variant text-xs font-mono">
                                    {selectedVehicle.year} • {selectedVehicle.km?.toLocaleString('pt-BR')} km • {selectedVehicle.color}
                                </p>
                            </div>

                            <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
                                {!importedTracking[String(selectedVehicle.vehicleExternalKey)] ? (
                                    <button
                                        type="button"
                                        onClick={() => openImportModal([selectedVehicle])}
                                        className="inline-flex items-center justify-center px-4 py-2 rounded-lg bg-[#0037B0] hover:bg-[#1D4ED8] text-white w-full md:w-auto font-label text-label-sm font-semibold shadow-sm transition-colors"
                                    >
                                        <UploadCloud className="w-4 h-4 mr-2" />
                                        Importar Veículo
                                    </button>
                                ) : (
                                    <div className="px-3 py-2 rounded-lg bg-success-container text-on-success-container text-xs font-label font-semibold flex items-center gap-2">
                                        <CheckCircle2 className="w-4 h-4" />
                                        <span>ClickUp: #{importedTracking[String(selectedVehicle.vehicleExternalKey)].taskId}</span>
                                    </div>
                                )}

                                <button
                                    type="button"
                                    onClick={() => handleDownloadImages(parsePictures(selectedVehicle.pictureJs))}
                                    disabled={isDownloading || parsePictures(selectedVehicle.pictureJs).length === 0}
                                    className="inline-flex items-center justify-center px-4 py-2 rounded-lg bg-[#0037B0] hover:bg-[#1D4ED8] text-white w-full md:w-auto font-label text-label-sm font-semibold shadow-sm transition-colors disabled:opacity-50"
                                >
                                    {isDownloading ? (
                                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                    ) : (
                                        <Download className="w-4 h-4 mr-2" />
                                    )}
                                    Baixar Fotos ({parsePictures(selectedVehicle.pictureJs).length})
                                </button>
                            </div>
                        </div>

                        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                            <div className="bg-light-surface-container-low p-3 rounded-lg border border-light-outline-variant">
                                <p className="font-label text-label-sm text-light-on-surface-variant mb-1">Câmbio</p>
                                <p className="text-sm font-semibold text-light-on-surface">{selectedVehicle.transmissionName || "N/A"}</p>
                            </div>
                            <div className="bg-light-surface-container-low p-3 rounded-lg border border-light-outline-variant">
                                <p className="font-label text-label-sm text-light-on-surface-variant mb-1">Combustível</p>
                                <p className="text-sm font-semibold text-light-on-surface">{selectedVehicle.fuelName || "N/A"}</p>
                            </div>
                            <div className="bg-light-surface-container-low p-3 rounded-lg border border-light-outline-variant">
                                <p className="font-label text-label-sm text-light-on-surface-variant mb-1">Placa / Final</p>
                                <p className="text-sm font-semibold text-light-on-surface font-mono">{selectedVehicle.plate || (selectedVehicle.finalPlate ? `Final ${selectedVehicle.finalPlate}` : "N/A")}</p>
                            </div>
                            <div className="bg-light-surface-container-low p-3 rounded-lg border border-light-outline-variant">
                                <p className="font-label text-label-sm text-light-on-surface-variant mb-1">Categoria</p>
                                <p className="text-sm font-semibold text-light-on-surface">{selectedVehicle.subCategoryName || "N/A"}</p>
                            </div>
                        </div>

                        {parseItems(selectedVehicle.itemJs).length > 0 && (
                            <div>
                                <h3 className="font-title text-sm font-bold text-light-on-surface mb-2">Opcionais do Veículo</h3>
                                <div className="flex flex-wrap gap-2">
                                    {parseItems(selectedVehicle.itemJs).map((item: any, idx: number) => (
                                        <span key={idx} className="bg-light-surface-container border border-light-outline-variant text-light-on-surface text-xs px-2.5 py-1 rounded-full">
                                            {typeof item === 'string' ? item : (item.value || item.Descricao || item.name || item.descricao || JSON.stringify(item))}
                                        </span>
                                    ))}
                                </div>
                            </div>
                        )}

                        {selectedVehicle.description && (
                            <div>
                                <h3 className="font-title text-sm font-bold text-light-on-surface mb-2">Descrição do Anúncio</h3>
                                <div className="bg-light-surface-container-low p-4 rounded-lg text-sm text-light-on-surface-variant whitespace-pre-wrap border border-light-outline-variant">
                                    {selectedVehicle.description}
                                </div>
                            </div>
                        )}

                        <div>
                            <h3 className="font-title text-sm font-bold text-light-on-surface mb-3 flex items-center">
                                <ImageIcon className="w-4 h-4 mr-2 text-light-primary" />
                                Galeria de Imagens
                            </h3>
                            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
                                {parsePictures(selectedVehicle.pictureJs).map((pic: any, i: number) => (
                                    <div key={i} className="aspect-[4/3] rounded-md overflow-hidden bg-light-surface-container border border-light-outline-variant relative group">
                                        <img
                                            src={pic.Link}
                                            alt={`Foto ${i + 1}`}
                                            referrerPolicy="no-referrer"
                                            className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                                        />
                                        <div className="absolute top-2 right-2 opacity-90 group-hover:opacity-100 transition-opacity">
                                            <button
                                                type="button"
                                                title="Baixar esta foto"
                                                className="inline-flex items-center justify-center h-8 w-8 rounded-lg bg-[#0037B0] hover:bg-[#1D4ED8] text-white shadow-md transition-colors disabled:opacity-50"
                                                onClick={() => downloadSingleImage(pic.Link, i)}
                                                disabled={downloadingSingle === i}
                                            >
                                                {downloadingSingle === i ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                                            </button>
                                        </div>
                                        <div className="absolute bottom-1 right-1 bg-navy-rail/90 px-1.5 py-0.5 rounded text-[10px] font-mono text-white">
                                            {i + 1}
                                        </div>
                                    </div>
                                ))}
                                {parsePictures(selectedVehicle.pictureJs).length === 0 && (
                                    <div className="col-span-full py-8 text-center text-light-on-surface-variant text-sm">
                                        Nenhuma imagem disponível para este veículo.
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                </Modal>
            )}

            {/* MODAL PARA VINCULAR TAREFA DO CLICKUP */}
            {linkModalVehicle && (
                <Modal
                    theme="light"
                    isOpen={!!linkModalVehicle}
                    onClose={() => !isLinking && setLinkModalVehicle(null)}
                    title="Vincular Tarefa do ClickUp"
                    className="max-w-md"
                >
                    <div className="space-y-4">
                        <div className="p-3 bg-light-surface-container-low rounded-lg border border-light-outline-variant text-xs space-y-1">
                            <p className="font-bold text-light-on-surface text-sm">
                                {linkModalVehicle.markName} {linkModalVehicle.modelName}
                            </p>
                            <p className="text-light-on-surface-variant font-mono">
                                {linkModalVehicle.year} • {linkModalVehicle.km ? `${linkModalVehicle.km.toLocaleString('pt-BR')} km` : '0 km'} • {linkModalVehicle.plate || 'Sem placa'}
                            </p>
                            <p className="text-on-success-container font-bold pt-1">
                                {linkModalVehicle.saleValue ? new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(linkModalVehicle.saleValue) : 'Sob consulta'}
                            </p>
                        </div>

                        <div>
                            <label className="block font-label text-label-sm text-light-on-surface mb-1.5">
                                ID da Tarefa do ClickUp ou Link da Tarefa
                            </label>
                            <Input
                                placeholder="Ex: 86akrwxt9 ou https://app.clickup.com/t/..."
                                value={manualTaskIdInput}
                                onChange={(e) => setManualTaskIdInput(e.target.value)}
                                className="bg-light-surface-container-low border-light-outline-variant text-light-on-surface text-sm h-10"
                                autoFocus
                            />
                            <p className="text-[11px] text-light-on-surface-variant mt-1">
                                Você pode colar apenas o ID da tarefa (ex: 86akrwxt9) ou o link completo do ClickUp.
                            </p>
                        </div>

                        {importedTracking[String(linkModalVehicle.vehicleExternalKey)] && (
                            <div className="p-2.5 bg-light-primary-soft border border-light-primary/30 rounded-lg text-xs text-light-on-primary-soft flex items-center justify-between">
                                <span>Atualmente vinculado a: <strong>#{importedTracking[String(linkModalVehicle.vehicleExternalKey)].taskId}</strong></span>
                                <button
                                    type="button"
                                    onClick={handleUnlink}
                                    disabled={isLinking}
                                    className="inline-flex items-center h-7 px-2.5 rounded-md text-xs font-semibold text-light-error hover:bg-light-error-container transition-colors disabled:opacity-50"
                                >
                                    <Unlink className="w-3.5 h-3.5 mr-1" />
                                    Desvincular
                                </button>
                            </div>
                        )}

                        <div className="flex justify-end gap-2.5 pt-3 border-t border-light-outline-variant">
                            <button
                                type="button"
                                onClick={() => setLinkModalVehicle(null)}
                                disabled={isLinking}
                                className="inline-flex items-center justify-center px-4 py-2 rounded-lg border border-light-outline-variant bg-light-surface text-light-on-surface hover:bg-light-surface-container font-label text-label-sm transition-colors disabled:opacity-50"
                            >
                                Cancelar
                            </button>
                            <button
                                type="button"
                                onClick={handleConfirmLink}
                                disabled={isLinking || !manualTaskIdInput.trim()}
                                className="inline-flex items-center justify-center px-4 py-2 rounded-lg bg-[#0037B0] hover:bg-[#1D4ED8] text-white font-label text-label-sm font-semibold shadow-sm transition-colors disabled:opacity-50"
                            >
                                {isLinking ? (
                                    <>
                                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                        Vinculando...
                                    </>
                                ) : (
                                    <>
                                        <LinkIcon className="w-4 h-4 mr-2" />
                                        Salvar Vínculo
                                    </>
                                )}
                            </button>
                        </div>
                    </div>
                </Modal>
            )}
        </div>
    );
}
