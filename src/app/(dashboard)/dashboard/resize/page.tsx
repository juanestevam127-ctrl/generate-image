"use client";

import { useState, useRef } from "react";
import { Upload, X, Send, Loader2, Download, Maximize, AlertCircle, CheckCircle, Sparkles } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { uploadFile } from "@/lib/supabase";
import { useStore } from "@/lib/store-context";

interface UploadedImage {
    id: string;
    file: File;
    preview: string;
    supabaseUrl?: string;
    status: "pending" | "uploading" | "uploaded" | "error";
}

interface ProcessedImage {
    originalUrl: string;
    processedUrl: string; // The URL returned by the webhook (resize result)
    fileName: string;
}

export default function ResizePage() {
    const { clients } = useStore();
    const [selectedClientId, setSelectedClientId] = useState<string>("");
    const [images, setImages] = useState<UploadedImage[]>([]);
    const [isProcessing, setIsProcessing] = useState(false);
    const [processedImages, setProcessedImages] = useState<ProcessedImage[]>([]);
    const [statusMessage, setStatusMessage] = useState("");
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files) {
            const newImages: UploadedImage[] = Array.from(e.target.files).map(file => ({
                id: crypto.randomUUID(),
                file,
                preview: URL.createObjectURL(file), // Local preview
                status: "pending"
            }));
            setImages(prev => [...prev, ...newImages]);
        }
    };

    const removeImage = (id: string) => {
        setImages(prev => prev.filter(img => img.id !== id));
    };

    // 1. Upload to Supabase — usa uploadFile direto do cliente
    const uploadToSupabase = async (image: UploadedImage): Promise<string | null> => {
        try {
            return await uploadFile(image.file, 'temp-files');
        } catch (error) {
            console.error("Upload error via supabase client:", error);
            return null;
        }
    };

    const handleProcessImages = async () => {
        if (!selectedClientId) {
            setErrorMessage("Por favor, selecione um cliente.");
            return;
        }
        if (images.length === 0) return;

        const selectedClient = clients.find(c => c.id === selectedClientId);
        if (!selectedClient) {
            setErrorMessage("Cliente inválido.");
            return;
        }

        setIsProcessing(true);
        setStatusMessage("Enviando imagens para a nuvem...");
        setErrorMessage(null);
        setProcessedImages([]); // Reset previous results

        try {
            // Step 1: Upload all pending images to Supabase
            const uploadedUrls: string[] = [];
            const failedUploads: string[] = [];

            // Update status to uploading
            setImages(prev => prev.map(img => ({ ...img, status: "uploading" })));

            for (const img of images) {
                if (img.status === "uploaded" && img.supabaseUrl) {
                    uploadedUrls.push(img.supabaseUrl);
                    continue;
                }

                const url = await uploadToSupabase(img);
                if (url) {
                    uploadedUrls.push(url);
                    setImages(prev => prev.map(i => i.id === img.id ? { ...i, status: "uploaded", supabaseUrl: url } : i));
                } else {
                    failedUploads.push(img.file.name);
                    setImages(prev => prev.map(i => i.id === img.id ? { ...i, status: "error" } : i));
                }
            }

            if (uploadedUrls.length === 0) {
                throw new Error("Falha ao fazer upload das imagens.");
            }

            // Step 2: Send to N8N Webhook
            setStatusMessage("Processando com IA (Aguardando Webhook)...");

            const webhookUrl = "https://wordpress-n8n-webhook.5rqumh.easypanel.host/webhook/imagens-ia";

            // Generate a unique Request ID to prevent webhook response mixups on concurrency
            const currentRequestId = `req-${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;

            const proxyResponse = await fetch("/api/proxy-webhook", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    url: webhookUrl,
                    payload: {
                        images: uploadedUrls, // Sending the array of URLs
                        client: selectedClient.name,
                        prompt: selectedClient.prompt || "",
                        timestamp: new Date().toISOString(),
                        request_id: currentRequestId
                    }
                })
            });

            if (!proxyResponse.ok) {
                throw new Error(`Erro na API: ${proxyResponse.statusText}`);
            }

            // Step 3: Handle Response
            const resultData = await proxyResponse.json();
            console.log("Webhook Result:", resultData);

            // Validar se a resposta pertence a esta sessão/request
            // Se o n8n retornar um array ou objeto, tentamos extrair o ID de requisição
            let receivedRequestId: string | null = null;

            if (Array.isArray(resultData)) {
                // Se for um array (estrutura n8n comum), procuramos o ID em algum dos itens ou metadados
                const firstObj = resultData.find(item => item && typeof item === 'object' && (item.request_id || item.requestId));
                if (firstObj) {
                    receivedRequestId = firstObj.request_id || firstObj.requestId;
                }
            } else if (resultData && typeof resultData === 'object') {
                receivedRequestId = resultData.request_id || resultData.requestId;
                if (resultData.data && typeof resultData.data === 'object' && !receivedRequestId) {
                    receivedRequestId = resultData.data.request_id || resultData.data.requestId;
                }
            }

            // Se o n8n nos enviou um request_id e ele é diferente da nossa requisição atual, barramos
            if (receivedRequestId && receivedRequestId !== currentRequestId) {
                console.warn(`[Corte de Conflito] ID enviado: ${currentRequestId} | ID recebido: ${receivedRequestId}`);
                throw new Error("Conflito de requisições paralelas detectado. As imagens retornadas pertencem a outra operação. Por favor, tente processar novamente.");
            }

            // Adapting to possible response formats
            let resultUrls: string[] = [];
            if (Array.isArray(resultData)) {
                // Check if it's an array of objects with 'imagem' property (n8n structure)
                const firstItem = resultData[0];
                if (firstItem && typeof firstItem === 'object' && 'imagem' in firstItem) {
                    resultUrls = resultData.map((item: any) => item.imagem);
                } else {
                    // Fallback: mixed or plain strings
                    resultUrls = resultData.map((item: any) => typeof item === 'string' ? item : item.url || item.image || item.output || item.imagem);
                }
            } else if (resultData.images && Array.isArray(resultData.images)) {
                resultUrls = resultData.images;
            } else if (resultData.output && Array.isArray(resultData.output)) {
                resultUrls = resultData.output;
            } else {
                // Fallback: maybe just one image or unknown structure?
                console.warn("Unknown response structure, trying to parse...");
                // If the user says "Needs to be available for download", we must show what came back.
                // Let's trust the array check.
            }

            // Map results to display
            const mappedResults = resultUrls.map((url, idx) => ({
                originalUrl: uploadedUrls[idx] || "", // Best effort mapping
                processedUrl: url,
                fileName: `resized-image-${idx + 1}.png`
            }));

            setProcessedImages(mappedResults);
            setStatusMessage("Concluído!");

        } catch (error) {
            console.error("Processing error:", error);
            setStatusMessage(`Erro: ${(error as Error).message}`);
            // Do not disable processing state immediately if we want to show the error in the loading screen? 
            // Better: Allow user to retry.
            // Let's rely on a separate error state to show the alert in the input screen.
            setErrorMessage((error as Error).message);
        } finally {
            setIsProcessing(false);
        }
    };

    const downloadImage = async (url: string, name: string) => {
        try {
            const response = await fetch(url);
            const blob = await response.blob();
            const blobUrl = window.URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = blobUrl;
            link.download = name;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            window.URL.revokeObjectURL(blobUrl);
        } catch (error) {
            console.error("Download failed:", error);
            window.open(url, '_blank'); // Fallback
        }
    };

    const downloadAll = async () => {
        // Sequential download to avoid browser blocking
        for (const img of processedImages) {
            await downloadImage(img.processedUrl, img.fileName);
            await new Promise(r => setTimeout(r, 500)); // Small delay
        }
    };

    return (
        <div className="flex flex-col gap-gutter-lg pb-16 animate-in fade-in duration-300">
            {/* Page Header */}
            <header className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg flex flex-wrap items-center justify-between gap-gutter-md">
                <div className="flex items-center gap-gutter-md">
                    <div className="w-11 h-11 rounded-md bg-light-primary-soft text-light-primary flex items-center justify-center shrink-0">
                        <Maximize className="w-5 h-5" />
                    </div>
                    <div className="flex flex-col gap-gutter-xs">
                        <h1 className="font-headline text-headline-lg text-light-on-surface">
                            Redimensionar com IA
                        </h1>
                        <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
                            Faça upload de múltiplas imagens, processe com IA e baixe os resultados.
                        </p>
                    </div>
                </div>

                <button
                    type="button"
                    onClick={handleProcessImages}
                    disabled={isProcessing || !selectedClientId || images.length === 0}
                    className="inline-flex items-center justify-center gap-gutter-sm px-gutter-md py-gutter-sm rounded-lg bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-lg transition-colors duration-state-change ease-state-change disabled:opacity-50"
                >
                    {isProcessing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                    <span>{isProcessing ? "Processando..." : "Processar com IA"}</span>
                </button>
            </header>

            {/* Main Content: Cliente + Upload em largura total */}
            <section aria-label="Configuração e envio de imagens" className="flex flex-col gap-gutter-md">
                    {/* Cliente Card */}
                    <div className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm">
                        <label htmlFor="select-cliente-ia" className="flex flex-col gap-gutter-xs">
                            <span className="font-label text-label-lg text-light-on-surface">Selecione o Cliente</span>
                            <span className="font-body text-body-sm text-light-on-surface-variant">
                                As dimensões e marca d&apos;água seguem o padrão cadastrado para a loja.
                            </span>
                        </label>
                        <select
                            id="select-cliente-ia"
                            value={selectedClientId}
                            onChange={(e) => setSelectedClientId(e.target.value)}
                            className="w-full max-w-md px-gutter-md py-gutter-sm rounded-lg bg-light-surface-container-low border border-light-outline-variant text-body-md text-light-on-surface focus:border-light-primary focus:ring-1 focus:ring-light-primary outline-none cursor-pointer"
                        >
                            <option value="">Selecione um cliente para começar...</option>
                            {[...clients]
                                .filter(client => client.clienteAtivo !== false)
                                .sort((a, b) => a.name.localeCompare(b.name))
                                .map(client => (
                                    <option key={client.id} value={client.id}>
                                        {client.name}
                                    </option>
                                ))}
                        </select>
                        {selectedClientId && (
                            <p className="mt-1 text-body-sm text-light-primary font-medium flex items-center gap-1.5 animate-in fade-in">
                                <Sparkles className="w-3.5 h-3.5" />
                                Prompt configurado: {clients.find(c => c.id === selectedClientId)?.prompt ? "Sim" : "Não (Usará padrão)"}
                            </p>
                        )}
                    </div>

                    {errorMessage && (
                        <div className="bg-light-error-container border border-light-error/30 p-4 rounded-md flex items-center text-light-on-error-container">
                            <AlertCircle className="w-5 h-5 mr-3 shrink-0" />
                            <p className="text-body-sm flex-1">{errorMessage}</p>
                            <button
                                type="button"
                                onClick={() => setErrorMessage(null)}
                                className="p-1 rounded hover:bg-light-error/10"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>
                    )}

                    {/* Upload Dropzone */}
                    {processedImages.length === 0 && !isProcessing && (
                        <div className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg">
                            <div
                                onClick={() => fileInputRef.current?.click()}
                                onDragOver={(e) => e.preventDefault()}
                                onDrop={(e) => {
                                    e.preventDefault();
                                    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                                        const newImages: UploadedImage[] = Array.from(e.dataTransfer.files).map(file => ({
                                            id: crypto.randomUUID(),
                                            file,
                                            preview: URL.createObjectURL(file),
                                            status: "pending"
                                        }));
                                        setImages(prev => [...prev, ...newImages]);
                                    }
                                }}
                                className="cursor-pointer rounded-md border-2 border-dashed border-light-primary bg-light-primary-soft p-gutter-xl min-h-[280px] flex flex-col items-center justify-center text-center gap-gutter-md hover:bg-light-surface-container transition-colors duration-state-change"
                            >
                                <div className="w-14 h-14 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center shadow-sm">
                                    <Upload className="w-6 h-6" />
                                </div>
                                <div className="flex flex-col gap-gutter-xs max-w-md">
                                    <span className="font-title text-title-md text-light-on-surface">
                                        Clique para fazer Upload
                                    </span>
                                    <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
                                        Arraste e solte ou clique para selecionar suas imagens (JPG, PNG). Múltiplos arquivos permitidos.
                                    </p>
                                </div>
                                <div className="flex items-center gap-gutter-sm">
                                    <span className="px-gutter-sm py-gutter-xs rounded-full bg-light-surface border border-light-outline-variant font-mono text-mono-sm text-light-on-surface-variant">JPG</span>
                                    <span className="px-gutter-sm py-gutter-xs rounded-full bg-light-surface border border-light-outline-variant font-mono text-mono-sm text-light-on-surface-variant">PNG</span>
                                    <span className="px-gutter-sm py-gutter-xs rounded-full bg-light-surface border border-light-outline-variant font-mono text-mono-sm text-light-on-surface-variant">Lote múltiplo</span>
                                </div>
                                <input
                                    type="file"
                                    multiple
                                    accept="image/*"
                                    className="hidden"
                                    ref={fileInputRef}
                                    onChange={handleFileSelect}
                                />
                            </div>
                        </div>
                    )}

                    {/* Preview Gallery - Input */}
                    {images.length > 0 && processedImages.length === 0 && !isProcessing && (
                        <div className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg space-y-4">
                            <div className="flex justify-between items-center">
                                <h3 className="font-title text-title-md text-light-on-surface">
                                    Imagens Selecionadas ({images.length})
                                </h3>
                                <button
                                    type="button"
                                    onClick={() => setImages([])}
                                    className="text-body-sm font-label text-light-error hover:underline"
                                >
                                    Limpar Tudo
                                </button>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                                {images.map((img) => (
                                    <div key={img.id} className="relative group aspect-square rounded-lg overflow-hidden border border-light-outline-variant bg-light-surface-container">
                                        <img src={img.preview} alt="preview" className="w-full h-full object-cover" />
                                        <div className="absolute inset-0 bg-slate-900/50 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                            <Button variant="destructive" size="icon" onClick={() => removeImage(img.id)}>
                                                <X className="w-4 h-4" />
                                            </Button>
                                        </div>
                                        {img.status === 'uploading' && (
                                            <div className="absolute inset-0 bg-slate-900/50 flex items-center justify-center z-10">
                                                <Loader2 className="w-7 h-7 text-white animate-spin" />
                                            </div>
                                        )}
                                    </div>
                                ))}
                                <div
                                    className="aspect-square rounded-lg border-2 border-dashed border-light-outline-variant flex flex-col items-center justify-center gap-1 cursor-pointer hover:border-light-primary hover:bg-light-primary-soft transition-colors text-light-on-surface-variant hover:text-light-primary"
                                    onClick={() => fileInputRef.current?.click()}
                                >
                                    <Upload className="w-5 h-5" />
                                    <span className="font-label text-[11px]">Adicionar</span>
                                </div>
                            </div>

                            <div className="flex justify-end pt-3 border-t border-light-outline-variant">
                                <button
                                    type="button"
                                    onClick={handleProcessImages}
                                    className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-lg bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-lg transition-colors"
                                >
                                    <span>Enviar Imagens ({images.length})</span>
                                    <Send className="w-4 h-4" />
                                </button>
                            </div>
                        </div>
                    )}

                    {/* Processing State */}
                    {isProcessing && (
                        <div className="bg-light-surface border border-light-outline-variant rounded-md flex flex-col items-center justify-center py-20 space-y-6 animate-in fade-in duration-300">
                            <div className="relative">
                                <div className="w-20 h-20 rounded-full border-4 border-light-primary-soft border-t-light-primary animate-spin" />
                                <div className="absolute inset-0 flex items-center justify-center">
                                    <Sparkles className="w-7 h-7 text-light-primary animate-pulse" />
                                </div>
                            </div>
                            <div className="text-center space-y-1.5">
                                <h3 className="font-headline text-headline-md text-light-on-surface">Processando Imagens...</h3>
                                <p className="text-body-md text-light-on-surface-variant">{statusMessage}</p>
                            </div>
                        </div>
                    )}

                    {/* Results Area */}
                    {processedImages.length > 0 && (
                        <div className="space-y-4 animate-in fade-in duration-300">
                            <div className="flex flex-wrap justify-between items-center gap-3 bg-success-container p-4 rounded-md border border-success/30">
                                <div className="flex items-center gap-3">
                                    <CheckCircle className="w-6 h-6 text-on-success-container shrink-0" />
                                    <div>
                                        <h3 className="font-title text-title-md text-on-success-container">Processamento Concluído!</h3>
                                        <p className="text-body-sm text-on-success-container/80">
                                            Suas imagens foram redimensionadas com sucesso.
                                        </p>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={downloadAll}
                                    className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-light-primary text-light-on-primary hover:bg-light-primary-container font-label text-label-sm transition-colors"
                                >
                                    <Download className="w-4 h-4" />
                                    <span>Baixar Todas</span>
                                </button>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                                {processedImages.map((img, idx) => (
                                    <div key={idx} className="bg-light-surface border border-light-outline-variant rounded-md overflow-hidden">
                                        <div className="aspect-video relative bg-light-surface-container">
                                            <img src={img.processedUrl} alt="Processed" className="w-full h-full object-contain" />
                                        </div>
                                        <div className="p-3.5 flex items-center justify-between border-t border-light-outline-variant">
                                            <span className="font-mono text-mono-sm text-light-on-surface-variant truncate max-w-[180px]">
                                                {img.fileName}
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => downloadImage(img.processedUrl, img.fileName)}
                                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-light-primary-soft text-light-on-primary-soft hover:bg-light-secondary-container font-label text-label-sm transition-colors"
                                            >
                                                <Download className="w-3.5 h-3.5" />
                                                <span>Baixar</span>
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>

                            <div className="flex justify-center pt-4">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setProcessedImages([]);
                                        setImages([]);
                                        setStatusMessage("");
                                    }}
                                    className="px-4 py-2 rounded-lg border border-light-outline-variant bg-light-surface text-light-on-surface hover:bg-light-surface-container font-label text-label-sm transition-colors"
                                >
                                    Processar Novas Imagens
                                </button>
                            </div>
                        </div>
                    )}
                </section>
        </div>
    );
}
