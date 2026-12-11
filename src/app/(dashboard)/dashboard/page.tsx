"use client";

import { useState, useEffect, useMemo } from "react";
import { useStore } from "@/lib/store-context";
import { ClientManager } from "@/components/features/ClientManager";
import { VehicleCard } from "@/components/features/VehicleCard";
import { VehicleHistoryModal } from "@/components/features/VehicleHistoryModal";
import { getVeiculoHistoryAction, registrarHistoricoVeiculoAction } from "@/app/actions/veiculo";
import { DynamicTable } from "@/components/features/DynamicTable";
import { ImageEditor } from "@/components/features/ImageEditor";
import { Button } from "@/components/ui/button";
import { Settings, Send, Loader2, Sparkles, CheckCircle, AlertCircle, BarChart3, Image as ImageIcon, Upload, Download } from "lucide-react";
import { Card } from "@/components/ui/card";
import { UserManager } from "@/components/features/UserManager";
import { PostScheduler } from "@/components/features/PostScheduler";
import AnalyticsView from "@/components/dashboard/AnalyticsView";
import { uploadImage } from "@/lib/supabase";
import { Modal } from "@/components/ui/modal";
import { ScheduledPanel } from "@/components/features/ScheduledPanel";
import GlobalScheduleWidget from '@/components/dashboard/GlobalScheduleWidget';
import { fetchImportacaoVeiculosAction } from "@/app/actions/importacao";
import { TaskQueueUI } from "@/components/features/TaskQueueUI";
import { resolveFieldTemplate } from "@/lib/templateResolver";
import { processCloudinaryMockupAction } from "@/app/actions/cloudinary";
import {
    extractDesignVersions,
    getTargetColumnsForDesignState,
    syncDadosIntoDesignRows,
    ensureRowsIntegrity,
    appendDesignVersion,
    normalizeColumnKey,
    isImageUrlString,
} from "@/lib/designState";

