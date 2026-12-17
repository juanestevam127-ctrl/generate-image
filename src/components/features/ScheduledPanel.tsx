import { useState, useEffect } from "react";
import { format } from "date-fns";
import { ptBR } from "date-fns/locale";
import { Loader2, Trash2, Send, CheckCircle2, XCircle, Clock, AlertTriangle, ArrowLeft, RefreshCw } from "lucide-react";
import { getProxiedUrl } from "@/lib/imageProxy";

import { useStore, Client } from "@/lib/store-context";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { fetchScheduledPanelPostsAction, cancelScheduledPostAction, updateSchedulerRecordAction, fetchAllScheduledPostsAction ,
    getOrCreateIdentificadorAction
} from "@/app/actions/scheduler";
import { 
    processScheduledPosts, 
    checkSchedulingConflicts, 
    ScheduledPost, 
    SchedulingConflict, 
    POST_TYPE_CONFIG 
} from "@/lib/schedulingUtils";

interface PostImage {
    id: number;
    created_at: string;
    nome_empresa: string;
    imagem: string; // URL
    formato: string;
    descricao: string | null;
    publicado: boolean;
    publicado_instagram?: boolean;
    veiculo_gerado: string | null;
    data_agendamento: string | null;
    ordem: number;
    identificador_veiculo?: string | null;
    UpdatedAt?: string | null;
    _effective_date?: string | null;
    id_facebook?: string | null;
    id_instagram?: string | null;
    token?: string | null;
    nome_pagina?: string | null;
}

interface GroupedScheduledPost {
    id: string;
    veiculo_gerado: string;
    formato: string;
    data_agendamento: string;
    images: PostImage[];
    caption: string;
    postType: string;
    publicado: boolean;
    publicado_instagram: boolean;
    id_facebook?: string | null;
    id_instagram?: string | null;
    token?: string | null;
    nome_pagina?: string | null;
}

