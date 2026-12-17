"use client";

import React from "react";
import { History, X, AlertCircle, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

interface HistoryModalProps {
    isOpen: boolean;
    onClose: () => void;
    title: string;
    isLoading: boolean;
    veiculo: any;
}

export function VehicleHistoryModal({
    isOpen,
    onClose,
    title,
    isLoading,
    veiculo
}: HistoryModalProps) {
    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <div className="bg-light-surface border border-light-outline-variant rounded-xl p-6 max-w-xl w-full max-h-[85vh] flex flex-col shadow-2xl animate-in fade-in zoom-in-95 duration-200">
                <div className="flex justify-between items-start pb-4 border-b border-light-outline-variant mb-4">
                    <div>
                        <div className="flex items-center gap-2">
                            <History className="w-5 h-5 text-warning" />
                            <h2 className="font-headline text-headline-md text-light-on-surface">Histórico do Veículo</h2>
                        </div>
                        <p className="text-xs text-light-on-surface-variant mt-1 line-clamp-1">{title}</p>
                    </div>
                    <button type="button" onClick={onClose} className="text-light-on-surface-variant hover:text-light-on-surface p-1 rounded hover:bg-light-surface-container">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto pr-1 space-y-4">
                    {isLoading ? (
                        <div className="flex flex-col items-center justify-center py-12 text-light-primary">
                            <Loader2 className="w-8 h-8 animate-spin mb-3" />
                            <p className="text-sm text-light-on-surface-variant">Consultando histórico do veículo...</p>
                        </div>
                    ) : !veiculo ? (
                        <div className="text-center py-12 text-light-on-surface-variant space-y-2">
                            <AlertCircle className="w-8 h-8 mx-auto text-light-outline" />
                            <p className="text-sm">Veículo não encontrado no banco de dados local.</p>
                        </div>
                    ) : (!veiculo.historico || !Array.isArray(veiculo.historico) || veiculo.historico.length === 0) ? (
                        <div className="text-center py-12 text-light-on-surface-variant space-y-2">
                            <History className="w-8 h-8 mx-auto text-light-outline" />
                            <p className="text-sm text-light-on-surface font-medium">Nenhum evento registrado ainda.</p>
                            <p className="text-xs text-light-on-surface-variant">
                                Criado em: {veiculo.createdAt ? new Date(veiculo.createdAt).toLocaleString('pt-BR') : 'Data não informada'}
                            </p>
                            <p className="text-xs text-light-on-surface-variant">
                                Status de Artes: {veiculo.design_state ? "Possui artes geradas" : "Nenhuma arte gerada ainda"}
                            </p>
                        </div>
                    ) : (
                        <div className="relative pl-6 space-y-5 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-light-outline-variant">
                            {veiculo.historico.slice().reverse().map((item: any, idx: number) => {
                                const badgeConfig = (() => {
                                    switch (item.acao) {
                                        case "CRIADO_MANUAL":
                                            return { bg: "bg-light-primary-soft text-light-on-primary-soft border-light-secondary-container", dot: "bg-light-primary", label: "Criação Manual" };
                                        case "CRIADO_ESTOQUE":
                                        case "CRIADO_ESTOQUE_API":
                                            return { bg: "bg-success-container text-on-success-container border-emerald-300", dot: "bg-success", label: "Estoque API" };
                                        case "IMPORTADO_TABELA":
                                            return { bg: "bg-indigo-50 text-indigo-800 border-indigo-200", dot: "bg-indigo-600", label: "Importado p/ Tabela" };
                                        case "GERADO_IMAGEM":
                                            return { bg: "bg-purple-50 text-purple-800 border-purple-200", dot: "bg-purple-600", label: "Artes Geradas" };
                                        case "REFEITO_IMAGEM":
                                            return { bg: "bg-warning-container text-on-warning-container border-amber-300", dot: "bg-warning", label: "Arte Refeita" };
                                        case "EDITADO_DADOS":
                                            return { bg: "bg-sky-50 text-sky-800 border-sky-200", dot: "bg-sky-600", label: "Dados Editados" };
                                        default:
                                            return { bg: "bg-light-surface-container text-light-on-surface-variant border-light-outline-variant", dot: "bg-light-outline", label: item.acao || "Ação" };
                                    }
                                })();

                                const dateStr = item.data ? new Date(item.data).toLocaleString('pt-BR') : 'Agora';

                                return (
                                    <div key={idx} className="relative group">
                                        <div className={`absolute -left-[19px] top-1.5 w-3 h-3 rounded-full border-2 border-light-surface ${badgeConfig.dot}`} />
                                        <div className="bg-light-surface-container-low border border-light-outline-variant rounded-lg p-3.5 space-y-1.5">
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <span className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${badgeConfig.bg}`}>
                                                    {badgeConfig.label}
                                                </span>
                                                <span className="text-[11px] text-light-on-surface-variant font-mono">
                                                    {dateStr}
                                                </span>
                                            </div>
                                            <h4 className="text-sm font-semibold text-light-on-surface">{item.titulo}</h4>

                                            {item.metadata?.alteracoes && Array.isArray(item.metadata.alteracoes) && item.metadata.alteracoes.length > 0 ? (
                                                <div className="mt-2 space-y-1.5 bg-light-surface p-2.5 rounded border border-light-outline-variant text-xs">
                                                    <div className="text-[10px] font-bold uppercase tracking-wider text-light-primary mb-1">
                                                        Campos modificados:
                                                    </div>
                                                    {item.metadata.alteracoes.map((alt: any, aIdx: number) => (
                                                        <div key={aIdx} className="grid grid-cols-1 sm:grid-cols-3 gap-1 py-1 border-b border-light-outline-variant/60 last:border-0 font-mono text-[11px]">
                                                            <span className="text-light-on-surface-variant font-sans font-medium">{alt.campo}:</span>
                                                            <span className="text-light-error line-through truncate" title={alt.anterior}>{alt.anterior}</span>
                                                            <span className="text-on-success-container font-bold truncate" title={alt.novo}>➔ {alt.novo}</span>
                                                        </div>
                                                    ))}
                                                </div>
                                            ) : item.metadata?.campos && Array.isArray(item.metadata.campos) && item.metadata.campos.length > 0 ? (
                                                <div className="mt-2 space-y-1 bg-light-surface p-2.5 rounded border border-light-outline-variant text-xs">
                                                    <div className="text-[10px] font-bold uppercase tracking-wider text-light-primary mb-1 flex items-center justify-between">
                                                        <span>Dados inseridos / preenchidos:</span>
                                                        {item.metadata.totalLinhas && (
                                                            <span className="text-light-on-surface-variant font-normal">Tabela: {item.metadata.totalLinhas} linha(s)</span>
                                                        )}
                                                    </div>
                                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1 text-[11px] pt-1">
                                                        {item.metadata.campos.map((c: any, cIdx: number) => (
                                                            <div key={cIdx} className="flex items-baseline justify-between gap-1 py-0.5 border-b border-light-outline-variant/50">
                                                                <span className="text-light-on-surface-variant truncate">{c.campo}:</span>
                                                                <span className="text-light-on-surface font-medium truncate max-w-[150px]" title={c.valor}>{c.valor}</span>
                                                            </div>
                                                        ))}
                                                    </div>
                                                </div>
                                            ) : item.detalhes ? (
                                                <p className="text-xs text-light-on-surface-variant whitespace-pre-wrap">{item.detalhes}</p>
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
                        onClick={onClose}
                        className="px-4 py-2 rounded-lg border border-light-outline-variant bg-light-surface text-light-on-surface hover:bg-light-surface-container font-label text-label-sm transition-colors"
                    >
                        Fechar
                    </button>
                </div>
            </div>
        </div>
    );
}
