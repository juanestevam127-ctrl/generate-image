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
    theme?: "dark" | "light";
}

export function RefazerVersionModal({
    isOpen,
    onClose,
    vehicleTitle,
    versions,
    onSelectVersion,
    theme = "dark",
}: RefazerVersionModalProps) {
    if (!isOpen) return null;

    const isLight = theme === "light";
    const orderedDesc = [...versions].reverse();

    const getOriginBadge = (origem: DesignVersion["origem"]) => {
        if (isLight) {
            switch (origem) {
                case "GERADO_IMAGEM":
                    return {
                        label: "Geração",
                        cls: "bg-purple-100 text-purple-800 border-purple-200",
                        icon: <Sparkles className="w-3 h-3" />,
                    };
                case "REFEITO_IMAGEM":
                    return {
                        label: "Arte Refeita",
                        cls: "bg-warning-container text-on-warning-container border-warning/30",
                        icon: <RefreshCw className="w-3 h-3" />,
                    };
                case "EDITADO_DADOS":
                    return {
                        label: "Dados Editados",
                        cls: "bg-cyan-100 text-cyan-800 border-cyan-200",
                        icon: <Pencil className="w-3 h-3" />,
                    };
                default:
                    return {
                        label: "Versão Anterior",
                        cls: "bg-light-surface-container text-light-on-surface-variant border-light-outline-variant",
                        icon: <Clock className="w-3 h-3" />,
                    };
            }
        }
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
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <div
                className={`rounded-xl p-6 max-w-2xl w-full max-h-[88vh] flex flex-col shadow-2xl animate-in fade-in zoom-in-95 duration-200 border ${
                    isLight
                        ? "bg-light-surface border-light-outline-variant text-light-on-surface"
                        : "bg-zinc-900 border-white/10 text-white"
                }`}
            >
                <div
                    className={`flex justify-between items-start pb-4 border-b mb-4 ${
                        isLight ? "border-light-outline-variant" : "border-white/10"
                    }`}
                >
                    <div>
                        <div className="flex items-center gap-2">
                            <RefreshCw className={`w-5 h-5 ${isLight ? "text-light-primary" : "text-emerald-400"}`} />
                            <h2 className={`text-lg font-headline font-bold ${isLight ? "text-light-on-surface" : "text-white"}`}>
                                Escolher Versão para Refazer
                            </h2>
                            <span
                                className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                                    isLight
                                        ? "bg-light-primary-soft text-light-on-primary-soft border-light-primary/20"
                                        : "bg-indigo-500/20 text-indigo-300 border-indigo-500/30"
                                }`}
                            >
                                {versions.length} {versions.length === 1 ? "versão" : "versões"}
                            </span>
                        </div>
                        <p className={`text-xs mt-1 line-clamp-1 ${isLight ? "text-light-on-surface-variant" : "text-gray-400"}`}>
                            {vehicleTitle}
                        </p>
                    </div>
                    <button
                        onClick={onClose}
                        className={`p-1 ${isLight ? "text-light-on-surface-variant hover:text-light-on-surface" : "text-gray-400 hover:text-white"}`}
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <p className={`text-xs mb-3 ${isLight ? "text-light-on-surface-variant" : "text-gray-400"}`}>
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
                                    isLight
                                        ? isLatest
                                            ? "bg-light-primary-soft/60 border-light-primary/50 hover:border-light-primary"
                                            : "bg-light-surface-container-low border-light-outline-variant hover:border-light-primary/50"
                                        : isLatest
                                        ? "bg-indigo-950/30 border-indigo-500/40 hover:border-indigo-400/60"
                                        : "bg-zinc-800/50 border-white/10 hover:border-white/25"
                                }`}
                            >
                                <div className="flex flex-col sm:flex-row sm:items-start gap-3">
                                    {ver.thumbnail && (
                                        <div
                                            className={`w-16 h-16 rounded-lg overflow-hidden border shrink-0 ${
                                                isLight ? "border-light-outline-variant bg-light-surface" : "border-white/10 bg-black/50"
                                            }`}
                                        >
                                            <img
                                                src={ver.thumbnail}
                                                alt={`Versão ${ver.versionNumber}`}
                                                className="w-full h-full object-cover"
                                            />
                                        </div>
                                    )}

                                    <div className="flex-1 min-w-0 space-y-2">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            <span
                                                className={`text-xs font-bold px-2 py-0.5 rounded ${
                                                    isLight ? "bg-navy-rail text-white" : "bg-white/10 text-white"
                                                }`}
                                            >
                                                Versão {ver.versionNumber}
                                            </span>
                                            {isLatest && (
                                                <span
                                                    className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded border ${
                                                        isLight
                                                            ? "bg-success-container text-on-success-container border-success/30"
                                                            : "bg-emerald-500/20 text-emerald-300 border-emerald-500/40"
                                                    }`}
                                                >
                                                    Mais Recente
                                                </span>
                                            )}
                                            <span
                                                className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded border ${badge.cls}`}
                                            >
                                                {badge.icon}
                                                {badge.label}
                                            </span>
                                            <span
                                                className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded border ${
                                                    isLight
                                                        ? "bg-light-primary-soft text-light-on-primary-soft border-light-primary/20"
                                                        : "bg-indigo-500/20 text-indigo-200 border-indigo-500/30"
                                                }`}
                                            >
                                                <Layers className="w-3 h-3" />
                                                {ver.rowCount} {ver.rowCount === 1 ? "linha" : "linhas"}
                                            </span>
                                        </div>

                                        <div className={`text-sm font-semibold leading-snug ${isLight ? "text-light-on-surface" : "text-white"}`}>
                                            {ver.titulo}
                                        </div>

                                        <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] ${isLight ? "text-light-on-surface-variant" : "text-gray-400"}`}>
                                            <span className="inline-flex items-center gap-1">
                                                <Clock className="w-3 h-3" />
                                                {dateStr}
                                            </span>
                                            <span className="inline-flex items-center gap-1">
                                                <UserIcon className="w-3 h-3" />
                                                {ver.usuario}
                                            </span>
                                            {ver.layoutNome && (
                                                <span className={`inline-flex items-center gap-1 ${isLight ? "text-light-primary font-medium" : "text-indigo-300/90"}`}>
                                                    <LayoutTemplate className="w-3 h-3" />
                                                    {ver.layoutNome}
                                                </span>
                                            )}
                                        </div>

                                        {ver.alteracoes && ver.alteracoes.length > 0 && (
                                            <div
                                                className={`border rounded-lg p-2.5 space-y-1 ${
                                                    isLight
                                                        ? "bg-light-surface border-light-outline-variant"
                                                        : "bg-black/40 border-cyan-500/20"
                                                }`}
                                            >
                                                <div className={`text-[10px] font-bold uppercase tracking-wider ${isLight ? "text-light-primary" : "text-cyan-400"}`}>
                                                    Alterações aplicadas nas {ver.rowCount} {ver.rowCount === 1 ? "linha" : "linhas"}:
                                                </div>
                                                {ver.alteracoes.map((alt, aIdx) => (
                                                    <div key={aIdx} className="flex flex-wrap items-center gap-2 text-xs font-mono">
                                                        <span className={`font-sans font-medium ${isLight ? "text-light-on-surface-variant" : "text-gray-300"}`}>
                                                            {alt.campo}:
                                                        </span>
                                                        <span className={`${isLight ? "text-light-error" : "text-red-400/80"} line-through`}>
                                                            {alt.anterior}
                                                        </span>
                                                        <span className={`${isLight ? "text-success" : "text-emerald-400"} font-bold`}>
                                                            ➔ {alt.novo}
                                                        </span>
                                                    </div>
                                                ))}
                                            </div>
                                        )}

                                        {resumoEntries.length > 0 && (
                                            <div
                                                className={`grid grid-cols-2 sm:grid-cols-3 gap-x-3 gap-y-1 rounded-lg p-2 border text-[11px] ${
                                                    isLight
                                                        ? "bg-light-surface border-light-outline-variant"
                                                        : "bg-black/30 border-white/5"
                                                }`}
                                            >
                                                {resumoEntries.map(([k, v]) => (
                                                    <div key={k} className="truncate" title={`${k}: ${v}`}>
                                                        <span className={isLight ? "text-light-on-surface-variant" : "text-gray-400"}>{k}: </span>
                                                        <span className={`font-medium ${isLight ? "text-light-on-surface" : "text-gray-100"}`}>{v}</span>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>

                                    <div className="sm:self-center shrink-0">
                                        <button
                                            type="button"
                                            onClick={() => onSelectVersion(ver)}
                                            className={
                                                isLight
                                                    ? isLatest
                                                        ? "inline-flex items-center justify-center w-full sm:w-auto px-4 py-2 rounded-lg bg-[#0037B0] hover:bg-[#1D4ED8] text-white font-label text-label-sm font-semibold shadow-sm transition-colors"
                                                        : "inline-flex items-center justify-center w-full sm:w-auto px-4 py-2 rounded-lg bg-light-primary-soft hover:bg-light-secondary-container text-light-on-primary-soft border border-light-primary/30 font-label text-label-sm font-semibold transition-colors"
                                                    : isLatest
                                                    ? "inline-flex items-center justify-center w-full sm:w-auto px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs shadow-lg transition-colors"
                                                    : "inline-flex items-center justify-center w-full sm:w-auto px-4 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white border border-white/15 font-medium text-xs transition-colors"
                                            }
                                        >
                                            <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
                                            <span>Refazer</span>
                                        </button>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>

                <div
                    className={`pt-4 mt-4 border-t flex justify-end ${
                        isLight ? "border-light-outline-variant" : "border-white/10"
                    }`}
                >
                    <button
                        type="button"
                        onClick={onClose}
                        className={
                            isLight
                                ? "px-4 py-2 rounded-lg border border-light-outline-variant bg-light-surface text-light-on-surface hover:bg-light-surface-container font-label text-label-sm transition-colors"
                                : "px-4 py-2 rounded-lg text-gray-300 hover:text-white hover:bg-white/10 text-sm font-medium transition-colors"
                        }
                    >
                        Cancelar
                    </button>
                </div>
            </div>
        </div>
    );
}