export function ScheduledPanel({
    client,
    isSold = false,
    onBackToAll,
}: {
    client: Client;
    isSold?: boolean;
    onBackToAll?: () => void;
}) {
    const { clients } = useStore();
    const [groupedPosts, setGroupedPosts] = useState<GroupedScheduledPost[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [actionLoading, setActionLoading] = useState<string | null>(null);
    const [categoryFilter, setCategoryFilter] = useState<string>("TODOS");
    const [statusFilter, setStatusFilter] = useState<"ALL" | "FAILED" | "POSTED" | "PENDING">("ALL");

    // Edit Schedule State
    const [isEditModalOpen, setIsEditModalOpen] = useState(false);
    const [editingPost, setEditingPost] = useState<GroupedScheduledPost | null>(null);
    const [scheduleDate, setScheduleDate] = useState("");
    const [scheduleTime, setScheduleTime] = useState("");
    const [allScheduledPosts, setAllScheduledPosts] = useState<ScheduledPost[]>([]);
    const [conflicts, setConflicts] = useState<SchedulingConflict[]>([]);

    const checkIsVideo = (url: string) => {
        if (!url) return false;
        const videoExtensions = ['.mp4', '.mov', '.webm', '.ogg', '.m4v'];
        return videoExtensions.some(ext => url.toLowerCase().endsWith(ext));
    };

    const fetchPosts = async (isRefresh = false) => {
        if (isRefresh) setRefreshing(true);
        else setLoading(true);
        try {
            // Se isSold não foi passado explicitamente como true, busca todos para permitir filtros
            const result = await fetchScheduledPanelPostsAction(client.name, isSold ? true : undefined);
            if (!result.success) throw new Error(result.error);

            const rawImages = (result.data || []) as PostImage[];

            // Enforce strict client-side filtering if isSold prop is true
            const filteredImages = isSold 
                ? rawImages.filter(img => img.formato && img.formato.toUpperCase().startsWith("VENDIDO "))
                : rawImages;

            // Group by data_agendamento, veiculo_gerado, formato
            const groups: Record<string, GroupedScheduledPost> = {};

            filteredImages.forEach(img => {
                const effectiveDate = img.data_agendamento || img._effective_date || (img.UpdatedAt ? String(img.UpdatedAt).replace(" ", "T") : img.created_at);
                if (!effectiveDate) return;
                
                const vehicle = img.veiculo_gerado || "Sem Veículo";
                const formatStr = img.formato || "FEED";
                // Quando data_agendamento foi zerada externamente, agrupa por identificador_veiculo (ou minuto) para manter vídeo + capa juntos
                const key = img.data_agendamento
                    ? `${img.data_agendamento}-${vehicle}-${formatStr}`
                    : (img.identificador_veiculo
                        ? `IDV-${img.identificador_veiculo}-${formatStr}`
                        : `${String(effectiveDate).slice(0, 16)}-${vehicle}-${formatStr}`);

                const cleanCaption = img.descricao || "";

                if (!groups[key]) {
                    groups[key] = {
                        id: key,
                        veiculo_gerado: vehicle,
                        formato: formatStr,
                        data_agendamento: effectiveDate,
                        images: [],
                        caption: cleanCaption,
                        postType: formatStr === "REELS" || formatStr === "VENDIDO REELS" 
                            ? "REELS"
                            : (formatStr.includes("FEED")
                                ? "ESTATICA"
                                : "IMAGEM"),
                        publicado: img.publicado || false,
                        publicado_instagram: img.publicado_instagram || false,
                        id_facebook: img.id_facebook || null,
                        id_instagram: img.id_instagram || null,
                        token: img.token || null,
                        nome_pagina: img.nome_pagina || null,
                    };
                }
                if (img.publicado) groups[key].publicado = true;
                if (img.publicado_instagram) groups[key].publicado_instagram = true;
                if (img.id_facebook && !groups[key].id_facebook) groups[key].id_facebook = img.id_facebook;
                if (img.id_instagram && !groups[key].id_instagram) groups[key].id_instagram = img.id_instagram;
                if (img.token && !groups[key].token) groups[key].token = img.token;
                if (img.nome_pagina && !groups[key].nome_pagina) groups[key].nome_pagina = img.nome_pagina;
                groups[key].images.push(img);
            });

            // Ajusta postType para CARROSSEL se houver múltiplas imagens em FEED e ordena slides
            Object.values(groups).forEach(g => {
                g.images.sort((a, b) => (a.ordem || 0) - (b.ordem || 0));
                if (g.formato.includes("FEED") && g.postType !== "REELS" && g.images.length > 1) {
                    g.postType = "CARROSSEL";
                }
            });

            setGroupedPosts(Object.values(groups).sort((a, b) => new Date(b.data_agendamento).getTime() - new Date(a.data_agendamento).getTime()));
        } catch (error) {
            console.error("Error fetching scheduled posts:", error);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    useEffect(() => {
        fetchPosts();
    }, [client.name, isSold]);

    const handleCancelSchedule = async (post: GroupedScheduledPost) => {
        if (!confirm("Tem certeza que deseja cancelar este agendamento? Ele voltará para a aba de agendamento.")) return;
        
        setActionLoading(post.id);
        try {
            const ids = post.images.map(img => img.id);
            const result = await cancelScheduledPostAction(ids);
            if (!result.success) throw new Error(result.error);
            
            // Remove from list
            setGroupedPosts(prev => prev.filter(p => p.id !== post.id));
            alert("Agendamento cancelado com sucesso!");
        } catch (error) {
            console.error("Cancel error:", error);
            alert("Erro ao cancelar agendamento.");
        } finally {
            setActionLoading(null);
        }
    };

    const handleOpenEditModal = async (post: GroupedScheduledPost) => {
        setEditingPost(post);
        const dt = new Date(post.data_agendamento);
        // Format to local timezone YYYY-MM-DD and HH:mm
        const yyyy = dt.getFullYear();
        const mm = String(dt.getMonth() + 1).padStart(2, '0');
        const dd = String(dt.getDate()).padStart(2, '0');
        const hh = String(dt.getHours()).padStart(2, '0');
        const min = String(dt.getMinutes()).padStart(2, '0');
        setScheduleDate(`${yyyy}-${mm}-${dd}`);
        setScheduleTime(`${hh}:${min}`);
        setConflicts([]);
        setIsEditModalOpen(true);
        
        const rawPosts = await fetchAllScheduledPostsAction();
        const processedPosts = processScheduledPosts(rawPosts);
        setAllScheduledPosts(processedPosts);
    };

    useEffect(() => {
        if (editingPost && scheduleDate && scheduleTime) {
            const proposedTime = new Date(`${scheduleDate}T${scheduleTime}:00`);
            const currentPostIds = editingPost.images.map(img => img.id);
            const foundConflicts = checkSchedulingConflicts(
                proposedTime,
                editingPost.postType,
                allScheduledPosts,
                currentPostIds,
                client.divisao_developrs
            );
            setConflicts(foundConflicts);
        } else {
            setConflicts([]);
        }
    }, [scheduleDate, scheduleTime, editingPost, allScheduledPosts]);

    const handleSaveSchedule = async () => {
        if (!editingPost) return;
        if (!scheduleDate || !scheduleTime) {
            alert("Selecione data e hora.");
            return;
        }

        setActionLoading(editingPost.id);
        try {
            const scheduledDateTime = new Date(`${scheduleDate}T${scheduleTime}:00`);
            
            // Bloquear se houver conflito de agendamento
            const currentPostIds = editingPost.images.map(img => img.id);
            const foundConflicts = checkSchedulingConflicts(
                scheduledDateTime,
                editingPost.postType,
                allScheduledPosts,
                currentPostIds,
                client.divisao_developrs
            );
            if (foundConflicts.length > 0) {
                alert(`Não é possível reagendar. Conflito detectado:\n${foundConflicts[0].reason}`);
                setActionLoading(null);
                return;
            }

            setIsEditModalOpen(false);

            const selectedIds = editingPost.images.map(img => img.id);
            const regularClient = clients.find(c => c.name.toLowerCase() === client.name.toLowerCase()) || client;
            const fbId = editingPost.id_facebook || regularClient?.facebookId || client.facebookId || null;
            const igId = editingPost.id_instagram || regularClient?.instagramId || client.instagramId || null;
            const tk = editingPost.token || regularClient?.token || client.token || null;
            const pag = editingPost.nome_pagina || `${client.name} (Principal)`;

            const result = await updateSchedulerRecordAction(selectedIds, { 
                data_agendamento: scheduledDateTime.toISOString(),
                webhook_disparado: false,
                ...(fbId ? { id_facebook: fbId } : {}),
                ...(igId ? { id_instagram: igId } : {}),
                ...(tk ? { token: tk } : {}),
                ...(pag ? { nome_pagina: pag } : {})
            });

            if (!result.success) throw new Error(result.error);
            
            alert("Horário atualizado com sucesso!");
            fetchPosts();
        } catch (error) {
            console.error("Update schedule error:", error);
            alert("Erro ao atualizar o horário: " + (error as Error).message);
        } finally {
            setActionLoading(null);
            setEditingPost(null);
        }
    };

    const handleResendWebhook = async (post: GroupedScheduledPost) => {
        if (!confirm("Tem certeza que deseja tentar postar novamente agora?")) return;

        const isPostSold = isSold || (post.formato && post.formato.toUpperCase().startsWith("VENDIDO "));

        // Webhook: sold posts use a different endpoint
        const webhookAgendar = isPostSold
            ? "https://criadordigital-n8n-webhook.5rqumh.easypanel.host/webhook/publicacoes-postagens-vendidos-novo"
            : "https://criadordigital-n8n-webhook.5rqumh.easypanel.host/webhook/publicacoes-postagens-novo";

        // Prioriza credenciais já salvas na própria postagem (suporte a múltiplas páginas); fallback para conta principal do cliente
        const regularClient = clients.find(
            (c) => c.name.toLowerCase() === client.name.toLowerCase()
        );
        const facebookId = post.id_facebook || (isPostSold ? regularClient?.facebookId : client.facebookId) || regularClient?.facebookId;
        const instagramId = post.id_instagram || (isPostSold ? regularClient?.instagramId : client.instagramId) || regularClient?.instagramId;
        const token = post.token || (isPostSold ? regularClient?.token : client.token) || regularClient?.token;
        const nomePagina = post.nome_pagina || `${client.name} (Principal)`;

        if (!facebookId || !instagramId || !token) {
            alert("Não tem todas informações de ids e token necessarias para fazer a publicação. Configure-as no Gerenciar Imagens.");
            return;
        }

        setActionLoading(post.id);
        try {
            const scheduledDateTime = new Date(); // Post NOW
            const selectedIds = post.images.map(img => img.id);
            const identificadorVeiculo = await getOrCreateIdentificadorAction(post.images.map((img: any) => img.id).filter(Boolean));

            // 1. Grava no banco ANTES do webhook para evitar sobrescrever publicado=true após o n8n concluir
            await updateSchedulerRecordAction(selectedIds, {
                data_agendamento: scheduledDateTime.toISOString(),
                publicado: false,
                publicado_instagram: false,
                webhook_disparado: true,
                identificador_veiculo: identificadorVeiculo,
                id_facebook: facebookId,
                id_instagram: instagramId,
                token: token,
                nome_pagina: nomePagina
            });

            const payload = {
                client: client.name,
                facebook_id: facebookId,
                instagram_id: instagramId,
                id_facebook: facebookId,
                id_instagram: instagramId,
                token: token,
                nome_pagina: nomePagina,
                images: post.images.map(img => img.imagem),
                video: post.images.find(img => checkIsVideo(img.imagem))?.imagem,
                reels_cover: post.images.find(img => !checkIsVideo(img.imagem))?.imagem,
                description: post.caption,
                format: post.formato,
                post_type: post.postType,
                scheduled_at: scheduledDateTime.toISOString(),
                scheduled_at_local: "",
                timezone: "America/Sao_Paulo",
                timezone_offset: scheduledDateTime.getTimezoneOffset(),
                is_carousel: post.postType === "CARROSSEL",
                veiculo_gerado: post.veiculo_gerado,
                identificador_veiculo: identificadorVeiculo
            };

            const res = await fetch("/api/proxy-webhook", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    url: webhookAgendar,
                    payload: payload
                })
            });

            if (!res.ok) {
                await updateSchedulerRecordAction(selectedIds, { webhook_disparado: false });
                throw new Error("Falha ao enviar para o webhook");
            }

            alert("Webhook enviado com sucesso para tentar a postagem novamente!");
            fetchPosts(); // Refresh list to update status
        } catch (error) {
            console.error("Webhook error:", error);
            alert("Erro ao reenviar o webhook: " + (error as Error).message);
        } finally {
            setActionLoading(null);
        }
    };

    if (loading) {
        return (
            <div className="flex justify-center items-center h-64">
                <Loader2 className="w-8 h-8 animate-spin text-light-primary" />
            </div>
        );
    }

    // Modelos configurados para o cliente (ou fallback padrão)
    const clientModels = (client?.layouts && client.layouts.length > 0)
        ? client.layouts.map(l => ({
            id: l.id,
            nome: l.nome,
            categoria: l.categoria || (l.nome.toLowerCase().includes("vendido") ? "vendido" : l.nome.toLowerCase().includes("de/por") ? "depor" : "padrao"),
            icone: l.categoria === "vendido" || l.nome.toLowerCase().includes("vendido")
                ? "🏷️"
                : l.categoria === "depor" || l.nome.toLowerCase().includes("de/por")
                    ? "💥"
                    : "🚗"
        }))
        : [
            { id: "PADRAO", nome: "Padrão", categoria: "padrao", icone: "🚗" },
            { id: "DEPOR", nome: "DE/POR", categoria: "depor", icone: "💥" },
            { id: "VENDIDOS", nome: "Vendidos", categoria: "vendido", icone: "🏷️" }
        ];

    const getPostModelMatch = (post: GroupedScheduledPost) => {
        const fmtUpper = (post.formato || "").toUpperCase();
        const isSoldPost = fmtUpper.startsWith("VENDIDO ") || post.veiculo_gerado?.toLowerCase().includes("vendido");
        const isDePor = fmtUpper.includes("DE/POR") || fmtUpper.includes("DE_POR") || post.veiculo_gerado?.toLowerCase().includes("de/por") || post.caption?.toLowerCase().includes("de/por");

        if (isSoldPost) return "vendido";
        if (isDePor) return "depor";
        return "padrao";
    };

    const getPostStatus = (post: GroupedScheduledPost): "POSTED" | "FAILED" | "PENDING" => {
        const isBothPosted = post.publicado && post.publicado_instagram;
        if (isBothPosted) return "POSTED";
        const isPast = new Date(post.data_agendamento) < new Date();
        return isPast ? "FAILED" : "PENDING";
    };

    const postsAfterCategoryFilter = groupedPosts.filter(p => {
        const postModelType = getPostModelMatch(p);

        if (categoryFilter !== "TODOS") {
            const selectedModel = clientModels.find(m => m.id === categoryFilter || m.nome === categoryFilter);
            if (selectedModel) {
                if (selectedModel.categoria === "vendido" && postModelType !== "vendido") return false;
                if (selectedModel.categoria === "depor" && postModelType !== "depor") return false;
                if (selectedModel.categoria === "padrao" && postModelType !== "padrao") return false;
            } else {
                if (categoryFilter === "PADRAO" && postModelType !== "padrao") return false;
                if (categoryFilter === "DEPOR" && postModelType !== "depor") return false;
                if (categoryFilter === "VENDIDOS" && postModelType !== "vendido") return false;
            }
        }

        return true;
    });

    const statusCounts = {
        all: postsAfterCategoryFilter.length,
        failed: postsAfterCategoryFilter.filter(p => getPostStatus(p) === "FAILED").length,
        posted: postsAfterCategoryFilter.filter(p => getPostStatus(p) === "POSTED").length,
        pending: postsAfterCategoryFilter.filter(p => getPostStatus(p) === "PENDING").length,
    };

    const filteredDisplayPosts = statusFilter === "ALL"
        ? postsAfterCategoryFilter
        : postsAfterCategoryFilter.filter(p => getPostStatus(p) === statusFilter);

    if (groupedPosts.length === 0) {
        return (
            <div className="flex flex-col gap-gutter-md">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    {onBackToAll ? (
                        <button
                            type="button"
                            onClick={onBackToAll}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-light-outline-variant bg-light-surface text-light-on-surface hover:bg-light-surface-container font-label text-label-sm transition-colors"
                        >
                            <ArrowLeft className="w-4 h-4 text-light-primary" />
                            <span>Voltar para Todas as Postagens do Dia</span>
                        </button>
                    ) : <div />}
                    <button
                        type="button"
                        onClick={() => fetchPosts(true)}
                        disabled={refreshing}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0037B0] hover:bg-[#1D4ED8] text-white text-xs font-bold shadow-xs transition-colors disabled:opacity-60"
                    >
                        <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
                        <span>{refreshing ? "Atualizando..." : "Atualizar"}</span>
                    </button>
                </div>
                <div className="text-center py-12 text-light-on-surface-variant bg-light-surface rounded-md border border-dashed border-light-outline-variant">
                    <p className="font-body text-body-md">Nenhuma postagem agendada ou no painel.</p>
                </div>
            </div>
        );
    }

    return (
        <div className="flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-center justify-between gap-gutter-md">
                <div className="flex flex-wrap items-center gap-3">
                    {onBackToAll && (
                        <button
                            type="button"
                            onClick={onBackToAll}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-light-primary/30 bg-light-primary-soft text-light-primary hover:bg-blue-100 font-label text-label-sm font-bold transition-colors"
                        >
                            <ArrowLeft className="w-4 h-4" />
                            <span>Todas as Postagens do Dia</span>
                        </button>
                    )}
                    <h2 className="font-headline text-headline-md text-light-on-surface uppercase">Estatísticas das Postagens</h2>
                    <button
                        type="button"
                        onClick={() => fetchPosts(true)}
                        disabled={refreshing}
                        title="Recarregar status das postagens"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0037B0] hover:bg-[#1D4ED8] text-white text-xs font-bold shadow-xs transition-colors disabled:opacity-60"
                    >
                        <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? "animate-spin" : ""}`} />
                        <span>{refreshing ? "Atualizando..." : "Atualizar"}</span>
                    </button>
                </div>

                {/* Filtro Dinâmico de Modelos do Cliente */}
                <div className="flex flex-wrap items-center gap-gutter-xs" role="group" aria-label="Filtrar por modelo">
                    <button
                        type="button"
                        onClick={() => setCategoryFilter("TODOS")}
                        className={`px-gutter-md py-1.5 rounded-full font-label text-label-sm transition-colors duration-state-change ${
                            categoryFilter === "TODOS"
                                ? "bg-[#0037B0] text-white shadow-xs"
                                : "border border-light-outline-variant bg-light-surface text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface"
                        }`}
                    >
                        TODOS
                    </button>
                    {clientModels.map(model => {
                        const isSelected = categoryFilter === model.id;
                        const activeColor = model.categoria === "vendido"
                            ? "bg-success text-white shadow-xs"
                            : model.categoria === "depor"
                                ? "bg-warning text-white shadow-xs"
                                : "bg-[#0037B0] text-white shadow-xs";

                        return (
                            <button
                                type="button"
                                key={model.id}
                                onClick={() => setCategoryFilter(model.id)}
                                className={`inline-flex items-center gap-1.5 px-gutter-md py-1.5 rounded-full font-label text-label-sm uppercase transition-colors duration-state-change ${
                                    isSelected
                                        ? activeColor
                                        : "border border-light-outline-variant bg-light-surface text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface"
                                }`}
                            >
                                <span>{model.icone}</span>
                                <span>{model.nome}</span>
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* Filtro por Status + Legenda */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 bg-light-surface border border-light-outline-variant rounded-lg p-3 shadow-xs">
                <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrar por status da postagem">
                    <button
                        type="button"
                        onClick={() => setStatusFilter("ALL")}
                        className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors ${
                            statusFilter === "ALL"
                                ? "bg-[#0037B0] text-white shadow-xs"
                                : "bg-light-surface-container-low border border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container"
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
                                : "bg-light-surface-container-low border border-light-outline-variant text-light-on-surface-variant hover:bg-light-surface-container"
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
                                : "bg-light-surface-container-low border border-light-outline-variant text-emerald-700 hover:bg-emerald-50"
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
                                : "bg-light-surface-container-low border border-light-outline-variant text-blue-700 hover:bg-blue-50"
                        }`}
                    >
                        <Clock className="w-3.5 h-3.5" />
                        <span>Pendentes ({statusCounts.pending})</span>
                    </button>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-light-on-surface-variant">
                    <span className="inline-flex items-center gap-1">
                        <span className="w-2.5 h-2.5 rounded-sm bg-emerald-200 border border-emerald-500 inline-block" />
                        <strong className="text-light-on-surface">Verde:</strong> Postado
                    </span>
                    <span className="inline-flex items-center gap-1">
                        <span className="w-2.5 h-2.5 rounded-sm bg-blue-400 border border-blue-600 inline-block" />
                        <strong className="text-light-on-surface">Azul:</strong> Pendente
                    </span>
                    <span className="inline-flex items-center gap-1">
                        <span className="w-2.5 h-2.5 rounded-sm bg-red-600 border border-red-700 inline-block" />
                        <strong className="text-light-on-surface">Vermelho:</strong> Atenção (não postou)
                    </span>
                </div>
            </div>

            {filteredDisplayPosts.length === 0 ? (
                <div className="text-center py-12 text-light-on-surface-variant bg-light-surface rounded-md border border-dashed border-light-outline-variant">
                    <p className="font-body text-body-md">Nenhuma postagem encontrada para o filtro selecionado.</p>
                </div>
            ) : (
                <section aria-label="Lista de postagens e status" className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-gutter-md">
                    {filteredDisplayPosts.map(post => {
                        const scheduledDate = new Date(post.data_agendamento);
                        const isPast = scheduledDate < new Date();
                        const isBothPosted = post.publicado && post.publicado_instagram;
                        const isAlert = isPast && !isBothPosted;
                        const isPending = !isBothPosted && !isAlert;
                        const firstImage = post.images[0];

                        const alertLabel = !post.publicado && !post.publicado_instagram
                            ? "ATENÇÃO: NÃO POSTOU EM NENHUMA REDE"
                            : !post.publicado
                            ? "ATENÇÃO: FALHOU NO FACEBOOK"
                            : "ATENÇÃO: FALHOU NO INSTAGRAM";

                        return (
                            <article
                                key={post.id}
                                className={`rounded-md overflow-hidden flex flex-col transition-all ${
                                    isAlert
                                        ? "bg-red-50/70 border-2 border-red-600 ring-2 ring-red-500/20 shadow-md"
                                        : isPending
                                        ? "bg-blue-200/60 border-2 border-blue-500 shadow-xs"
                                        : "bg-light-surface border border-emerald-300 shadow-xs"
                                }`}
                            >
                                {/* Red Alert Header when past schedule & failed */}
                                {isAlert && (
                                    <div className="bg-red-600 text-white px-3 py-2 flex items-center gap-2 text-[11px] font-bold tracking-wide">
                                        <AlertTriangle className="w-4 h-4 shrink-0" />
                                        <span className="truncate">{alertLabel}</span>
                                    </div>
                                )}

                                {/* Image Header */}
                                <div className="relative aspect-video bg-navy-rail overflow-hidden flex items-center justify-center">
                                    {firstImage && (
                                        checkIsVideo(firstImage.imagem) ? (
                                            <video src={getProxiedUrl(firstImage.imagem)} className="w-full h-full object-cover opacity-80" />
                                        ) : (
                                            <img src={getProxiedUrl(firstImage.imagem)} className="w-full h-full object-cover opacity-80" alt="Preview" />
                                        )
                                    )}
                                    <span
                                        className={`absolute top-3 right-3 inline-flex items-center gap-1 px-2 py-1 rounded font-mono text-mono-sm font-bold ${
                                            isAlert
                                                ? "bg-red-600 text-white border border-white/40 shadow-sm"
                                                : isPending
                                                ? "bg-blue-600 text-white border border-white/30 shadow-sm"
                                                : "bg-navy-rail/90 text-white"
                                        }`}
                                    >
                                        <Clock className="w-3.5 h-3.5" />
                                        <span>{format(scheduledDate, "dd/MM HH:mm", { locale: ptBR })}</span>
                                    </span>
                                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-navy-rail via-navy-rail/85 to-transparent p-gutter-md flex flex-col gap-1">
                                        {(() => {
                                            const matchType = getPostModelMatch(post);
                                            const matchingModel = clientModels.find(m => m.categoria === matchType);
                                            const badgeLabel = matchingModel?.nome || (matchType === "vendido" ? "MODELO VENDIDOS" : matchType === "depor" ? "DE/POR" : "MODELO PADRÃO");
                                            const badgeColor = matchType === "vendido"
                                                ? "bg-success-container text-on-success-container"
                                                : matchType === "depor"
                                                    ? "bg-warning-container text-on-warning-container"
                                                    : "bg-light-primary-soft text-light-on-primary-soft";

                                            return (
                                                <span className={`inline-block w-fit text-[10px] uppercase px-2 py-0.5 rounded font-bold tracking-wide ${badgeColor}`}>
                                                    {badgeLabel}
                                                </span>
                                            );
                                        })()}
                                        <h3 className="font-title text-title-md text-white truncate">{post.veiculo_gerado}</h3>
                                        <p className="font-label text-label-sm text-dark-on-surface-variant">{post.formato} • {post.postType}</p>
                                    </div>
                                </div>

                                {/* Status Section */}
                                <div className="p-gutter-md flex-1 flex flex-col gap-gutter-sm">
                                    <div className="grid grid-cols-2 gap-gutter-sm">
                                        <div
                                            className={`border rounded p-gutter-sm flex flex-col items-center gap-1 ${
                                                !post.publicado && isPast
                                                    ? "bg-red-600 border-red-700 text-white"
                                                    : post.publicado
                                                    ? "bg-emerald-50 border-emerald-200"
                                                    : "bg-blue-100/80 border-blue-300"
                                            }`}
                                        >
                                            <span className={`font-label text-[11px] uppercase font-bold ${
                                                !post.publicado && isPast ? "text-white/90" : "text-light-on-surface-variant"
                                            }`}>
                                                Facebook
                                            </span>
                                            <span className={`inline-flex items-center gap-1 font-label text-label-sm font-bold ${
                                                !post.publicado && isPast
                                                    ? "text-white"
                                                    : post.publicado
                                                    ? "text-on-success-container"
                                                    : "text-blue-700"
                                            }`}>
                                                {post.publicado
                                                    ? <CheckCircle2 className="w-3.5 h-3.5 text-success" />
                                                    : isPast
                                                    ? <XCircle className="w-3.5 h-3.5 text-white" />
                                                    : <Clock className="w-3.5 h-3.5 text-blue-600" />
                                                }
                                                <span>{post.publicado ? "Postado" : (isPast ? "Falhou" : "Aguardando")}</span>
                                            </span>
                                        </div>
                                        <div
                                            className={`border rounded p-gutter-sm flex flex-col items-center gap-1 ${
                                                !post.publicado_instagram && isPast
                                                    ? "bg-red-600 border-red-700 text-white"
                                                    : post.publicado_instagram
                                                    ? "bg-emerald-50 border-emerald-200"
                                                    : "bg-blue-100/80 border-blue-300"
                                            }`}
                                        >
                                            <span className={`font-label text-[11px] uppercase font-bold ${
                                                !post.publicado_instagram && isPast ? "text-white/90" : "text-light-on-surface-variant"
                                            }`}>
                                                Instagram
                                            </span>
                                            <span className={`inline-flex items-center gap-1 font-label text-label-sm font-bold ${
                                                !post.publicado_instagram && isPast
                                                    ? "text-white"
                                                    : post.publicado_instagram
                                                    ? "text-on-success-container"
                                                    : "text-blue-700"
                                            }`}>
                                                {post.publicado_instagram
                                                    ? <CheckCircle2 className="w-3.5 h-3.5 text-success" />
                                                    : isPast
                                                    ? <XCircle className="w-3.5 h-3.5 text-white" />
                                                    : <Clock className="w-3.5 h-3.5 text-blue-600" />
                                                }
                                                <span>{post.publicado_instagram ? "Postado" : (isPast ? "Falhou" : "Pendente")}</span>
                                            </span>
                                        </div>
                                    </div>

                                    <div className="mt-auto flex flex-col gap-gutter-xs pt-1">
                                        <div className="grid grid-cols-2 gap-gutter-sm">
                                            <button
                                                type="button"
                                                className="inline-flex items-center justify-center gap-1.5 px-gutter-sm py-1.5 rounded border border-light-outline-variant bg-light-surface text-light-error hover:bg-light-error-container font-label text-label-sm transition-colors disabled:opacity-50"
                                                onClick={() => handleCancelSchedule(post)}
                                                disabled={actionLoading === post.id}
                                            >
                                                {actionLoading === post.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                                                <span>Cancelar</span>
                                            </button>
                                            <button
                                                type="button"
                                                className="inline-flex items-center justify-center gap-1.5 px-gutter-sm py-1.5 rounded border border-light-outline-variant bg-light-surface text-light-on-surface hover:bg-light-surface-container font-label text-label-sm transition-colors disabled:opacity-50"
                                                onClick={() => handleOpenEditModal(post)}
                                                disabled={actionLoading === post.id}
                                            >
                                                <Clock className="w-3.5 h-3.5 text-light-primary" />
                                                <span>Horário</span>
                                            </button>
                                        </div>
                                        <button
                                            type="button"
                                            className="w-full inline-flex items-center justify-center gap-1.5 px-gutter-md py-2 rounded bg-[#0037B0] hover:bg-[#1D4ED8] text-white font-label text-label-sm transition-colors disabled:opacity-50"
                                            onClick={() => handleResendWebhook(post)}
                                            disabled={actionLoading === post.id}
                                        >
                                            {actionLoading === post.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                                            <span>Tentar Postar Novamente</span>
                                        </button>
                                    </div>
                                </div>
                            </article>
                        );
                    })}
                </section>
            )}

            {/* Edit Schedule Modal */}
            <Modal
                isOpen={isEditModalOpen}
                onClose={() => setIsEditModalOpen(false)}
                title="Mudar Horário do Agendamento"
                className="max-w-md"
            >
                <div className="space-y-5">
                    {editingPost && (
                        <div className="bg-light-surface-container-low p-3.5 rounded-lg border border-light-outline-variant">
                            <p className="text-[11px] uppercase tracking-wider text-light-on-surface-variant mb-2 font-semibold">Resumo do Post</p>
                            <div className="flex items-center space-x-3">
                                <div className="w-14 h-14 rounded-md overflow-hidden bg-navy-rail border border-light-outline-variant shrink-0">
                                    {checkIsVideo(editingPost.images[0].imagem) ? (
                                        <video src={editingPost.images[0].imagem} className="w-full h-full object-cover" />
                                    ) : (
                                        <img src={editingPost.images[0].imagem} className="w-full h-full object-cover" />
                                    )}
                                </div>
                                <div className="min-w-0 flex-1">
                                    <p className="text-light-on-surface font-bold text-sm truncate">{editingPost.veiculo_gerado}</p>
                                    <p className="text-xs text-light-primary font-semibold">{editingPost.formato} • {editingPost.postType} • {editingPost.images.length} item(ns)</p>
                                </div>
                            </div>
                        </div>
                    )}

                    <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-1">
                            <label className="text-xs font-semibold text-light-on-surface">Nova Data</label>
                            <input
                                type="date"
                                value={scheduleDate}
                                onChange={(e) => setScheduleDate(e.target.value)}
                                className="w-full rounded border border-light-outline-variant bg-light-surface-container-low h-10 px-3 text-sm text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary outline-none"
                            />
                        </div>
                        <div className="space-y-1">
                            <label className="text-xs font-semibold text-light-on-surface">Novo Horário</label>
                            <input
                                type="time"
                                value={scheduleTime}
                                onChange={(e) => setScheduleTime(e.target.value)}
                                className="w-full rounded border border-light-outline-variant bg-light-surface-container-low h-10 px-3 text-sm text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary outline-none"
                            />
                        </div>
                    </div>

                    {/* Conflict Warnings */}
                    {conflicts.length > 0 && (
                        <div className="bg-light-error-container border border-light-error/40 p-3.5 rounded-lg space-y-1.5">
                            <p className="text-light-on-error-container text-xs font-bold uppercase tracking-wider flex items-center">
                                <Clock className="w-3.5 h-3.5 mr-1.5" />
                                Conflito de Horário Detectado
                            </p>
                            {conflicts.map((conflict, idx) => (
                                <p key={idx} className="text-light-on-error-container text-[11px] leading-relaxed">
                                    {conflict.reason}
                                </p>
                            ))}
                            <p className="text-light-error text-[10px] font-medium">
                                Para evitar bloqueios da Meta, escolha um horário com maior intervalo.
                            </p>
                        </div>
                    )}

                    {/* Delay Info */}
                    <div className="bg-light-surface-container-low border border-light-outline-variant p-3.5 rounded-lg">
                        <p className="text-light-primary text-[10px] font-bold uppercase tracking-wider mb-2">Intervalos Recomendados</p>
                        <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-[11px] text-light-on-surface-variant">
                            {Object.entries(POST_TYPE_CONFIG).filter(([key]) => ["CARROSSEL", "REELS", "ESTATICA"].includes(key)).map(([key, cfg]) => (
                                <div key={key} className="flex justify-between border-b border-light-outline-variant/60 py-1">
                                    <span>{cfg.label}:</span>
                                    <span className="text-light-on-surface font-bold">{cfg.delay} min</span>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="flex justify-end pt-3 border-t border-light-outline-variant gap-2">
                        <button
                            type="button"
                            onClick={() => setIsEditModalOpen(false)}
                            className="px-4 py-2 rounded-lg border border-light-outline-variant bg-light-surface text-light-on-surface hover:bg-light-surface-container font-label text-label-sm transition-colors"
                        >
                            Cancelar
                        </button>
                        <button
                            type="button"
                            onClick={handleSaveSchedule}
                            disabled={actionLoading === editingPost?.id}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0037B0] hover:bg-[#1D4ED8] text-white font-label text-label-sm transition-colors disabled:opacity-50"
                        >
                            {actionLoading === editingPost?.id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                            <span>Salvar Horário</span>
                        </button>
                    </div>
                </div>
            </Modal>
        </div>
    );
}
