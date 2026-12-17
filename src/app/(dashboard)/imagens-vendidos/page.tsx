"use client";

import { useState } from "react";
import { useStore } from "@/lib/store-context";
import { SoldClientManager } from "@/components/features/SoldClientManager";
import { DynamicTable } from "@/components/features/DynamicTable";
import { ImageEditor } from "@/components/features/ImageEditor";
import { Button } from "@/components/ui/button";
import { Settings, Send, Loader2, Sparkles, CheckCircle, AlertCircle, BarChart3, Image as ImageIcon, ArrowLeft } from "lucide-react";
import { Card } from "@/components/ui/card";
import { UserManager } from "@/components/features/UserManager";
import { SoldPostScheduler } from "@/components/features/SoldPostScheduler";
import AnalyticsView from "@/components/dashboard/AnalyticsView";
import { uploadImage } from "@/lib/supabase";
import { Modal } from "@/components/ui/modal";
import { ScheduledPanel } from "@/components/features/ScheduledPanel";
import GlobalScheduleWidget from '@/components/dashboard/GlobalScheduleWidget';

export default function SoldDashboardPage() {
    const { user, soldClients, clients } = useStore();
    const [viewMode, setViewMode] = useState<"analytics" | "generator" | "scheduler" | "admin" | "scheduled_panel">("analytics");
    const [previewImage, setPreviewImage] = useState<{ url: string, title: string } | null>(null);

    // Generator State
    const [selectedClientId, setSelectedClientId] = useState<string>("");
    const [tableData, setTableData] = useState<Record<string, any>[]>([]);
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [submitStatus, setSubmitStatus] = useState<"idle" | "success" | "error">("idle");

    // Image Editor State
    const [editorState, setEditorState] = useState<{
        isOpen: boolean;
        imageUrl: string | null;
        Target: { row: number; col: string; index: number } | null;
    }>({ isOpen: false, imageUrl: null, Target: null });

    if (!user) return null;

    const activeClient = soldClients.find((c) => c.id === selectedClientId);

    const handleImageUpload = async (row: number, col: string, files: File[]) => {
        // Handle single file (take the first one)
        if (files.length > 0) {
            const file = files[0];
            const reader = new FileReader();
            reader.onload = async (e) => {
                if (e.target?.result) {
                    const base64Str = e.target.result as string;

                    // Upload to 'temp-files' (root) via Server Action
                    const publicUrl = await uploadImage(base64Str, 'temp-files');
                    if (publicUrl) {
                        setTableData(prev => {
                            const newData = [...prev];
                            const currentRow = { ...newData[row] };
                            currentRow[col] = publicUrl; // Update with Public URL
                            newData[row] = currentRow;
                            return newData;
                        });

                        // Auto-open Editor with the persistent URL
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
            currentRow[col] = ""; // Clear string
            newData[row] = currentRow;
            return newData;
        });
    };

    const handleEditorSave = async (processedImage: string) => {
        if (editorState.Target) {
            const { row, col } = editorState.Target;

            // Upload processed image to 'temp-files' bucket via Server Action
            const publicUrl = await uploadImage(processedImage, 'temp-files');
            if (publicUrl) {
                setTableData(prev => {
                    const newData = [...prev];
                    const currentRow = { ...newData[row] };
                    currentRow[col] = publicUrl; // Update with new AI URL
                    newData[row] = currentRow;
                    return newData;
                });
                // Fecha o editor após salvar com sucesso
                setEditorState({ isOpen: false, imageUrl: null, Target: null });
            } else {
                alert("Erro ao salvar imagem processada via servidor.");
            }
        }
    };

    const handleGenerate = async () => {
        if (!activeClient) return;
        if (tableData.length === 0) return alert("A tabela está vazia.");

        setIsSubmitting(true);
        setSubmitStatus("idle");

        try {
            console.log("1. Starting processing...");

            // --- PAYLOAD MODIFICATION FOR SOLD SECTION ---
            // Map column IDs to column NAMES as requested
            const processedData = tableData.map(row => {
                const newRow: Record<string, any> = {};
                activeClient.columns.forEach(col => {
                    newRow[col.name] = row[col.id];
                });
                return newRow;
            });

            const payload = {
                client: activeClient.name,
                data: processedData,
                timestamp: new Date().toISOString()
            };


            const FIXED_WEBHOOK_URL = "https://wordpress-n8n-webhook.5rqumh.easypanel.host/webhook/autodesign-geracao-imagens";
            const targetWebhookUrl = FIXED_WEBHOOK_URL;

            console.log("2. Sending to proxy API...", targetWebhookUrl);

            const proxyUrl = "/api/proxy-webhook";
            const res = await fetch(proxyUrl, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    url: targetWebhookUrl,
                    payload: payload
                })
            }).catch(fetchErr => {
                console.error("Fetch API Error:", fetchErr);
                throw new Error("Erro de Conexão com a API Interna: " + fetchErr.message);
            });

            console.log("3. Proxy Response Status:", res.status);

            if (res.ok) {
                setSubmitStatus("success");
                setTableData([]);
                setTimeout(() => setSubmitStatus("idle"), 3000);
            } else {
                const errorText = await res.text();
                console.error("Webhook Error Status:", res.status, "Body:", errorText);
                alert(`Erro no Webhook (Status ${res.status}): ${errorText}`);
                setSubmitStatus("error");
            }

        } catch (e) {
            console.error("DEBUG - Complete Error object:", e);
            alert("Erro Detalhado: " + (e as Error).message);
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
                        {viewMode === "analytics" ? "Dashboard Vendidos" :
                            viewMode === "admin" ? "Configuração Vendidos" :
                                viewMode === "scheduler" ? "Agendar Vendidos" :
                                    viewMode === "scheduled_panel" ? "Painel de Vendidos" :
                                        "Gerenciamento de Imagens Vendidos"}
                        {viewMode === "generator" && <Sparkles className="ml-2 text-green-400 w-6 h-6 animate-pulse" />}
                    </h1>
                    <p className="text-muted-foreground">
                        {viewMode === "analytics"
                            ? "Métricas e performance de vendas."
                            : viewMode === "admin"
                                ? "Gerencie seus clientes de vendas e a estrutura de dados."
                                : viewMode === "scheduler"
                                    ? "Organize e publique o conteúdo de vendas gerado."
                                    : viewMode === "scheduled_panel"
                                        ? "Acompanhe e gerencie as postagens de vendas agendadas."
                                        : "Automação e gestão completa de imagens para vendas."}
                    </p>
                </div>

                <div className="bg-white/5 p-1 rounded-lg border border-white/10 flex self-start md:self-auto space-x-1 overflow-x-auto max-w-full">
                    <button
                        onClick={() => setViewMode("analytics")}
                        className={`px-4 py-2 text-sm font-medium rounded-md transition-all flex items-center gap-2 ${viewMode === "analytics" ? "bg-green-600 text-white shadow-lg" : "text-gray-400 hover:text-white"}`}
                    >
                        <BarChart3 className="w-4 h-4" />
                        Dashboard
                    </button>
                    <button
                        onClick={() => setViewMode("generator")}
                        className={`px-4 py-2 text-sm font-medium rounded-md transition-all flex items-center gap-2 ${viewMode === "generator" ? "bg-green-600 text-white shadow-lg" : "text-gray-400 hover:text-white"}`}
                    >
                        <Sparkles className="w-4 h-4" />
                        Operação
                    </button>
                    <button
                        onClick={() => setViewMode("scheduler")}
                        className={`px-4 py-2 text-sm font-medium rounded-md transition-all ${viewMode === "scheduler" ? "bg-green-600 text-white shadow-lg" : "text-gray-400 hover:text-white"}`}
                    >
                        Agendar
                    </button>
                    <button
                        onClick={() => setViewMode("scheduled_panel")}
                        className={`px-4 py-2 text-sm font-medium rounded-md transition-all ${viewMode === "scheduled_panel" ? "bg-green-600 text-white shadow-lg" : "text-gray-400 hover:text-white"}`}
                    >
                        Estatísticas
                    </button>
                    {user.role === "master" && (
                        <button
                            onClick={() => setViewMode("admin")}
                            className={`px-4 py-2 text-sm font-medium rounded-md transition-all ${viewMode === "admin" ? "bg-green-600 text-white shadow-lg" : "text-gray-400 hover:text-white"}`}
                        >
                            Configuração
                        </button>
                    )}
                </div>
            </div>

            <div className="mt-8">
                {viewMode === "analytics" ? (
                    <AnalyticsView isSold={true} />
                ) : viewMode === "admin" ? (
                    <div className="space-y-12 animate-in fade-in duration-500">
                        <SoldClientManager />
                        <div className="border-t border-white/10" />
                        <UserManager />
                    </div>
                ) : viewMode === "scheduler" ? (
                    <div className="space-y-6 animate-in fade-in duration-500">
                        <Card className="p-6 bg-gradient-to-r from-green-900/20 to-emerald-900/20 border-green-500/20">
                            <div className="flex flex-col md:flex-row gap-4 items-end">
                                <div className="w-full md:w-1/3">
                                    <label className="text-sm font-medium text-gray-300 mb-2 block">Selecione o Cliente para Agendar</label>
                                    <div className="relative">
                                        <select
                                            className="w-full bg-black/40 border border-white/10 rounded-md h-10 px-3 text-sm text-white focus:ring-2 focus:ring-green-500 outline-none appearance-none"
                                            value={selectedClientId}
                                            onChange={(e) => setSelectedClientId(e.target.value)}
                                        >
                                            <option value="" disabled>-- Escolha uma empresa --</option>
                                            {[...soldClients]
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

                                 {activeClient && (
                                    <div className="pb-1">
                                        {activeClient.webhookPostagens ? (
                                            <p className="text-xs text-green-300 bg-green-500/10 px-2 py-1 rounded inline-block">
                                                Postagens: ...{activeClient.webhookPostagens.slice(-15)}
                                            </p>
                                        ) : (
                                            <p className="text-xs text-red-300 bg-red-500/10 px-2 py-1 rounded inline-block">
                                                Webhook de Postagens não configurado!
                                            </p>
                                        )}
                                    </div>
                                )}

                                {/* Tabela/Resumo de Grupos do Cliente */}
                                <div className="flex-1 min-w-[280px]">
                                    <details className="group bg-black/30 border border-white/10 rounded-lg p-2 overflow-hidden transition-all duration-300">
                                        <summary className="text-xs font-bold text-green-400 cursor-pointer select-none flex items-center justify-between">
                                            <span>📋 VER GRUPOS DE POSTAGEM (Fila de Foco)</span>
                                            <span className="text-[10px] text-gray-500 font-normal group-open:rotate-180 transition-transform">▼</span>
                                        </summary>
                                        <div className="mt-2 pt-2 border-t border-white/5 max-h-48 overflow-y-auto space-y-3 text-[11px] custom-scrollbar">
                                            <p className="text-[10px] text-red-400 font-bold mb-2 leading-snug">
                                                ⚠️ ATENÇÃO: Clientes do mesmo grupo NÃO podem postar no mesmo horário.
                                            </p>
                                            {Object.entries(
                                                (clients || []).reduce((acc: any, c: any) => {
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
                                            .map(([groupNum, names]: any) => (
                                                <div key={groupNum} className="flex flex-col gap-0.5 pb-1 border-b border-white/5 last:border-0">
                                                    <span className="font-bold text-green-300">Grupo {groupNum}</span>
                                                    <span className="text-gray-400">{names.join(", ")}</span>
                                                </div>
                                            ))}
                                        </div>
                                    </details>
                                </div>
                            </div>
                        </Card>

                        {selectedClientId && activeClient ? (
                            <SoldPostScheduler client={activeClient} />
                        ) : (
                            <div className="text-center py-20 text-muted-foreground bg-white/5 rounded-xl border border-dashed border-white/10">
                                <p>Selecione um cliente para visualizar as imagens.</p>
                            </div>
                        )}
                    </div>
                ) : viewMode === "scheduled_panel" ? (
                    <div className="space-y-6 animate-in fade-in duration-500">
                        <Card className="p-6 bg-gradient-to-r from-teal-900/20 to-green-900/20 border-teal-500/20">
                            <div className="flex flex-col md:flex-row gap-4 items-end">
                                <div className="w-full md:w-1/3">
                                    <label className="text-sm font-medium text-gray-300 mb-2 block">Selecione o Cliente</label>
                                    <div className="relative">
                                        <select
                                            className="w-full bg-black/40 border border-white/10 rounded-md h-10 px-3 text-sm text-white focus:ring-2 focus:ring-teal-500 outline-none appearance-none"
                                            value={selectedClientId}
                                            onChange={(e) => setSelectedClientId(e.target.value)}
                                        >
                                            <option value="">-- Todos os Clientes (Todas as Postagens do Dia) --</option>
                                            {[...soldClients]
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
                                {selectedClientId && (
                                    <button
                                        type="button"
                                        onClick={() => setSelectedClientId("")}
                                        className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-sm font-bold transition-colors shrink-0"
                                    >
                                        <ArrowLeft className="w-4 h-4" />
                                        <span>Voltar para Todas as Postagens do Dia</span>
                                    </button>
                                )}
                            </div>
                        </Card>

                        {selectedClientId && activeClient ? (
                            <ScheduledPanel
                                client={activeClient}
                                isSold={true}
                                onBackToAll={() => setSelectedClientId("")}
                            />
                        ) : (
                            <GlobalScheduleWidget isSold={true} />
                        )}
                    </div>
                ) : (
                    <div className="space-y-6 animate-in fade-in duration-500">
                        {/* Client Selector for Generator */}
                        <Card className="p-6 bg-gradient-to-r from-green-900/20 to-blue-900/20 border-green-500/20">
                            <div className="flex flex-col md:flex-row gap-4 items-end">
                                <div className="w-full md:w-1/3">
                                    <label className="text-sm font-medium text-gray-300 mb-2 block">Selecione o Cliente</label>
                                    <div className="relative">
                                        <select
                                            className="w-full bg-black/40 border border-white/10 rounded-md h-10 px-3 text-sm text-white focus:ring-2 focus:ring-green-500 outline-none appearance-none"
                                            value={selectedClientId}
                                            onChange={(e) => {
                                                setSelectedClientId(e.target.value);
                                                setTableData([]); // Reset data on client switch
                                            }}
                                        >
                                            <option value="" disabled>-- Escolha uma empresa --</option>
                                            {[...soldClients]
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

                                {activeClient && (activeClient.guideStories || activeClient.guideStoriesSegSab || activeClient.guideStoriesSegunda || activeClient.guideStoriesSabado || activeClient.guideFeed) && (
                                    <div className="flex-1 pb-1 flex flex-col gap-1">
                                        <div className="flex flex-wrap gap-2 mt-1">
                                            {activeClient.guideStories && (
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    className="h-7 text-[10px] bg-green-500/10 border-green-500/20 text-green-300 hover:bg-green-500/20"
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
                                                    className="h-7 text-[10px] bg-green-500/10 border-green-500/20 text-green-300 hover:bg-green-500/20"
                                                    onClick={() => setPreviewImage({ url: activeClient.guideFeed!, title: `Guia Feed - ${activeClient.name}` })}
                                                >
                                                    <ImageIcon className="w-3 h-3 mr-1" /> Guia Feed
                                                </Button>
                                            )}
                                        </div>
                                    </div>
                                )}

                                <div className="w-full md:w-auto">
                                    <Button
                                        onClick={handleGenerate}
                                        disabled={!activeClient || isSubmitting || tableData.length === 0}
                                        className={`w-full md:w-auto shadow-lg transition-all !text-slate-950 font-bold ${submitStatus === 'success' ? '!bg-green-400 hover:!bg-green-500' : '!bg-green-400 hover:!bg-green-500'}`}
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
                            <DynamicTable
                                client={activeClient}
                                data={tableData}
                                onChange={setTableData}
                                onImageUpload={handleImageUpload}
                                onEditImage={handleEditImage}
                                onRemoveImage={handleRemoveImage}
                            />
                        ) : (
                            <div className="text-center py-20 text-muted-foreground bg-white/5 rounded-xl border border-dashed border-white/10">
                                <p>Selecione um cliente para começar.</p>
                            </div>
                        )}
                    </div>
                )}
            </div>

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
