"use client";

import { useState, useRef } from "react";
import Cropper, { ReactCropperElement } from "react-cropper";
import "cropperjs/dist/cropper.css"; // Essential styles

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Check, X, Expand, Lock, Unlock, Loader2 } from "lucide-react";
import { getProxiedUrl } from "@/lib/imageProxy";

interface ImageEditorProps {
    isOpen: boolean;
    onClose: () => void;
    imageUrl: string | null;
    onSave: (processedImage: string) => void;
    isSaving?: boolean;
}

export function ImageEditor({ isOpen, onClose, imageUrl, onSave, isSaving = false }: ImageEditorProps) {
    const cropperRef = useRef<ReactCropperElement>(null);

    // State
    // Default UNLOCKED (free movement) to match user manual crop expectation
    const [outputSize, setOutputSize] = useState({ w: 1080, h: 1080 });
    const [lockedRatio, setLockedRatio] = useState(false);

    const onCrop = () => {
        // We could update inputs here, but we let user drive output size via inputs
    };
    const handleSave = () => {
        const cropper = cropperRef.current?.cropper;
        if (cropper) {
            const canvas = cropper.getCroppedCanvas({
                width: outputSize.w,
                height: outputSize.h,
                imageSmoothingEnabled: true,
                imageSmoothingQuality: 'high',
            });

            if (canvas) {
                onSave(canvas.toDataURL("image/png"));
            }
        }
    };

    const handleDimensionChange = (dim: 'w' | 'h', val: number) => {
        const newSize = { ...outputSize, [dim]: val };
        setOutputSize(newSize);

        const cropper = cropperRef.current?.cropper;
        if (cropper && lockedRatio) {
            cropper.setAspectRatio(newSize.w / newSize.h);
        }
    };

    const toggleLock = () => {
        setLockedRatio(!lockedRatio);
        const cropper = cropperRef.current?.cropper;
        if (cropper) {
            // If unlocking, set ratio to NaN (free)
            // If locking, set ratio to current W/H
            cropper.setAspectRatio(!lockedRatio ? outputSize.w / outputSize.h : NaN);
        }
    }

    const setPreset = (w: number, h: number) => {
        setOutputSize({ w, h });
        setLockedRatio(true);
        const cropper = cropperRef.current?.cropper;
        if (cropper) {
            cropper.setAspectRatio(w / h);
            // Also reset the crop box make it visible
            cropper.setData({ width: cropper.getCanvasData().naturalWidth * 0.8 });
        }
    };

    return (
        <Modal isOpen={isOpen} onClose={onClose} title="Editor de Imagem (Recorte Manual)" className="w-[95vw] h-[90vh] max-w-[1600px] flex flex-col p-6 overflow-hidden">
            <div className="flex-1 flex flex-col lg:flex-row gap-6 min-h-0 pt-2 h-full">

                {/* Workspace (Cropper) - Takes remaining space, but constrained to avoid squash */}
                <div className="flex-1 bg-black/80 rounded-xl overflow-hidden border border-white/10 flex items-center justify-center relative shadow-inner min-h-0 min-w-0">
                    {!imageUrl ? (
                        <p className="text-gray-500">Carregando...</p>
                    ) : (
                        <Cropper
                            src={getProxiedUrl(imageUrl!)}
                            style={{ height: "100%", width: "100%" }}
                            // Cropper.js Options
                            initialAspectRatio={NaN} // START FREE
                            aspectRatio={NaN}        // START FREE
                            guides={true}
                            viewMode={1}
                            dragMode="move"
                            responsive={true}
                            autoCropArea={0.8}
                            checkOrientation={false}
                            crossOrigin="anonymous"
                            ref={cropperRef}
                            crop={onCrop}
                            background={false}
                            className="cropper-custom-theme"
                        />
                    )}
                    {/* Overlay hint */}
                    <div className="absolute top-4 left-4 z-50 bg-black/50 px-3 py-1 rounded text-xs text-white/70 backdrop-blur pointer-events-none">
                        Modo Livre: Arraste bordas independentes
                    </div>
                </div>

                {/* Sidebar Controls - Fixed width 320px to prevent squashing */}
                <div className="w-full lg:w-80 shrink-0 flex flex-col gap-5 overflow-y-auto pr-1">

                    {/* Output Dimensions Panel */}
                    <div className="bg-light-surface-container-low p-5 rounded-xl border border-light-outline-variant flex flex-col gap-4">
                        <div className="flex items-center justify-between">
                            <h3 className="font-title text-title-md text-light-on-surface flex items-center gap-2">
                                <Expand size={18} className="text-light-primary" />
                                Saída (px)
                            </h3>
                            <button
                                type="button"
                                className="h-9 w-9 rounded-lg border border-light-outline-variant bg-light-surface text-light-on-surface-variant hover:text-light-primary hover:bg-light-primary-soft flex items-center justify-center transition-colors"
                                onClick={toggleLock}
                                title={lockedRatio ? "Desbloquear Proporção" : "Bloquear Proporção"}
                            >
                                {lockedRatio ? <Lock size={16} /> : <Unlock size={16} />}
                            </button>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <div className="space-y-1">
                                <label className="text-[10px] font-bold text-light-on-surface-variant uppercase tracking-wider pl-1">Largura</label>
                                <input
                                    type="number"
                                    value={outputSize.w}
                                    onChange={(e) => handleDimensionChange('w', Number(e.target.value))}
                                    className="w-full rounded border border-light-outline-variant bg-light-surface h-10 font-mono text-center focus:border-light-primary focus:ring-1 focus:ring-light-primary outline-none transition-all font-medium text-light-on-surface px-2"
                                />
                            </div>
                            <div className="space-y-1">
                                <label className="text-[10px] font-bold text-light-on-surface-variant uppercase tracking-wider pl-1">Altura</label>
                                <input
                                    type="number"
                                    value={outputSize.h}
                                    onChange={(e) => handleDimensionChange('h', Number(e.target.value))}
                                    className="w-full rounded border border-light-outline-variant bg-light-surface h-10 font-mono text-center focus:border-light-primary focus:ring-1 focus:ring-light-primary outline-none transition-all font-medium text-light-on-surface px-2"
                                />
                            </div>
                        </div>
                    </div>

                    {/* Presets Grid */}
                    <div className="bg-light-surface-container-low p-5 rounded-xl border border-light-outline-variant flex flex-col gap-3">
                        <h3 className="font-label text-label-sm text-light-on-surface">Formatos Prontos</h3>
                        <div className="grid grid-cols-2 gap-2.5">
                            <button type="button" className="h-10 px-3 rounded-lg border border-light-outline-variant bg-light-surface text-light-on-surface hover:border-light-primary hover:bg-light-primary-soft hover:text-light-primary text-xs font-medium inline-flex items-center justify-start transition-colors" onClick={() => setPreset(1080, 1080)}>
                                <div className="mr-2 h-3 w-3 border border-current rounded-sm bg-current/15" />
                                Square (1:1)
                            </button>
                            <button type="button" className="h-10 px-3 rounded-lg border border-light-outline-variant bg-light-surface text-light-on-surface hover:border-light-primary hover:bg-light-primary-soft hover:text-light-primary text-xs font-medium inline-flex items-center justify-start transition-colors" onClick={() => setPreset(1080, 1350)}>
                                <div className="mr-2 h-3.5 w-3 border border-current rounded-sm bg-current/15" />
                                Portrait (4:5)
                            </button>
                            <button type="button" className="h-10 px-3 rounded-lg border border-light-outline-variant bg-light-surface text-light-on-surface hover:border-light-primary hover:bg-light-primary-soft hover:text-light-primary text-xs font-medium inline-flex items-center justify-start transition-colors" onClick={() => setPreset(1080, 1920)}>
                                <div className="mr-2 h-4 w-2.5 border border-current rounded-sm bg-current/15" />
                                Stories (9:16)
                            </button>
                            <button type="button" className="h-10 px-3 rounded-lg border border-light-outline-variant bg-light-surface text-light-on-surface hover:border-light-primary hover:bg-light-primary-soft hover:text-light-primary text-xs font-medium inline-flex items-center justify-start transition-colors" onClick={() => setPreset(1920, 1080)}>
                                <div className="mr-2 h-2.5 w-4 border border-current rounded-sm bg-current/15" />
                                Landscape
                            </button>
                        </div>
                    </div>

                    {/* Actions Footer */}
                    <div className="mt-auto flex flex-col gap-2.5 pt-2">
                        <button
                            type="button"
                            className="w-full bg-[#0037B0] hover:bg-[#1D4ED8] text-white font-bold py-3.5 px-4 rounded-lg inline-flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
                            onClick={handleSave}
                            disabled={isSaving}
                        >
                            {isSaving ? (
                                <>
                                    <Loader2 className="h-5 w-5 animate-spin" />
                                    <span>Salvando...</span>
                                </>
                            ) : (
                                <>
                                    <Check className="h-5 w-5" />
                                    <span>Confirmar &amp; Salvar</span>
                                </>
                            )}
                        </button>
                        <button
                            type="button"
                            className="w-full py-2.5 px-4 rounded-lg border border-light-outline-variant bg-light-surface text-light-on-surface-variant hover:text-light-on-surface hover:bg-light-surface-container font-label text-label-sm transition-colors"
                            onClick={onClose}
                        >
                            Cancelar
                        </button>
                    </div>

                </div>
            </div>
        </Modal>
    );
}
