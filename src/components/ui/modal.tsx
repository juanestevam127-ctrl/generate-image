"use client";

import { useEffect, useRef } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

interface ModalProps {
    isOpen: boolean;
    onClose: () => void;
    title: string;
    children: React.ReactNode;
    className?: string;
    theme?: "dark" | "light";
}

export function Modal({ isOpen, onClose, title, children, className, theme = "dark" }: ModalProps) {
    const overlayRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const handleEscape = (e: KeyboardEvent) => {
            if (e.key === "Escape") onClose();
        };
        if (isOpen) {
            document.addEventListener("keydown", handleEscape);
            document.body.style.overflow = "hidden";
        }
        return () => {
            document.removeEventListener("keydown", handleEscape);
            document.body.style.overflow = "unset";
        };
    }, [isOpen, onClose]);

    if (!isOpen) return null;

    const isLight = theme === "light";

    return (
        <div
            ref={overlayRef}
            onClick={(e) => e.target === overlayRef.current && onClose()}
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200 p-4"
        >
            <div
                className={cn(
                    "relative w-full max-h-[92vh] rounded-xl shadow-2xl flex flex-col animate-in zoom-in-95 duration-200",
                    isLight
                        ? "bg-light-surface border border-light-outline-variant text-light-on-surface"
                        : "bg-card border border-border text-foreground",
                    className
                )}
            >
                <div
                    className={cn(
                        "flex items-center justify-between px-6 pt-5 pb-4 shrink-0",
                        isLight && "border-b border-light-outline-variant"
                    )}
                >
                    <h2 className={cn("text-lg font-headline font-bold", isLight && "text-light-on-surface")}>
                        {title}
                    </h2>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Fechar modal"
                        className={cn(
                            "inline-flex items-center justify-center h-8 w-8 rounded-full transition-colors",
                            isLight
                                ? "text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface"
                                : "text-gray-400 hover:bg-white/10 hover:text-white"
                        )}
                    >
                        <X size={18} />
                    </button>
                </div>
                <div className="flex-1 p-6 min-h-0 overflow-y-auto">
                    {children}
                </div>
            </div>
        </div>
    );
}
