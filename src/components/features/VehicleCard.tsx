import { getProxiedUrl } from "@/lib/imageProxy";
import React, { useState } from 'react';
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Download, ImageIcon, ChevronLeft, ChevronRight, Plus, DownloadCloud, Loader2, Clock } from "lucide-react";

export function VehicleCard({ 
    vehicle, 
    onAdd,
    onViewHistory 
}: { 
    vehicle: any; 
    onAdd: (v: any) => void;
    onViewHistory?: (v: any) => void;
}) {
    const [currentImageIndex, setCurrentImageIndex] = useState(0);
    const [isHovered, setIsHovered] = useState(false);
    const [isDownloading, setIsDownloading] = useState(false);
    
    const fotos = vehicle.fotos && Array.isArray(vehicle.fotos) ? vehicle.fotos : [];
    const thumbnail = fotos.length > 0 ? fotos[currentImageIndex] : null;

    const getFieldVal = (dados: any, keywords: string[]) => {
        if (!dados) return null;
        let key = Object.keys(dados).find(k => keywords.some(kw => k.toLowerCase() === kw.toLowerCase() || k.toLowerCase().startsWith(kw.toLowerCase())));
        if (key) return dados[key];
        
        key = Object.keys(dados).find(k => keywords.some(kw => {
            const regex = new RegExp(`\\b${kw}\\b`, 'i');
            return regex.test(k);
        }));
        return key ? dados[key] : null;
    };

    const titulo = getFieldVal(vehicle.dados, ['nome', 'carro', 'titulo', 'modelo']) 
        || (vehicle.dados && Object.values(vehicle.dados)[0]) 
        || "Veículo Sem Nome";

    const detalhes = [
        getFieldVal(vehicle.dados, ['cor']),
        getFieldVal(vehicle.dados, ['ano']),
        getFieldVal(vehicle.dados, ['pre', 'valor'])
    ].filter(Boolean).join(" - ");

    const handleDownloadAll = async (e: React.MouseEvent) => {
        e.stopPropagation();
        if (!fotos || fotos.length === 0) return;
        
        setIsDownloading(true);
        try {
            for (let i = 0; i < fotos.length; i++) {
                const url = fotos[i];
                // Try fetching through proxy if it's external, otherwise direct
                // Force proxy for downloading to bypass strict R2 CORS
                const proxyUrl = `/api/proxy-image?url=${encodeURIComponent(url)}`;
                
                const res = await fetch(proxyUrl);
                const blob = await res.blob();
                const blobUrl = URL.createObjectURL(blob);
                
                const a = document.createElement("a");
                a.href = blobUrl;
                const ext = url.split('.').pop()?.split('?')[0] || "jpg";
                const safeTitle = (titulo as string).replace(/[^a-z0-9]/gi, '_').toLowerCase();
                a.download = `${safeTitle}_foto_${i + 1}.${ext}`;
                document.body.appendChild(a);
                a.click();
                document.body.removeChild(a);
                URL.revokeObjectURL(blobUrl);
                
                await new Promise(r => setTimeout(r, 400));
            }
        } catch (error) {
            console.error("Download failed", error);
            alert("Erro ao baixar as imagens. Tente novamente.");
        } finally {
            setIsDownloading(false);
        }
    };

    return (
        <article className="bg-light-surface border border-light-outline-variant rounded-md overflow-hidden shadow-xs flex flex-col group">
            <div
                className="relative aspect-video bg-light-surface-dim flex items-center justify-center overflow-hidden"
                onMouseEnter={() => setIsHovered(true)}
                onMouseLeave={() => setIsHovered(false)}
            >
                {thumbnail ? (
                    <img
                        src={thumbnail}
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                        alt="Preview"
                    />
                ) : (
                    <div className="text-light-on-surface-variant flex flex-col items-center">
                        <ImageIcon size={24} className="mb-2 opacity-60" />
                        <span className="text-xs">Sem imagem</span>
                    </div>
                )}

                {isHovered && fotos.length > 1 && (
                    <div className="absolute inset-0 flex items-center justify-between px-2 bg-black/15">
                        <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); setCurrentImageIndex(p => p > 0 ? p - 1 : fotos.length - 1); }}
                            className="bg-navy-rail/75 p-1.5 rounded-full text-white hover:bg-navy-rail transition"
                        >
                            <ChevronLeft size={18} />
                        </button>
                        <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); setCurrentImageIndex(p => p < fotos.length - 1 ? p + 1 : 0); }}
                            className="bg-navy-rail/75 p-1.5 rounded-full text-white hover:bg-navy-rail transition"
                        >
                            <ChevronRight size={18} />
                        </button>
                    </div>
                )}

                {fotos.length > 1 && (
                    <span className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded bg-navy-rail text-white font-mono text-mono-sm">
                        {currentImageIndex + 1} / {fotos.length}
                    </span>
                )}

                <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5 z-10">
                    {onViewHistory && (
                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                onViewHistory(vehicle);
                            }}
                            className="bg-light-surface/95 hover:bg-light-surface text-warning p-1.5 rounded shadow-sm border border-light-outline-variant transition"
                            title="Ver Histórico / Logs do Veículo"
                        >
                            <Clock size={13} />
                        </button>
                    )}
                    <span className="bg-[#0037B0] text-white text-[10px] font-bold px-2.5 py-1 rounded-full shadow-sm">
                        NOVO VEÍCULO
                    </span>
                </div>
            </div>

            <div className="p-gutter-md flex-1 flex flex-col gap-gutter-sm">
                <div className="flex flex-col gap-gutter-xs">
                    <h3 className="font-title text-title-md text-light-on-surface truncate uppercase" title={titulo as string}>
                        {titulo as string}
                    </h3>
                    <p className="font-body text-body-sm text-light-on-surface-variant line-clamp-2">
                        {detalhes || "Detalhes não informados"}
                    </p>
                </div>
                <div className="mt-auto pt-gutter-sm border-t border-light-outline-variant flex flex-col gap-gutter-xs">
                    <button
                        type="button"
                        onClick={() => onAdd(vehicle)}
                        className="w-full inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded bg-[#0037B0] hover:bg-[#1D4ED8] text-white font-label text-label-lg transition-colors duration-state-change"
                    >
                        <Plus className="w-4 h-4" />
                        <span>Preencher na Tabela</span>
                    </button>
                    <button
                        type="button"
                        onClick={handleDownloadAll}
                        disabled={isDownloading || fotos.length === 0}
                        className="w-full inline-flex items-center justify-center gap-gutter-xs px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface text-light-on-surface hover:bg-light-surface-container font-label text-label-lg transition-colors duration-state-change disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {isDownloading ? <Loader2 className="w-4 h-4 animate-spin text-light-primary" /> : <DownloadCloud className="w-4 h-4 text-light-primary" />}
                        <span>{isDownloading ? "Baixando..." : `Baixar Fotos (${fotos.length})`}</span>
                    </button>
                </div>
            </div>
        </article>
    );
}
