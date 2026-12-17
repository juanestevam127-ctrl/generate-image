"use client";

import { useRef } from "react";
import { Client, ColumnDefinition } from "@/lib/store-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Trash, Plus, Upload, Image as ImageIcon, Edit, X, Copy, CheckSquare } from "lucide-react";
import { cn } from "@/lib/utils";

interface DynamicTableProps {
    client: Client;
    columnsOverride?: ColumnDefinition[];
    data: Record<string, any>[];
    onChange: (newData: Record<string, any>[]) => void;
    onImageUpload: (rowIndex: number, colId: string, files: File[]) => void;
    onEditImage: (rowIndex: number, colId: string, imageUrl: string, imageIndex: number) => void;
    onRemoveImage: (rowIndex: number, colId: string, imageIndex: number) => void;
}

export function DynamicTable({ client, columnsOverride, data, onChange, onImageUpload, onEditImage, onRemoveImage }: DynamicTableProps) {
    const activeColumns = columnsOverride || client.columns;

    const handleCellChange = (rowIndex: number, colId: string, value: any) => {
        const newData = [...data];
        newData[rowIndex] = { ...newData[rowIndex], [colId]: value };
        onChange(newData);
    };

    const addRow = () => {
        const newRow: Record<string, any> = { _id: crypto.randomUUID() };
        activeColumns.forEach(col => newRow[col.id] = "");
        onChange([...data, newRow]);
    };

    const removeRow = (index: number) => {
        if (data.length > 1) {
            onChange(data.filter((_, idx) => idx !== index));
        } else {
            // Clear instead of remove if only 1
            const newRow: Record<string, any> = { _id: crypto.randomUUID() };
            activeColumns.forEach(col => newRow[col.id] = "");
            onChange([newRow]);
        }
    };

    const cloneRow = (index: number) => {
        const rowToClone = data[index];
        const clonedRow = { ...rowToClone, _id: crypto.randomUUID() };
        const newData = [...data];
        newData.splice(index + 1, 0, clonedRow);
        onChange(newData);
    };

    // Helper for file input references
    const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

    return (
        <div className="flex flex-col gap-gutter-md animate-in fade-in duration-300">
            <section className="bg-light-surface border border-light-outline-variant rounded-md overflow-hidden shadow-xs">
                <div className="overflow-x-auto pb-2">
                    <table className="w-full text-sm text-left border-collapse">
                        <thead>
                            <tr className="bg-light-surface-container-low border-b border-light-outline-variant">
                                <th className="px-gutter-md py-gutter-md font-label text-label-sm text-light-on-surface-variant uppercase w-12 text-center">#</th>
                                {activeColumns.map((col) => (
                                    <th key={col.id} className="px-gutter-md py-gutter-md font-label text-label-sm text-light-on-surface-variant uppercase min-w-[150px]">
                                        <div className="flex items-center gap-1.5">
                                            {col.type === "image" ? <ImageIcon size={14} className="text-light-primary shrink-0" /> : <TypeIcon />}
                                            <span>{col.name}</span>
                                        </div>
                                    </th>
                                ))}
                                <th className="px-gutter-md py-gutter-md font-label text-label-sm text-light-on-surface-variant uppercase text-center w-20">Ações</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-light-outline-variant">
                            {data.length === 0 ? (
                                <tr>
                                    <td colSpan={activeColumns.length + 2} className="px-gutter-lg py-gutter-xl text-center">
                                        <div className="flex flex-col items-center justify-center gap-gutter-sm">
                                            <div className="w-11 h-11 rounded-full bg-light-primary-soft text-light-primary flex items-center justify-center">
                                                <Plus className="w-5 h-5" />
                                            </div>
                                            <p className="font-title text-title-md text-light-on-surface">Nenhuma linha adicionada ainda</p>
                                            <p className="font-body text-body-md text-light-on-surface-variant">
                                                Clique em &quot;+ Adicionar Linha&quot; abaixo para preencher os veículos e liberar a geração de artes.
                                            </p>
                                        </div>
                                    </td>
                                </tr>
                            ) : (
                                data.map((row, rowIndex) => (
                                    <tr key={row._id || rowIndex} className="hover:bg-light-surface-container-low transition-colors group">
                                        <td className="px-gutter-md py-gutter-sm text-center font-mono text-mono-sm text-light-on-surface-variant">
                                            {rowIndex + 1}
                                        </td>
                                        {activeColumns.map((col) => (
                                            <td key={col.id} className="px-gutter-md py-gutter-sm">
                                                {col.type === "text" ? (
                                                    <input
                                                        type="text"
                                                        value={row[col.id] || ""}
                                                        onChange={(e) => handleCellChange(rowIndex, col.id, e.target.value)}
                                                        className="w-full h-9 rounded border border-light-outline-variant bg-light-surface px-gutter-sm font-body text-body-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-1 focus:ring-light-primary outline-none transition-all"
                                                        placeholder="Digite..."
                                                    />
                                                ) : col.type === "checkbox" ? (
                                                    <div className="flex flex-wrap gap-2 py-1">
                                                        {col.options?.map((option) => {
                                                            const isChecked = (row[col.id] || "").split(", ").includes(option);
                                                            return (
                                                                <label key={option} className="flex items-center gap-1.5 cursor-pointer group/cb select-none">
                                                                    <div
                                                                        className={cn(
                                                                            "w-4 h-4 rounded border flex items-center justify-center transition-all",
                                                                            isChecked
                                                                                ? "bg-[#0037B0] border-[#0037B0]"
                                                                                : "border-light-outline bg-light-surface group-hover/cb:border-light-primary"
                                                                        )}
                                                                        onClick={() => {
                                                                            const currentValues = (row[col.id] || "").split(", ").filter((v: string) => v !== "");
                                                                            let newValues;
                                                                            if (isChecked) {
                                                                                newValues = currentValues.filter((v: string) => v !== option);
                                                                            } else {
                                                                                newValues = [...currentValues, option];
                                                                            }
                                                                            handleCellChange(rowIndex, col.id, newValues.join(", "));
                                                                        }}
                                                                    >
                                                                        {isChecked && <X size={10} className="text-white" />}
                                                                    </div>
                                                                    <span className={cn("text-xs font-medium transition-colors", isChecked ? "text-light-primary font-semibold" : "text-light-on-surface-variant group-hover/cb:text-light-on-surface")}>
                                                                        {option}
                                                                    </span>
                                                                </label>
                                                            );
                                                        })}
                                                        {!col.options?.length && <span className="text-[11px] text-light-on-surface-variant italic">Sem opções</span>}
                                                    </div>
                                                ) : (
                                                    <div className="min-w-[130px]">
                                                        {(() => {
                                                            const imageUrl = row[col.id];

                                                            if (typeof imageUrl === 'string' && imageUrl) {
                                                                return (
                                                                    <div className="relative group/image h-11 w-11">
                                                                        <div className="h-11 w-11 rounded overflow-hidden border-2 border-light-primary bg-light-surface-container">
                                                                            <img src={imageUrl} alt="Preview" className="h-full w-full object-cover" />
                                                                        </div>
                                                                        {/* Actions Overlay */}
                                                                        <div className="absolute -right-5 -top-3 hidden group-hover/image:flex gap-0.5 bg-light-surface rounded p-0.5 z-10 border border-light-outline-variant shadow-md">
                                                                            <button
                                                                                type="button"
                                                                                className="h-6 w-6 rounded flex items-center justify-center text-light-primary hover:bg-light-primary-soft"
                                                                                onClick={() => onEditImage(rowIndex, col.id, imageUrl, 0)}
                                                                                title="Editar"
                                                                            >
                                                                                <Edit size={12} />
                                                                            </button>
                                                                            <button
                                                                                type="button"
                                                                                className="h-6 w-6 rounded flex items-center justify-center text-light-error hover:bg-light-error-container"
                                                                                onClick={() => onRemoveImage(rowIndex, col.id, 0)}
                                                                                title="Remover"
                                                                            >
                                                                                <X size={12} />
                                                                            </button>
                                                                        </div>
                                                                    </div>
                                                                );
                                                            }

                                                            if (Array.isArray(imageUrl) && imageUrl.length > 0) {
                                                                return (
                                                                    <div className="flex gap-1.5 overflow-x-auto max-w-[210px] p-1.5 bg-light-surface-container-low rounded-md border border-light-outline-variant custom-scrollbar">
                                                                        {imageUrl.map((img, idx) => (
                                                                            <div
                                                                                key={idx}
                                                                                className="relative group/selimage h-10 w-10 cursor-pointer border-2 border-light-outline-variant hover:border-light-primary rounded flex-shrink-0 transition-all overflow-hidden bg-light-surface-dim"
                                                                                onClick={() => {
                                                                                    handleCellChange(rowIndex, col.id, img);
                                                                                    onEditImage(rowIndex, col.id, img, 0);
                                                                                }}
                                                                                title="Clique para selecionar esta imagem"
                                                                            >
                                                                                <img src={img} className="h-full w-full object-cover" />
                                                                                <div className="absolute inset-0 bg-light-primary/0 group-hover/selimage:bg-light-primary/25 transition-all" />
                                                                            </div>
                                                                        ))}
                                                                        <button
                                                                            type="button"
                                                                            className="h-10 w-10 flex-shrink-0 border-2 border-dashed border-light-outline-variant rounded flex flex-col items-center justify-center cursor-pointer hover:border-light-primary hover:bg-light-primary-soft text-light-primary transition-all"
                                                                            onClick={() => fileInputRefs.current[`${rowIndex}-${col.id}`]?.click()}
                                                                            title="Fazer upload de outra imagem"
                                                                        >
                                                                            <Upload size={13} />
                                                                        </button>
                                                                        <input
                                                                            type="file"
                                                                            className="hidden"
                                                                            accept="image/*"
                                                                            ref={el => { fileInputRefs.current[`${rowIndex}-${col.id}`] = el }}
                                                                            onChange={(e) => {
                                                                                if (e.target.files && e.target.files.length > 0) {
                                                                                    onImageUpload(rowIndex, col.id, Array.from(e.target.files));
                                                                                    e.target.value = "";
                                                                                }
                                                                            }}
                                                                        />
                                                                    </div>
                                                                );
                                                            }

                                                            return (
                                                                <div className="relative">
                                                                    <input
                                                                        type="file"
                                                                        className="hidden"
                                                                        accept="image/*"
                                                                        ref={el => { fileInputRefs.current[`${rowIndex}-${col.id}`] = el }}
                                                                        onChange={(e) => {
                                                                            if (e.target.files && e.target.files.length > 0) {
                                                                                onImageUpload(rowIndex, col.id, Array.from(e.target.files));
                                                                                e.target.value = "";
                                                                            }
                                                                        }}
                                                                    />
                                                                    <button
                                                                        type="button"
                                                                        className="h-9 w-full inline-flex items-center justify-center gap-1.5 rounded border border-dashed border-light-outline-variant bg-light-surface-container-low text-light-primary hover:border-light-primary hover:bg-light-primary-soft px-2.5 font-label text-label-sm transition-colors"
                                                                        onClick={() => fileInputRefs.current[`${rowIndex}-${col.id}`]?.click()}
                                                                    >
                                                                        <Upload size={14} />
                                                                        <span>Selecionar foto</span>
                                                                    </button>
                                                                </div>
                                                            );
                                                        })()}
                                                    </div>
                                                )}
                                            </td>
                                        ))}
                                        <td className="px-gutter-md py-gutter-sm">
                                            <div className="flex items-center justify-center gap-1">
                                                <button
                                                    type="button"
                                                    className="p-1.5 rounded text-light-on-surface-variant hover:text-light-primary hover:bg-light-primary-soft transition-colors"
                                                    onClick={() => cloneRow(rowIndex)}
                                                    title="Duplicar linha"
                                                >
                                                    <Copy size={14} />
                                                </button>
                                                <button
                                                    type="button"
                                                    className="p-1.5 rounded text-light-error hover:bg-light-error-container transition-colors"
                                                    onClick={() => removeRow(rowIndex)}
                                                    title="Remover linha"
                                                >
                                                    <Trash size={14} />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </section>

            <button
                type="button"
                onClick={addRow}
                className="w-full bg-light-surface border border-dashed border-light-outline-variant hover:border-light-primary hover:bg-light-primary-soft text-light-on-surface hover:text-light-primary rounded-md py-gutter-md px-gutter-lg flex items-center justify-center gap-gutter-xs font-label text-label-lg transition-colors duration-state-change"
            >
                <Plus size={16} />
                <span>Adicionar Linha</span>
            </button>
        </div>
    );
}

function TypeIcon() {
    return (
        <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-light-primary shrink-0"><polyline points="4 7 4 4 20 4 20 7" /><line x1="9" x2="15" y1="20" y2="20" /><line x1="12" x2="12" y1="4" y2="20" /></svg>
    );
}