export default function DashboardPage() {
    const { user, clients } = useStore();
    const [viewMode, setViewMode] = useState<"analytics" | "generator" | "scheduler" | "admin" | "scheduled_panel" | "importacao">("analytics");
    const [previewImage, setPreviewImage] = useState<{ url: string, title: string } | null>(null);

    // Generator & Import State
    const [selectedClientId, setSelectedClientId] = useState<string>("");
    const [selectedLayoutId, setSelectedLayoutId] = useState<string>("");
    const [useTestWebhook, setUseTestWebhook] = useState<boolean>(true);
    const [customTestWebhook, setCustomTestWebhook] = useState<string>("https://criadordigital-n8n-webhook.5rqumh.easypanel.host/webhook/autodesign-geracao-imagens");
    const [tableData, setTableData] = useState<Record<string, any>[]>([]);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [submitStatus, setSubmitStatus] = useState<"idle" | "success" | "error">("idle");
    const [isImporting, setIsImporting] = useState(false);
    const [availableVehicles, setAvailableVehicles] = useState<any[]>([]);
    const [activeRefazerInfo, setActiveRefazerInfo] = useState<{
        versionNumber: number;
        titulo: string;
        rowCount: number;
        totalVersions: number;
        nextVersionNumber: number;
    } | null>(null);

    // History Modal State
    const [historyModalVehicle, setHistoryModalVehicle] = useState<any | null>(null);
    const [historyVeiculoData, setHistoryVeiculoData] = useState<any | null>(null);
    const [isLoadingHistory, setIsLoadingHistory] = useState(false);

    // Image Editor State
    const [editorState, setEditorState] = useState<{
        isOpen: boolean;
        imageUrl: string | null;
        Target: { row: number; col: string; index: number } | null;
    }>({ isOpen: false, imageUrl: null, Target: null });

    const handleOpenHistory = async (vehicle: any) => {
        setHistoryModalVehicle(vehicle);
        setIsLoadingHistory(true);
        setHistoryVeiculoData(null);

        try {
            // Se já tem historico dentro do vehicle, usar como base
            if (vehicle.historico && Array.isArray(vehicle.historico) && vehicle.historico.length > 0) {
                setHistoryVeiculoData(vehicle);
            }

            // Buscar histórico atualizado do banco
            const res = await getVeiculoHistoryAction(vehicle.id, vehicle.clickupTaskId);
            if (res.success && res.data) {
                setHistoryVeiculoData(res.data);
            } else if (!vehicle.historico) {
                setHistoryVeiculoData(vehicle);
            }
        } catch (e) {
            console.error("Erro ao carregar histórico do veículo:", e);
            setHistoryVeiculoData(vehicle);
        } finally {
            setIsLoadingHistory(false);
        }
    };

    if (!user) return null;

    const activeClient = clients.find((c) => c.id === selectedClientId);
    
    // Obter o layout padrão preferencial (não-vendido primeiro, ex: Modelo Padrão)
    const defaultLayout = useMemo(() => {
        if (!activeClient?.layouts || activeClient.layouts.length === 0) return undefined;
        return activeClient.layouts.find(l => 
            l.categoria !== 'vendido' && 
            !l.nome?.toLowerCase().includes('vendido') && 
            l.tipo !== 'vendido'
        ) || activeClient.layouts[0];
    }, [activeClient]);

    const activeLayout = activeClient?.layouts?.find(l => l.id === selectedLayoutId) || defaultLayout;
    const activeColumns = activeLayout ? activeLayout.columns : (activeClient?.columns || []);

    const handleImageUpload = async (row: number, col: string, files: File[]) => {
        if (files.length > 0) {
            const file = files[0];
            const reader = new FileReader();
            reader.onload = async (e) => {
                if (e.target?.result) {
                    const base64Str = e.target.result as string;
                    const publicUrl = await uploadImage(base64Str, 'temp-files');
                    if (publicUrl) {
                        setTableData(prev => {
                            const newData = [...prev];
                            const currentRow = { ...newData[row] };
                            currentRow[col] = publicUrl;
                            newData[row] = currentRow;
                            return newData;
                        });
                        setEditorState({
                            isOpen: true,
                            imageUrl: publicUrl,
                            Target: { row, col, index: 0 }
                        });
                    } else {
                        alert("Erro ao fazer upload da imagem via servidor.");
                    }
                }
            };
            reader.readAsDataURL(file);
        }
    };

    const handleEditImage = (row: number, col: string, url: string, index: number) => {
        setEditorState({
            isOpen: true,
            imageUrl: url,
            Target: { row, col, index },
        });
    };

    const handleRemoveImage = (row: number, col: string, index: number) => {
        setTableData(prev => {
            const newData = [...prev];
            const currentRow = { ...newData[row] };
            currentRow[col] = "";
            newData[row] = currentRow;
            return newData;
        });
    };

    const handleEditorSave = async (processedImage: string) => {
        if (editorState.Target) {
            const { row, col } = editorState.Target;
            const publicUrl = await uploadImage(processedImage, 'temp-files');
            if (publicUrl) {
                setTableData(prev => {
                    const newData = [...prev];
                    const currentRow = { ...newData[row] };
                    currentRow[col] = publicUrl;
                    newData[row] = currentRow;
                    return newData;
                });
                setEditorState({ isOpen: false, imageUrl: null, Target: null });
            } else {
                alert("Erro ao salvar imagem processada via servidor.");
            }
        }
    };

    const handleImport = async () => {
        if (!activeClient) return;
        setIsImporting(true);
        const { fetchImportacaoVeiculosAction } = await import("@/app/actions/importacao");
        const res = await fetchImportacaoVeiculosAction(activeClient.id);
        setIsImporting(false);
        
        if (res.success && res.vehicles) {
            setAvailableVehicles(res.vehicles);
        } else {
            alert("Erro ao buscar veículos: " + res.error);
        }
    };

    
    // Refazer Images Flow (suporta seleção exata de versão via ?refazerId=ID&versao=VER_ID)
    useEffect(() => {
        if (typeof window !== 'undefined') {
            const params = new URLSearchParams(window.location.search);
            const refazerId = params.get('refazerId');
            const versaoParam = params.get('versao');
            if (refazerId && clients.length > 0) {
                const loadDesignState = async () => {
                    const { supabase } = await import('@/lib/supabase');
                    const { data } = await supabase.from('VeiculoOperador').select('*').eq('id', refazerId).single();
                    if (data) {
                        const client = clients.find(c => c.id === data.clienteId);
                        const { versions, isVersioned } = extractDesignVersions(data.design_state, {
                            fallbackDados: data.dados,
                            fallbackCreatedAt: data.createdAt,
                        });

                        const chosenVersion =
                            versions.length > 0
                                ? (versaoParam
                                      ? versions.find(
                                            (v) =>
                                                v.id === versaoParam ||
                                                String(v.versionNumber) === versaoParam
                                        )
                                      : null) || versions[versions.length - 1]
                                : null;

                        const explicitLayoutId = chosenVersion?.layoutId || data.dados?._layoutId || null;
                        const { targetLayoutId, targetColumns, allColumns } = getTargetColumnsForDesignState(
                            client,
                            chosenVersion?.rows || [],
                            explicitLayoutId
                        );

                        let restoredRows: Record<string, any>[] = [];

                        if (chosenVersion && chosenVersion.rows.length > 0) {
                            if (isVersioned) {
                                // Versão explícita salva no histórico: restaura EXATAMENTE as linhas e valores daquela versão escolhida!
                                restoredRows = ensureRowsIntegrity(chosenVersion.rows, data.id);
                            } else {
                                // Registro legado sem versões: restaura e sincroniza eventuais edições salvas em data.dados
                                restoredRows = syncDadosIntoDesignRows(
                                    chosenVersion.rows,
                                    data.dados,
                                    targetColumns,
                                    allColumns,
                                    data.id
                                );
                            }
                        } else if (client && data.dados) {
                            // Se não tiver design_state salvo anteriormente, reconstrói a partir de 'dados' e 'fotos' usando as colunas do layout ativo
                            const fallbackRow: Record<string, any> = {
                                _id: crypto.randomUUID(),
                                _vehicleId: data.id,
                            };
                            targetColumns.forEach((col: any) => {
                                if (col.type === "image") {
                                    if (data.fotos && Array.isArray(data.fotos) && data.fotos.length > 0) {
                                        fallbackRow[col.id] = data.fotos;
                                    }
                                } else if (col.type === "checkbox") {
                                    fallbackRow[col.id] = (col.options || ["Stories", "Feed"]).join(", ");
                                }
                            });
                            restoredRows = syncDadosIntoDesignRows(
                                [fallbackRow],
                                data.dados,
                                targetColumns,
                                allColumns,
                                data.id
                            );
                        }

                        if (restoredRows.length > 0) {
                            setViewMode('generator');
                            setSelectedClientId(data.clienteId);
                            if (targetLayoutId) {
                                setSelectedLayoutId(targetLayoutId);
                            }
                            setTableData(restoredRows);

                            if (chosenVersion) {
                                const maxVersionNum = versions.reduce(
                                    (acc, v) => Math.max(acc, v.versionNumber || 0),
                                    0
                                );
                                setActiveRefazerInfo({
                                    versionNumber: chosenVersion.versionNumber,
                                    titulo: chosenVersion.titulo,
                                    rowCount: restoredRows.length,
                                    totalVersions: versions.length,
                                    nextVersionNumber: maxVersionNum + 1,
                                });
                            }

                            // Clean up URL
                            window.history.replaceState({}, document.title, window.location.pathname);
                        }
                    }
                };
                loadDesignState();
            }
        }
    }, [clients]);

    // Auto-import when entering importacao tab or changing client
    useEffect(() => {
        if (viewMode === "importacao" && selectedClientId) {
            handleImport();
        } else {
            setAvailableVehicles([]);
        }
    }, [viewMode, selectedClientId]);

    const addVehicleToTable = async (vehicle: any, customTargetLayout?: any) => {
        // vehicle tem: id, dados (jsonb), fotos (array)
        
        let rowData: any = { _id: crypto.randomUUID(), _vehicleId: vehicle.id };
        const layoutToUse = customTargetLayout || activeLayout;
        const targetCols = layoutToUse ? layoutToUse.columns : (activeClient?.columns || []);
        
        // Mapear os dados de texto para as colunas ativas (pelo name da coluna)
        if (vehicle.dados) {
            targetCols.forEach((col: any) => {
                // Se a key for encontrada no banco pelo nome
                if (vehicle.dados[col.name] !== undefined) {
                    rowData[col.id] = vehicle.dados[col.name];
                }
                // Fallback: se por acaso foi salvo com col.id antes
                else if (vehicle.dados[col.id] !== undefined) {
                    rowData[col.id] = vehicle.dados[col.id];
                }
            });
        }
        
        // Mapear as fotos para TODAS as colunas de imagem como um array (para o design escolher 1)
        if (vehicle.fotos && Array.isArray(vehicle.fotos) && vehicle.fotos.length > 0) {
            const imageCols = targetCols.filter((c: any) => c.type === "image");
            imageCols.forEach((c: any) => {
                rowData[c.id] = vehicle.fotos;
            });
        }
        
        setTableData(prev => [...prev, rowData]);

        // Detecta e registra no histórico que o veículo foi importado para a tabela de operação
        if (vehicle.id) {
            const userName = user?.name || user?.email || "Designer";
            const layoutName = layoutToUse?.nome || "Padrão";
            registrarHistoricoVeiculoAction({
                veiculoId: vehicle.id,
                usuario: userName,
                acao: "IMPORTADO_TABELA",
                titulo: `Importado para a Tabela (${layoutName})`,
                detalhes: `Veículo carregado na tabela de Operação para montagem das artes.`,
                metadata: {
                    modelo: layoutName,
                },
            }).catch((err) => console.error("Erro ao registrar importação:", err));
        }
        
        // O veículo não será mais removido da lista nem marcado como importado, 
        // permitindo que seja importado quantas vezes for preciso.
    };

    const handleGenerate = async () => {
        if (!activeClient) return;
        if (tableData.length === 0) return alert("A tabela está vazia.");

        // Validar opções de imagens não selecionadas
        for (let i = 0; i < tableData.length; i++) {
            const row = tableData[i];
            for (const col of activeColumns) {
                if (col.type === "image" && Array.isArray(row[col.id])) {
                    return alert(`Erro na linha ${i + 1}: Você precisa selecionar apenas uma imagem para o campo "${col.name}".`);
                }
            }
        }

        const checkboxCols = activeColumns.filter(col => col.type === "checkbox");
        for (let i = 0; i < tableData.length; i++) {
            const row = tableData[i];
            for (const col of checkboxCols) {
                const value = row[col.id];
                if (!value || String(value).trim() === "") {
                    return alert(`Erro na linha ${i + 1}: Você precisa selecionar pelo menos uma opção na coluna "${col.name}".`);
                }
            }
        }

        setIsSubmitting(true);
        setSubmitStatus("idle");

        try {
            const { supabase } = await import("@/lib/supabase");
            const userName = user?.name || user?.email || "Designer";
            const layoutNome = activeLayout?.nome || "Padrão";

            // Helper para extrair nome normalizado do veículo de uma linha (para associar linhas órfãs criadas com "+ Adicionar Linha")
            const getRowVehicleName = (r: Record<string, any>): string => {
                for (const c of activeColumns) {
                    if (c.type === "image" || c.type === "checkbox") continue;
                    const cn = normalizeColumnKey(c.name);
                    if (
                        cn.includes("veiculo") ||
                        cn.includes("modelo") ||
                        cn === "nome" ||
                        cn === "carro" ||
                        cn === "moto"
                    ) {
                        const val = r[c.id];
                        if (typeof val === "string" && val.trim()) {
                            return normalizeColumnKey(val);
                        }
                    }
                }
                return "";
            };

            // Agrupa TODAS as linhas da tabela por veículo antes de salvar no banco,
            // garantindo que carrosséis com múltiplas linhas (ex: 10 linhas) nunca sobrescrevam umas às outras no design_state.
            type GroupedVehicle = {
                type: "vehicleId" | "clickupTaskId";
                key: string;
                entries: { index: number; row: Record<string, any> }[];
                vehicleName: string;
            };

            const groupsMap = new Map<string, GroupedVehicle>();
            const orderedGroups: GroupedVehicle[] = [];
            const orphanRows: { row: Record<string, any>; index: number; prevGroupKey: string | null }[] = [];
            let lastGroupKey: string | null = null;

            tableData.forEach((row, index) => {
                if (row._vehicleId) {
                    const mapKey = `v:${row._vehicleId}`;
                    let group = groupsMap.get(mapKey);
                    if (!group) {
                        group = {
                            type: "vehicleId",
                            key: String(row._vehicleId),
                            entries: [],
                            vehicleName: getRowVehicleName(row),
                        };
                        groupsMap.set(mapKey, group);
                        orderedGroups.push(group);
                    }
                    if (!group.vehicleName) group.vehicleName = getRowVehicleName(row);
                    group.entries.push({ index, row: { ...row } });
                    lastGroupKey = mapKey;
                } else if (row._clickupTaskId) {
                    const mapKey = `c:${row._clickupTaskId}`;
                    let group = groupsMap.get(mapKey);
                    if (!group) {
                        group = {
                            type: "clickupTaskId",
                            key: String(row._clickupTaskId),
                            entries: [],
                            vehicleName: getRowVehicleName(row),
                        };
                        groupsMap.set(mapKey, group);
                        orderedGroups.push(group);
                    }
                    if (!group.vehicleName) group.vehicleName = getRowVehicleName(row);
                    group.entries.push({ index, row: { ...row } });
                    lastGroupKey = mapKey;
                } else {
                    orphanRows.push({ row, index, prevGroupKey: lastGroupKey });
                }
            });

            // Associa linhas adicionadas manualmente ("+ Adicionar Linha") que pertencem ao mesmo veículo, preservando a ordem exata na tabela
            if (orderedGroups.length > 0 && orphanRows.length > 0) {
                orphanRows.forEach(({ row, index, prevGroupKey }) => {
                    const orphanName = getRowVehicleName(row);
                    let targetGroup: GroupedVehicle | undefined;

                    if (orphanName) {
                        targetGroup = orderedGroups.find((g) => g.vehicleName && g.vehicleName === orphanName);
                    } else if (prevGroupKey && groupsMap.has(prevGroupKey)) {
                        targetGroup = groupsMap.get(prevGroupKey);
                    } else if (orderedGroups.length === 1) {
                        targetGroup = orderedGroups[0];
                    }

                    if (targetGroup) {
                        const attachedRow: Record<string, any> = { ...row };
                        if (targetGroup.type === "vehicleId") {
                            attachedRow._vehicleId = targetGroup.key;
                        } else {
                            attachedRow._clickupTaskId = targetGroup.key;
                        }
                        targetGroup.entries.push({ index, row: attachedRow });
                    }
                });
            }

            // Monta campos representativos do veículo (primeira linha com valor preenchido em cada coluna)
            const buildCamposResumo = (rowsGroup: Record<string, any>[]) => {
                const camposLinha: { campo: string; valor: string }[] = [];
                activeColumns.forEach((c: any) => {
                    const firstWithVal = rowsGroup.find(
                        (r) => r[c.id] !== undefined && r[c.id] !== null && String(r[c.id]).trim() !== ""
                    );
                    if (firstWithVal) {
                        if (c.type === "image") {
                            camposLinha.push({ campo: c.name, valor: "(Imagem enviada)" });
                        } else {
                            camposLinha.push({ campo: c.name, valor: String(firstWithVal[c.id]) });
                        }
                    }
                });
                return camposLinha;
            };

            // Atualiza apenas campos de texto em `dados` para refletir sempre a última versão gerada
            // (sem poluir com URLs de imagem ou Formato, mantendo o modal "Editar Veículo" no GOS limpo)
            const mergeGroupDados = (baseDados: Record<string, any>, rowsGroup: Record<string, any>[]) => {
                const merged: Record<string, any> = {};
                // Preserva chaves de texto anteriores limpas (ignorando URLs de imagem e Formato)
                Object.entries(baseDados || {}).forEach(([k, v]) => {
                    if (isImageUrlString(v)) return;
                    const kn = normalizeColumnKey(k);
                    if (kn === "formato" || kn.includes("imagem") || kn.includes("foto")) return;
                    merged[k] = v;
                });

                activeColumns.forEach((c: any) => {
                    if (c.type === "image" || c.type === "checkbox") return;
                    const firstNonEmpty = rowsGroup.find(
                        (r) => r[c.id] !== undefined && r[c.id] !== null && String(r[c.id]).trim() !== ""
                    );
                    if (firstNonEmpty) {
                        merged[c.name] = firstNonEmpty[c.id];
                    } else if (rowsGroup[0] && rowsGroup[0][c.id] !== undefined && merged[c.name] === undefined) {
                        merged[c.name] = rowsGroup[0][c.id];
                    }
                });
                if (activeLayout?.id) {
                    merged._layoutId = activeLayout.id;
                }
                return merged;
            };

            for (const group of orderedGroups) {
                const orderedRows = group.entries
                    .slice()
                    .sort((a, b) => a.index - b.index)
                    .map((e) => e.row);

                const camposLinha = buildCamposResumo(orderedRows);
                const resumoCampos = camposLinha.map((c) => `• ${c.campo}: ${c.valor}`).join("\n");
                const totalLinhasVeiculo = orderedRows.length;

                if (group.type === "vehicleId") {
                    const { data: existing } = await supabase
                        .from('VeiculoOperador')
                        .select('dados, historico, design_state')
                        .eq('id', group.key)
                        .single();

                    if (existing) {
                        const updatedDados = mergeGroupDados(existing.dados || {}, orderedRows);
                        const prevHist = Array.isArray(existing.historico) ? existing.historico : [];
                        const isRefazer = !!existing.design_state;

                        const { designState: nextDesignState, newVersion } = appendDesignVersion(
                            existing.design_state,
                            {
                                usuario: userName,
                                origem: isRefazer ? "REFEITO_IMAGEM" : "GERADO_IMAGEM",
                                titulo: isRefazer
                                    ? `Artes Refeitas (${layoutNome})`
                                    : `1ª Geração (${layoutNome})`,
                                layoutId: activeLayout?.id || null,
                                layoutNome,
                                rows: orderedRows,
                                columns: activeColumns,
                                fallbackDados: updatedDados,
                            }
                        );

                        const newEntry = {
                            data: new Date().toISOString(),
                            usuario: userName,
                            acao: isRefazer ? "REFEITO_IMAGEM" : "GERADO_IMAGEM",
                            titulo: isRefazer
                                ? `Artes Refeitas — Versão ${newVersion.versionNumber} (${layoutNome})`
                                : `Artes Geradas — Versão ${newVersion.versionNumber} (${layoutNome})`,
                            detalhes: `Versão ${newVersion.versionNumber} | Modelo: ${layoutNome} | Total Linhas na Tabela: ${totalLinhasVeiculo}\n\nCampos preenchidos:\n${resumoCampos}`,
                            metadata: {
                                versao: newVersion.versionNumber,
                                modelo: layoutNome,
                                totalLinhas: totalLinhasVeiculo,
                                campos: camposLinha,
                            },
                        };

                        await supabase
                            .from('VeiculoOperador')
                            .update({
                                dados: updatedDados,
                                design_state: nextDesignState,
                                historico: [...prevHist, newEntry],
                            })
                            .eq('id', group.key);
                    }
                } else {
                    const newDados = mergeGroupDados({}, orderedRows);
                    const { designState: nextDesignState, newVersion } = appendDesignVersion(
                        null,
                        {
                            usuario: userName,
                            origem: "GERADO_IMAGEM",
                            titulo: `1ª Geração (${layoutNome})`,
                            layoutId: activeLayout?.id || null,
                            layoutNome,
                            rows: orderedRows,
                            columns: activeColumns,
                            fallbackDados: newDados,
                        }
                    );

                    const historicoInicial = [
                        {
                            data: new Date().toISOString(),
                            usuario: userName,
                            acao: "GERADO_IMAGEM",
                            titulo: `Artes Geradas — Versão ${newVersion.versionNumber} (${layoutNome})`,
                            detalhes: `Importado diretamente do ClickUp (${group.key}) | Versão ${newVersion.versionNumber} | Modelo: ${layoutNome} | Total Linhas na Tabela: ${totalLinhasVeiculo}\n\nCampos preenchidos:\n${resumoCampos}`,
                            metadata: {
                                versao: newVersion.versionNumber,
                                modelo: layoutNome,
                                totalLinhas: totalLinhasVeiculo,
                                campos: camposLinha,
                            },
                        },
                    ];

                    await supabase.from('VeiculoOperador').insert({
                        clienteId: activeClient.id,
                        clickupTaskId: group.key,
                        dados: newDados,
                        design_state: nextDesignState,
                        importado: false,
                        historico: historicoInicial,
                    });
                }
            }

            // 1. Identificar se o layout atual é um tema agrupado ou se tem layouts irmãos correspondentes (ex: Feed Padrão e Stories Padrão)
            const allLayouts = activeClient.layouts || [];
            
            // Função auxiliar para achar o layout de feed ou stories correspondente
            const getMatchingLayout = (formatType: "feed" | "stories") => {
                if (!activeLayout) return null;
                if (activeLayout.tipo === formatType) return activeLayout;
                
                // Procura irmão com o mesmo sufixo (ex: se selecionou "Feed Padrão", procura "Stories Padrão")
                const baseName = activeLayout.nome.replace(/feed|stories/gi, "").trim().toLowerCase();
                const sibling = allLayouts.find(l => 
                    l.tipo === formatType && 
                    (l.nome.toLowerCase().includes(baseName) || baseName.includes(l.nome.replace(/feed|stories/gi, "").trim().toLowerCase()))
                );
                return sibling || activeLayout;
            };

            const processedRows: any[] = [];

            for (const row of tableData) {
                // Checa quais formatos foram marcados na coluna Formato (procura por nome "Formato" ou pelo id da coluna do tipo checkbox)
                const formatoCol = activeColumns.find(c => c.type === "checkbox" || c.name.toLowerCase().includes("formato"));
                const formatVal = (formatoCol && row[formatoCol.id] !== undefined)
                    ? row[formatoCol.id]
                    : (row["Formato"] || row["formato"] || "");

                let formatsToGenerate: ("feed" | "stories")[] = [];

                if (Array.isArray(formatVal)) {
                    if (formatVal.some(f => String(f).toLowerCase().includes("feed"))) formatsToGenerate.push("feed");
                    if (formatVal.some(f => String(f).toLowerCase().includes("storie"))) formatsToGenerate.push("stories");
                } else if (typeof formatVal === "string" && formatVal.trim()) {
                    if (formatVal.toLowerCase().includes("feed")) formatsToGenerate.push("feed");
                    if (formatVal.toLowerCase().includes("storie")) formatsToGenerate.push("stories");
                }

                // Se o usuário não marcou ou não tem coluna Formato, gera pelo tipo do layout ativo
                if (formatsToGenerate.length === 0) {
                    formatsToGenerate.push(activeLayout?.tipo === "stories" ? "stories" : "feed");
                }

                const hasFeedSelected = formatsToGenerate.includes("feed");
                const hasStoriesSelected = formatsToGenerate.includes("stories");

                // Função auxiliar para resolver o payload do RenderForm para um formato específico
                const buildRenderformPayloadForFormat = async (fmt: "feed" | "stories") => {
                    const isStories = fmt === "stories";
                    let rfTemplateId = isStories 
                        ? (activeLayout?.renderformTemplateIdStories || activeLayout?.renderformTemplateId)
                        : (activeLayout?.renderformTemplateId);
                        
                    let rfMapping = isStories
                        ? (activeLayout?.renderformMappingStories || activeLayout?.renderformMapping || {})
                        : (activeLayout?.renderformMapping || {});
                        
                    let cloudinaryTransforms = isStories
                        ? (activeLayout?.cloudinaryTransformationsStories || activeLayout?.cloudinaryTransformations || {})
                        : (activeLayout?.cloudinaryTransformations || {});

                    if (!rfTemplateId) {
                        const targetLayout = getMatchingLayout(fmt);
                        rfTemplateId = targetLayout?.renderformTemplateId;
                        rfMapping = targetLayout?.renderformMapping || {};
                        cloudinaryTransforms = targetLayout?.cloudinaryTransformations || {};
                    }

                    if (!rfTemplateId || Object.keys(rfMapping).length === 0) return null;

                    let rfData: Record<string, any> = {};
                    for (const [rfPropKey, mappingExpr] of Object.entries(rfMapping)) {
                        const resolved = resolveFieldTemplate(String(mappingExpr), row, activeColumns);
                        if (resolved !== undefined && resolved !== "") {
                            let finalVal = resolved;
                            const transformExpr = cloudinaryTransforms[rfPropKey];
                            if (transformExpr && typeof resolved === "string" && (resolved.startsWith("http://") || resolved.startsWith("https://"))) {
                                try {
                                    const mockRes = await processCloudinaryMockupAction(resolved, transformExpr);
                                    if (mockRes.success && mockRes.transformedUrl) {
                                        finalVal = mockRes.transformedUrl;
                                    }
                                } catch (cErr) {
                                    console.error("Erro no mockup cloudinary:", cErr);
                                }
                            }
                            rfData[rfPropKey] = finalVal;
                        }
                    }

                    return {
                        template: rfTemplateId,
                        data: rfData
                    };
                };

                // Gerar os payloads correspondentes
                const feedPayload = hasFeedSelected ? await buildRenderformPayloadForFormat("feed") : null;
                const storiesPayload = hasStoriesSelected ? await buildRenderformPayloadForFormat("stories") : null;

                // Resolver a legenda personalizada para esta linha
                // Usa ESTRITAMENTE a legenda configurada no modelo ativo (sem fallback para legenda antiga de outro modelo)
                const layoutCaptionTemplate = activeLayout?.captionTemplate?.trim() || "";
                let resolvedCaption = "";
                if (layoutCaptionTemplate) {
                    resolvedCaption = resolveFieldTemplate(layoutCaptionTemplate, row, activeColumns);
                }

                // Determinar a pasta de destino no Google Drive para o n8n
                const isVendidoModel = activeLayout?.tipo === "vendido" || 
                    activeLayout?.categoria === "vendido" || 
                    activeLayout?.nome?.toLowerCase().includes("vendido");
                const pastaDrive = isVendidoModel 
                    ? "🏆 Artes | Vendidos" 
                    : (activeClient.pasta_veiculos || "🚗 Artes | Veículos");

                // Extrair campos de Veículo, Ano e Cor para montar o nome completo em MAIÚSCULO
                let veiculoVal = "";
                let anoVal = "";
                let corVal = "";

                activeColumns.forEach(col => {
                    const val = row[col.id] !== undefined ? row[col.id] : row[col.name];
                    if (typeof val === "string" && val.trim().length > 0) {
                        const colNameNorm = col.name.toLowerCase().trim();
                        if (colNameNorm.includes("cor do veiculo") || colNameNorm.includes("cor do veículo") || colNameNorm === "cor") {
                            corVal = val.trim();
                        } else if (colNameNorm.includes("veiculo") || colNameNorm.includes("veículo") || colNameNorm.includes("modelo") || colNameNorm === "carro" || colNameNorm === "moto" || colNameNorm === "nome") {
                            veiculoVal = val.trim();
                        } else if (colNameNorm === "ano" || colNameNorm.includes("ano_modelo") || colNameNorm.includes("ano fabricação") || colNameNorm.includes("ano fab")) {
                            anoVal = val.trim();
                        }
                    }
                });

                // Montar "PALIO TURBO 2020 CINZA" (com espaços simples e tudo em maiúsculo)
                const nomeCompletoParts = [veiculoVal, anoVal, corVal].filter(Boolean);
                const nomeCompletoMaiusculo = nomeCompletoParts.join(" ").toUpperCase();

                // Montar texto amigável do formato
                const formatoString = Array.isArray(formatVal) 
                    ? formatVal.join(", ") 
                    : (typeof formatVal === "string" ? formatVal : formatsToGenerate.join(", "));

                // Montar formato específico para Feed e Stories conforme o modelo
                const formatoFeedStr = isVendidoModel ? "VENDIDO FEED" : "FEED";
                const formatoStoriesStr = isVendidoModel ? "VENDIDO STORIES" : "STORIES";

                // 1 item por linha preenchida na tabela
                processedRows.push({
                    ...row,
                    client: activeClient.name,
                    nome_empresa: activeClient.name,
                    nome_completo_maiusculo: nomeCompletoMaiusculo,
                    nome_veiculo_maiusculo: veiculoVal ? veiculoVal.toUpperCase() : undefined,
                    ano_maiusculo: anoVal ? anoVal.toUpperCase() : undefined,
                    cor_maiusculo: corVal ? corVal.toUpperCase() : undefined,
                    formato: formatoString,
                    formato_feed: hasFeedSelected ? formatoFeedStr : undefined,
                    formato_stories: hasStoriesSelected ? formatoStoriesStr : undefined,
                    formatos_selecionados: formatsToGenerate,
                    tem_feed: hasFeedSelected,
                    tem_stories: hasStoriesSelected,
                    pasta_drive: pastaDrive,
                    _layout: activeLayout ? {
                        id: activeLayout.id,
                        nome: activeLayout.nome,
                        tipo: activeLayout.tipo
                    } : null,
                    legenda: resolvedCaption || undefined,
                    caption: resolvedCaption || undefined,
                    renderform_feed: feedPayload,
                    renderform_stories: storiesPayload,
                    // Retrocompatibilidade se algum nó do n8n espera renderform_payload direto:
                    renderform_payload: feedPayload || storiesPayload
                });
            }

            const payload = {
                client: activeClient.name,
                pasta_drive: activeLayout?.tipo === "vendido" || activeLayout?.categoria === "vendido" || activeLayout?.nome?.toLowerCase().includes("vendido")
                    ? "🏆 Artes | Vendidos"
                    : (activeClient.pasta_veiculos || "🚗 Artes | Veículos"),
                layout: activeLayout ? {
                    id: activeLayout.id,
                    nome: activeLayout.nome,
                    tipo: activeLayout.tipo
                } : null,
                data: processedRows,
                timestamp: new Date().toISOString()
            };

            const FIXED_WEBHOOK_URL = "https://criadordigital-n8n-webhook.5rqumh.easypanel.host/webhook/autodesign-geracao-imagens";
            const targetWebhookUrl = (useTestWebhook && customTestWebhook.trim())
                ? customTestWebhook.trim()
                : FIXED_WEBHOOK_URL;

            const res = await fetch("/api/proxy-webhook", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    url: targetWebhookUrl,
                    payload: payload
                })
            });

            if (res.ok) {
                setSubmitStatus("success");
                setTableData([]);
                setActiveRefazerInfo(null);
                setTimeout(() => setSubmitStatus("idle"), 3000);
            } else {
                setSubmitStatus("error");
            }
        } catch (e) {
            console.error(e);
            setSubmitStatus("error");
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="space-y-6 pb-20">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                    <h1 className="text-3xl font-bold tracking-tight text-white mb-1 flex items-center">
                        {viewMode === "analytics" ? "Dashboard" :
                            viewMode === "admin" ? "Adminstração" :
                                viewMode === "scheduler" ? "Agendar Postagens" :
                                    viewMode === "scheduled_panel" ? "Painel de Postagens" :
                                        viewMode === "importacao" ? "Importar do Estoque" :
                                            "Gerenciamento de Imagens"}
                        {viewMode === "generator" && <Sparkles className="ml-2 text-yellow-400 w-6 h-6 animate-pulse" />}
                        {viewMode === "importacao" && <Upload className="ml-2 text-indigo-400 w-6 h-6" />}
                    </h1>
                    <p className="text-muted-foreground">
                        {viewMode === "analytics" ? "Métricas e performance." : viewMode === "admin" ? "Gerencie seus clientes e a estrutura de dados." : viewMode === "scheduler" ? "Agendar e organizar postagens." : viewMode === "scheduled_panel" ? "Acompanhe e gerencie as postagens agendadas." : viewMode === "importacao" ? "Importe veículos pré-montados do seu estoque externo." : "Automação e gestão de imagens."}
                    </p>
                </div>

                <div className="bg-white/5 p-1 rounded-lg border border-white/10 flex self-start md:self-auto space-x-1 overflow-x-auto max-w-full">
                    <button
                        onClick={() => setViewMode("analytics")}
                        className={`px-4 py-2 text-sm font-medium rounded-md transition-all flex items-center gap-2 ${viewMode === "analytics" ? "bg-indigo-600 text-white shadow-lg" : "text-gray-400 hover:text-white"}`}
                    >
                        <BarChart3 className="w-4 h-4" />
                        Dashboard
                    </button>
                    <button
                        onClick={() => setViewMode("generator")}
                        className={`px-4 py-2 text-sm font-medium rounded-md transition-all flex items-center gap-2 ${viewMode === "generator" ? "bg-indigo-600 text-white shadow-lg" : "text-gray-400 hover:text-white"}`}
                    >
                        <Sparkles className="w-4 h-4" />
                        Operação
                    </button>
                    <button
                        onClick={() => setViewMode("importacao")}
                        className={`px-4 py-2 text-sm font-medium rounded-md transition-all flex items-center gap-2 ${viewMode === "importacao" ? "bg-indigo-600 text-white shadow-lg" : "text-gray-400 hover:text-white"}`}
                    >
                        <Upload className="w-4 h-4" />
                        Importação
                    </button>
                    <button
                        onClick={() => setViewMode("scheduler")}
                        className={`px-4 py-2 text-sm font-medium rounded-md transition-all ${viewMode === "scheduler" ? "bg-indigo-600 text-white shadow-lg" : "text-gray-400 hover:text-white"}`}
                    >
                        Agendar
                    </button>
                    <button
                        onClick={() => setViewMode("scheduled_panel")}
                        className={`px-4 py-2 text-sm font-medium rounded-md transition-all ${viewMode === "scheduled_panel" ? "bg-indigo-600 text-white shadow-lg" : "text-gray-400 hover:text-white"}`}
                    >
                        Estatísticas
                    </button>
                    {user.role === "master" && (
                        <button
                            onClick={() => setViewMode("admin")}
                            className={`px-4 py-2 text-sm font-medium rounded-md transition-all ${viewMode === "admin" ? "bg-indigo-600 text-white shadow-lg" : "text-gray-400 hover:text-white"}`}
                        >
                            Configuração
                        </button>
                    )}
                </div>
            </div>

            <div className="mt-8">
                {viewMode === "analytics" ? (
                    <AnalyticsView />
                ) : viewMode === "admin" ? (
                    <div className="space-y-12 animate-in fade-in duration-500">
                        <ClientManager />
                        <div className="border-t border-white/10" />
                        <UserManager />
                    </div>
                ) : viewMode === "scheduler" ? (
                    <div className="space-y-6 animate-in fade-in duration-500">
                        <Card className="p-6 bg-gradient-to-r from-purple-900/20 to-pink-900/20 border-purple-500/20">
                            <div className="flex flex-col md:flex-row gap-4 items-end">
                                <div className="w-full md:w-1/3">
                                    <label className="text-sm font-medium text-gray-300 mb-2 block">Selecione o Cliente para Agendar</label>
                                    <div className="relative">
                                        <select
                                            className="w-full bg-black/40 border border-white/10 rounded-md h-10 px-3 text-sm text-white focus:ring-2 focus:ring-purple-500 outline-none appearance-none"
                                            value={selectedClientId}
                                            onChange={(e) => setSelectedClientId(e.target.value)}
                                        >
                                            <option value="" disabled>-- Escolha uma empresa --</option>
                                            {[...clients]
                                                .filter(c => c.clienteAtivo !== false)
                                                .sort((a, b) => a.name.localeCompare(b.name))
                                                .map(c => (
                                                    <option key={c.id} value={c.id}>{c.name}</option>
                                                ))}
                                        </select>
                                        <div className="absolute right-3 top-3 pointer-events-none text-gray-400">
                                            <Settings size={14} />
                                        </div>
                                    </div>
                                </div>

                                {/* Tabela/Resumo de Grupos do Cliente */}
                                <div className="flex-1 min-w-[280px]">
                                    <details className="group bg-black/30 border border-white/10 rounded-lg p-2 overflow-hidden transition-all duration-300">
                                        <summary className="text-xs font-bold text-indigo-400 cursor-pointer select-none flex items-center justify-between">
                                            <span>📋 VER GRUPOS DE POSTAGEM (Fila de Foco)</span>
                                            <span className="text-[10px] text-gray-500 font-normal group-open:rotate-180 transition-transform">▼</span>
                                        </summary>
                                        <div className="mt-2 pt-2 border-t border-white/5 max-h-48 overflow-y-auto space-y-3 text-[11px] custom-scrollbar">
                                            <p className="text-[10px] text-red-400 font-bold mb-2 leading-snug">
                                                ⚠️ ATENÇÃO: Clientes do mesmo grupo NÃO podem postar no mesmo horário.
                                            </p>
                                            {Object.entries(
                                                clients.reduce((acc, c) => {
                                                    if (c.clienteAtivo !== false) {
                                                        const gp = c.divisao_developrs || "Sem Grupo";
                                                        if (!acc[gp]) acc[gp] = [];
                                                        acc[gp].push(c.name);
                                                    }
                                                    return acc;
                                                }, {} as Record<string, string[]>)
                                            )
                                            .sort((a, b) => {
                                                const numA = parseInt(a[0]);
                                                const numB = parseInt(b[0]);
                                                if (isNaN(numA) && isNaN(numB)) return a[0].localeCompare(b[0]);
                                                if (isNaN(numA)) return 1;
                                                if (isNaN(numB)) return -1;
                                                return numA - numB;
                                            })
                                            .map(([groupNum, names]) => (
                                                <div key={groupNum} className="flex flex-col gap-0.5 pb-1 border-b border-white/5 last:border-0">
                                                    <span className="font-bold text-indigo-300">Grupo {groupNum}</span>
                                                    <span className="text-gray-400">{names.join(", ")}</span>
                                                </div>
                                            ))}
                                        </div>
                                    </details>
                                </div>
                            </div>
                        </Card>

                        {selectedClientId && activeClient ? (
                            <PostScheduler client={activeClient} />
                        ) : (
                            <div className="text-center py-20 text-muted-foreground bg-white/5 rounded-xl border border-dashed border-white/10">
                                <p>Selecione um cliente para visualizar as imagens.</p>
                            </div>
                        )}
                    </div>
                ) : viewMode === "scheduled_panel" ? (
                    <div className="space-y-6 animate-in fade-in duration-500">
                        <Card className="p-6 bg-gradient-to-r from-blue-900/20 to-indigo-900/20 border-blue-500/20">
                            <div className="flex flex-col md:flex-row gap-4 items-end">
                                <div className="w-full md:w-1/3">
                                    <label className="text-sm font-medium text-gray-300 mb-2 block">Selecione o Cliente</label>
                                    <div className="relative">
                                        <select
                                            className="w-full bg-black/40 border border-white/10 rounded-md h-10 px-3 text-sm text-white focus:ring-2 focus:ring-blue-500 outline-none appearance-none"
                                            value={selectedClientId}
                                            onChange={(e) => setSelectedClientId(e.target.value)}
                                        >
                                            <option value="" disabled>-- Escolha uma empresa --</option>
                                            {[...clients]
                                                .filter(c => c.clienteAtivo !== false)
                                                .sort((a, b) => a.name.localeCompare(b.name))
                                                .map(c => (
                                                    <option key={c.id} value={c.id}>{c.name}</option>
                                                ))}
                                        </select>
                                        <div className="absolute right-3 top-3 pointer-events-none text-gray-400">
                                            <Settings size={14} />
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </Card>

                        {selectedClientId && activeClient ? (
                            <ScheduledPanel client={activeClient} isSold={false} />
                        ) : (
                            <GlobalScheduleWidget isSold={false} />
                        )}
                    </div>
                ) : (
                    <div className="space-y-6 animate-in fade-in duration-500">
                        <Card className="p-6 bg-gradient-to-r from-indigo-900/20 to-blue-900/20 border-indigo-500/20">
                            
                            {/* IMPORT TASK QUEUE */}
                            {viewMode === "importacao" && (
                                <div className="w-full mb-6">
                                    <TaskQueueUI 
                                        onImportTask={(task, clientId) => {
                                            const targetClient = clients.find(c => c.id === clientId);
                                            const targetLayout = targetClient?.layouts?.find(l => 
                                                l.categoria !== 'vendido' && 
                                                !l.nome?.toLowerCase().includes('vendido') && 
                                                l.tipo !== 'vendido'
                                            ) || targetClient?.layouts?.[0];

                                            setSelectedClientId(clientId);
                                            if (targetLayout) {
                                                setSelectedLayoutId(targetLayout.id);
                                            }

                                            if (task.veiculoDb) {
                                                addVehicleToTable(task.veiculoDb, targetLayout);
                                            } else {
                                                // Adiciona linha preenchida com dados basicos usando as colunas do layout
                                                const targetCols = targetLayout?.columns || targetClient?.columns || [];
                                                const row: Record<string, any> = {
                                                    _id: crypto.randomUUID(),
                                                    _clickupTaskId: task.clickupTaskId
                                                };

                                                targetCols.forEach((col: any) => {
                                                    const colNameLower = col.name.toLowerCase();
                                                    if (colNameLower.includes("nome") || colNameLower.includes("veiculo") || colNameLower.includes("título") || colNameLower.includes("titulo")) {
                                                        row[col.id] = task.taskName;
                                                    } else if (colNameLower.includes("valor") || colNameLower.includes("preco") || colNameLower.includes("preço")) {
                                                        row[col.id] = task.preco || "";
                                                    }
                                                });

                                                setTableData(prev => [...prev, row]);
                                            }
                                        }} 
                                        lockedClientId={tableData.length > 0 ? selectedClientId : null} 
                                    />
                                </div>
                            )}

                            <div className="flex flex-col md:flex-row gap-4 items-end">
                                <div className="w-full md:w-1/3">
                                    <label className="text-sm font-medium text-gray-300 mb-2 block">Selecione o Cliente</label>
                                    <div className="relative">
                                        <select
                                            className="w-full bg-black/40 border border-white/10 rounded-md h-10 px-3 text-sm text-white focus:ring-2 focus:ring-indigo-500 outline-none appearance-none"
                                            value={selectedClientId}
                                            onChange={(e) => {
                                                setSelectedClientId(e.target.value);
                                                setTableData([]);
                                                setActiveRefazerInfo(null);
                                            }}
                                        >
                                            <option value="" disabled>-- Escolha uma empresa --</option>
                                            {[...clients]
                                                .filter(c => c.clienteAtivo !== false && (viewMode === 'importacao' ? !!c.clickupTarefaId : true))
                                                .sort((a, b) => a.name.localeCompare(b.name))
                                                .map(c => (
                                                    <option key={c.id} value={c.id}>{c.name}</option>
                                                ))}
                                        </select>
                                        <div className="absolute right-3 top-3 pointer-events-none text-gray-400">
                                            <Settings size={14} />
                                        </div>
                                    </div>
                                </div>
                                {/* SELETOR DE LAYOUT DO CLIENTE */}
                                {activeClient && (
                                    <div className="w-full md:w-1/3">
                                        <label className="text-sm font-medium text-indigo-300 mb-2 block flex items-center justify-between">
                                            <span>Modelo de Imagem / Layout</span>
                                            <span className="text-[10px] text-indigo-400 font-normal">
                                                ({(activeClient.layouts && activeClient.layouts.length > 0) ? activeClient.layouts.length : 1} disp.)
                                            </span>
                                        </label>
                                        <select
                                            className="w-full bg-slate-900 border border-indigo-500/40 rounded-md h-10 px-3 text-sm text-indigo-100 focus:ring-2 focus:ring-indigo-500 outline-none"
                                            value={selectedLayoutId || defaultLayout?.id || ""}
                                            onChange={(e) => {
                                                setSelectedLayoutId(e.target.value);
                                                setTableData([]);
                                                setActiveRefazerInfo(null);
                                            }}
                                        >
                                            {activeClient.layouts && activeClient.layouts.length > 0 ? (
                                                activeClient.layouts.map(lay => (
                                                    <option key={lay.id} value={lay.id}>
                                                        {lay.tipo === 'feed' ? '🖼️ Feed' : lay.tipo === 'stories' ? '📱 Stories' : lay.tipo === 'vendido' ? '🏷️ Vendido' : '✨'} - {lay.nome}
                                                    </option>
                                                ))
                                            ) : (
                                                <option value="">Padrão (Colunas do Cliente)</option>
                                            )}
                                        </select>
                                    </div>
                                )}

                                {activeClient && (activeClient.guideStories || activeClient.guideStoriesSegSab || activeClient.guideStoriesSegunda || activeClient.guideStoriesSabado || activeClient.guideFeed) && (
                                    <div className="flex-1 pb-1 flex flex-col gap-1">
                                        <div className="flex flex-wrap gap-2 mt-1">
                                            {activeClient.guideStories && (
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    className="h-7 text-[10px] bg-indigo-500/10 border-indigo-500/20 text-indigo-300 hover:bg-indigo-500/20"
                                                    onClick={() => setPreviewImage({ url: activeClient.guideStories!, title: `Guia Stories - ${activeClient.name}` })}
                                                >
                                                    <ImageIcon className="w-3 h-3 mr-1" /> Guia Stories
                                                </Button>
                                            )}
                                            {activeClient.guideStoriesSegunda && (
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    className="h-7 text-[10px] bg-sky-500/10 border-sky-500/20 text-sky-300 hover:bg-sky-500/20"
                                                    onClick={() => setPreviewImage({ url: activeClient.guideStoriesSegunda!, title: `Stories Segunda - ${activeClient.name}` })}
                                                >
                                                    <ImageIcon className="w-3 h-3 mr-1" /> Stories Segunda
                                                </Button>
                                            )}
                                            {activeClient.guideStoriesSabado && (
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    className="h-7 text-[10px] bg-amber-500/10 border-amber-500/20 text-amber-300 hover:bg-amber-500/20"
                                                    onClick={() => setPreviewImage({ url: activeClient.guideStoriesSabado!, title: `Stories Sábado - ${activeClient.name}` })}
                                                >
                                                    <ImageIcon className="w-3 h-3 mr-1" /> Stories Sábado
                                                </Button>
                                            )}
                                            {activeClient.guideStoriesSegSab && !activeClient.guideStoriesSegunda && !activeClient.guideStoriesSabado && (
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    className="h-7 text-[10px] bg-purple-500/10 border-purple-500/20 text-purple-300 hover:bg-purple-500/20"
                                                    onClick={() => setPreviewImage({ url: activeClient.guideStoriesSegSab!, title: `Guia Stories (Seg e Sáb) - ${activeClient.name}` })}
                                                >
                                                    <ImageIcon className="w-3 h-3 mr-1" /> Guia Seg/Sáb
                                                </Button>
                                            )}
                                            {activeClient.guideFeed && (
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    className="h-7 text-[10px] bg-indigo-500/10 border-indigo-500/20 text-indigo-300 hover:bg-indigo-500/20"
                                                    onClick={() => setPreviewImage({ url: activeClient.guideFeed!, title: `Guia Feed - ${activeClient.name}` })}
                                                >
                                                    <ImageIcon className="w-3 h-3 mr-1" /> Guia Feed
                                                </Button>
                                            )}
                                        </div>
                                    </div>
                                )}

                                <div className="w-full md:w-auto flex flex-col md:flex-row gap-2">
                                    {viewMode === "importacao" && (
                                        <Button
                                            onClick={handleImport}
                                            disabled={!activeClient || isImporting}
                                            variant="secondary"
                                            className="w-full md:w-auto shadow-lg bg-indigo-500/20 text-indigo-200 hover:bg-indigo-500/30 border border-indigo-500/30"
                                        >
                                            {isImporting ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Download className="w-4 h-4 mr-2" />}
                                            {isImporting ? "Atualizando..." : "Atualizar Estoque"}
                                        </Button>
                                    )}
                                    <Button
                                        onClick={handleGenerate}
                                        disabled={!activeClient || isSubmitting || tableData.length === 0}
                                        className={`w-full md:w-auto shadow-lg transition-all !text-slate-950 font-bold ${submitStatus === 'success' ? '!bg-green-400 hover:!bg-green-500' : '!bg-indigo-400 hover:!bg-indigo-500'}`}
                                    >
                                        {isSubmitting ? (
                                            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                        ) : submitStatus === 'success' ? (
                                            <CheckCircle className="w-4 h-4 mr-2" />
                                        ) : submitStatus === 'error' ? (
                                            <AlertCircle className="w-4 h-4 mr-2" />
                                        ) : (
                                            <Send className="w-4 h-4 mr-2" />
                                        )}
                                        {isSubmitting ? "Enviando..." : submitStatus === 'success' ? "Enviado!" : submitStatus === 'error' ? "Erro (Tentar Novamente)" : "Gerar Imagens"}
                                    </Button>
                                </div>
                            </div>
                        </Card>

                        {selectedClientId && activeClient ? (
                            <div className="space-y-6">
                                {viewMode === "importacao" && availableVehicles.length > 0 && (
                                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 animate-in fade-in slide-in-from-bottom-4 duration-500">
                                        {availableVehicles.map(v => {
                                            const numLines = 1;
                                            
                                            // Find the first image array in the payload
                                            let thumbnail = null;
                                            if (v.fotos && Array.isArray(v.fotos) && v.fotos.length > 0) {
                                                thumbnail = v.fotos[0];
                                            }

                                            return (
                                                <VehicleCard 
                                                    key={v.id} 
                                                    vehicle={v} 
                                                    onAdd={addVehicleToTable} 
                                                    onViewHistory={handleOpenHistory}
                                                />
                                            );
                                        })}
                                    </div>
                                )}
                                
                                {viewMode !== "importacao" || tableData.length > 0 ? (
                                    <div className="space-y-3 pt-2">
                                        {activeRefazerInfo && tableData.length > 0 && (
                                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-amber-500/10 border border-amber-500/30 text-amber-200 px-4 py-2.5 rounded-xl text-xs">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-500/40 font-bold text-amber-300">
                                                        Refazendo Versão {activeRefazerInfo.versionNumber}
                                                    </span>
                                                    <span className="text-amber-100 font-medium">{activeRefazerInfo.titulo}</span>
                                                    <span className="text-amber-300/80">
                                                        • Carregada com {activeRefazerInfo.rowCount} linha{activeRefazerInfo.rowCount !== 1 ? "s" : ""} (agora: {tableData.length})
                                                    </span>
                                                </div>
                                                <span className="text-[11px] text-amber-300/90 font-medium">
                                                    Ao gerar, será salva a Versão {activeRefazerInfo.nextVersionNumber}
                                                </span>
                                            </div>
                                        )}
                                        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 bg-slate-900/90 backdrop-blur-md p-3.5 rounded-xl border border-white/10 shadow-lg sticky top-4 z-20">
                                            <div className="flex items-center gap-2 text-sm text-slate-300 font-medium">
                                                <span className="w-2 h-2 rounded-full bg-indigo-500 animate-pulse"></span>
                                                <span>Dados preenchidos na tabela ({tableData.length} linha{tableData.length !== 1 ? 's' : ''})</span>
                                            </div>
                                            <Button
                                                onClick={handleGenerate}
                                                disabled={!activeClient || isSubmitting || tableData.length === 0}
                                                className={`w-full sm:w-auto shadow-xl transition-all !text-slate-950 font-bold px-6 h-10 ${submitStatus === 'success' ? '!bg-green-400 hover:!bg-green-500' : '!bg-indigo-400 hover:!bg-indigo-500'}`}
                                            >
                                                {isSubmitting ? (
                                                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                                                ) : submitStatus === 'success' ? (
                                                    <CheckCircle className="w-4 h-4 mr-2" />
                                                ) : submitStatus === 'error' ? (
                                                    <AlertCircle className="w-4 h-4 mr-2" />
                                                ) : (
                                                    <Send className="w-4 h-4 mr-2" />
                                                )}
                                                {isSubmitting ? "Enviando..." : submitStatus === 'success' ? "Enviado!" : submitStatus === 'error' ? "Erro (Tentar Novamente)" : "Gerar Imagens"}
                                            </Button>
                                        </div>

                                        <DynamicTable
                                            client={activeClient}
                                            columnsOverride={activeColumns}
                                            data={tableData}
                                            onChange={setTableData}
                                            onImageUpload={handleImageUpload}
                                            onEditImage={handleEditImage}
                                            onRemoveImage={handleRemoveImage}
                                        />
                                    </div>
                                ) : (
                                    <div className="text-center py-20 text-muted-foreground bg-white/5 rounded-xl border border-dashed border-white/10">
                                        <p>Busque os veículos no estoque para começar.</p>
                                    </div>
                                )}
                            </div>
                        ) : (
                            <div className="text-center py-20 text-muted-foreground bg-white/5 rounded-xl border border-dashed border-white/10">
                                <p>Selecione um cliente para começar.</p>
                            </div>
                        )}
                    </div>
                )}
            </div>

            <VehicleHistoryModal
                isOpen={!!historyModalVehicle}
                onClose={() => {
                    setHistoryModalVehicle(null);
                    setHistoryVeiculoData(null);
                }}
                title={(() => {
                    if (!historyModalVehicle) return "Veículo";
                    const dados = historyModalVehicle.dados || {};
                    let key = Object.keys(dados).find(k => ['nome', 'carro', 'titulo', 'modelo'].some(kw => k.toLowerCase().includes(kw)));
                    return (key ? dados[key] : (historyModalVehicle.name || Object.values(dados)[0])) || "Veículo";
                })()}
                isLoading={isLoadingHistory}
                veiculo={historyVeiculoData || historyModalVehicle}
            />

            <ImageEditor
                isOpen={editorState.isOpen}
                onClose={() => setEditorState(prev => ({ ...prev, isOpen: false }))}
                imageUrl={editorState.imageUrl}
                onSave={handleEditorSave}
            />

            <Modal
                isOpen={!!previewImage}
                onClose={() => setPreviewImage(null)}
                title={previewImage?.title || "Visualizar Guia"}
                className="max-w-4xl"
            >
                <div className="flex flex-col items-center gap-4">
                    <div className="w-full relative overflow-hidden rounded-lg border border-border bg-black/40">
                        {previewImage && (
                            <img
                                src={previewImage.url}
                                alt={previewImage.title}
                                className="max-h-[70vh] w-auto mx-auto object-contain"
                            />
                        )}
                    </div>
                    <Button onClick={() => setPreviewImage(null)}>Fechar</Button>
                </div>
            </Modal>
        </div>
    );
}
