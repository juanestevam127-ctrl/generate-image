"use client";

import React from "react";
import { X, Layers, RefreshCw, Sparkles, Pencil, Clock, User as UserIcon, LayoutTemplate } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { DesignVersion } from "@/lib/designState";

interface RefazerVersionModalProps {
    isOpen: boolean;
    onClose: () => void;
    vehicleTitle: string;
    versions: DesignVersion[];
    onSelectVersion: (version: DesignVersion) => void;
}

export function RefazerVersionModal({
    isOpen,
    onClose,
    vehicleTitle,
    versions,
    onSelectVersion,
}: RefazerVersionModalProps) {
    if (!isOpen) return null;

    const orderedDesc = [...versions].reverse();

    const getOriginBadge = (origem: DesignVersion["origem"]) => {
        switch (origem) {
            case "GERADO_IMAGEM":
                return {
                    label: "Geração",
                    cls: "bg-purple-500/20 text-purple-300 border-purple-500/30",
                    icon: <Sparkles className="w-3 h-3" />,
                };
            case "REFEITO_IMAGEM":
                return {
                    label: "Arte Refeita",
                    cls: "bg-amber-500/20 text-amber-300 border-amber-500/30",
                    icon: <RefreshCw className="w-3 h-3" />,
                };
            case "EDITADO_DADOS":
                return {
                    label: "Dados Editados",
                    cls: "bg-cyan-500/20 text-cyan-300 border-cyan-500/30",
                    icon: <Pencil className="w-3 h-3" />,
                };
            default:
                return {
                    label: "Versão Anterior",
                    cls: "bg-zinc-700/60 text-zinc-300 border-zinc-600/60",
                    icon: <Clock className="w-3 h-3" />,
                };
        }
    };

    return (
        <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <div className="bg-zinc-900 border border-white/10 rounded-xl p-6 max-w-2xl w-full max-h-[88vh] flex flex-col shadow-2xl animate-in fade-in zoom-in-95 duration-200">
                <div className="flex justify-between items-start pb-4 border-b border-white/10 mb-4">
                    <div>
                        <div className="flex items-center gap-2">
                            <RefreshCw className="w-5 h-5 text-emerald-400" />
                            <h2 className="text-lg font-bold text-white">Escolher Versão para Refazer</h2>
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300 border border-indigo-500/30">
                                {versions.length} {versions.length === 1 ? "versão" : "versões"}
                            </span>
                        </div>
                        <p className="text-xs text-gray-400 mt-1 line-clamp-1">{vehicleTitle}</p>
                    </div>
                    <button onClick={onClose} className="text-gray-400 hover:text-white p-1">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <p className="text-xs text-gray-400 mb-3">
                    Selecione qual versão deseja carregar na tabela de Operação. Todas as linhas, imagens e valores da versão escolhida serão restaurados exatamente como foram salvos.
                </p>

                <div className="flex-1 overflow-y-auto pr-1 space-y-3">
                    {orderedDesc.map((ver, idx) => {
                        const isLatest = idx === 0;
                        const badge = getOriginBadge(ver.origem);
                        const dateStr = ver.createdAt
                            ? new Date(ver.createdAt).toLocaleString("pt-BR")
                            : "Data não informada";
                        const resumoEntries = Object.entries(ver.resumoDados || {}).slice(0, 8);

                        return (
                            <div
                                key={ver.id}
                                className={`rounded-xl border p-4 transition-all ${
                                    isLatest
                                        ? "bg-indigo-950/30 border-indigo-500/40 hover:border-indigo-400/60"
                                        : "bg-zinc-800/50 border-white/10 hover:border-white/25"
                                }`}
                            >
                                <div className="flex flex-col sm:flex-row sm:items-start gap-3">
                                    {ver.thumbnail && (
                                        <div className="w-16 h-16 rounded-lg overflow-hidden border border-white/10 bg-black/50 shrink-0">
                                            <img
                                                src={ver.thumbnail}
                                                alt={`Versão ${ver.versionNumber}`}
                                                className="w-full h-full object-cover"
                                            />
                                        </div>
                                    )}

                                    <div className="flex-1 min-w-0 space-y-2">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            <span className="text-xs font-bold px-2 py-0.5 rounded bg-white/10 text-white">
                                                Versão {ver.versionNumber}
                                            </span>
                                            {isLatest && (
                                                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                                                    Mais Recente
                                                </span>
                                            )}
                                            <span
                                                className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded border ${badge.cls}`}
                                            >
                                                {badge.icon}
                                                {badge.label}
                                            </span>
                                            <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded bg-indigo-500/20 text-indigo-200 border border-indigo-500/30">
                                                <Layers className="w-3 h-3" />
                                                {ver.rowCount} {ver.rowCount === 1 ? "linha" : "linhas"}
                                            </span>
                                        </div>

                                        <div className="text-sm font-semibold text-white leading-snug">
                                            {ver.titulo}
                                        </div>

                                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-gray-400">
                                            <span className="inline-flex items-center gap-1">
                                                <Clock className="w-3 h-3" />
                                                {dateStr}
                                            </span>
                                            <span className="inline-flex items-center gap-1">
                                                <UserIcon className="w-3 h-3" />
                                                {ver.usuario}
                                            </span>
                                            {ver.layoutNome && (
                                                <span className="inline-flex items-center gap-1 text-indigo-300/90">
                                                    <LayoutTemplate className="w-3 h-3" />
                                                    {ver.layoutNome}
                                                </span>
                                            )}
                                        </div>

                                        {ver.alteracoes && ver.alteracoes.length > 0 && (
                                            <div className="bg-black/40 border border-cyan-500/20 rounded-lg p-2.5 space-y-1">
                                                <div className="text-[10px] font-bold uppercase tracking-wider text-cyan-400">
                                                    Alterações aplicadas nas {ver.rowCount}{" "}
                                                    {ver.rowCount === 1 ? "linha" : "linhas"}:
                                                </div>
                                                {ver.alteracoes.map((alt, aIdx) => (
                                                    <div
                                                        key={aIdx}
                                                        className="flex flex-wrap items-center gap-2 text-xs font-mono"
                                                    >
                                                        <span className="text-gray-300 font-sans font-medium">
                                                            {alt.campo}:
                                                        </span>
                                                        <span className="text-red-400/80 line-through">
                                                            {alt.anterior}
                                                        </span>
                                                        <span className="text-emerald-400 font-bold">
                                                            ➔ {alt.novo}
                                                        </span>
                                                    </div>
                                                ))}
                                            </div>
                                        )}

                                        {resumoEntries.length > 0 && (
                                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-3 gap-y-1 bg-black/30 rounded-lg p-2 border border-white/5 text-[11px]">
                                                {resumoEntries.map(([k, v]) => (
                                                    <div key={k} className="truncate" title={`${k}: ${v}`}>
                                                        <span className="text-gray-400">{k}: </span>
                                                        <span className="text-gray-100 font-medium">{v}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>

                                    <div className="sm:self-center shrink-0">
                                        <Button
                                            onClick={() => onSelectVersion(ver)}
                                            size="sm"
                                            className={
                                                isLatest
                                                    ? "w-full sm:w-auto bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold shadow-lg"
                                                    : "w-full sm:w-auto bg-white/10 hover:bg-white/20 text-white border border-white/15"
                                            }
                                        >
                                            <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
                                            Refazer
                                        </Button>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>

                <div className="pt-4 mt-4 border-t border-white/10 flex justify-end">
                    <Button variant="ghost" onClick={onClose} className="text-gray-300 hover:text-white">
                        Cancelar
                    </Button>
                </div>
            </div>
        </div>
    );
}
