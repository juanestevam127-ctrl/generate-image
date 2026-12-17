"use client";

import React, { useState, useEffect } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Loader2, Save, Server } from "lucide-react";
import { supabase } from "@/lib/supabase";

export function GeneralConfig() {
    const [isLoading, setIsLoading] = useState(false);
    const [formData, setFormData] = useState({
        servidor_url: "",
        bucket_nome: "",
        pasta_nome: "",
        secret_access_key: "",
        access_key_id: ""
    });

    useEffect(() => {
        async function loadConfig() {
            const { data } = await supabase.from('configuracoes_gerais').select('*').limit(1);
            if (data && data.length > 0) {
                setFormData({
                    servidor_url: data[0].servidor_url || "",
                    bucket_nome: data[0].bucket_nome || "",
                    pasta_nome: data[0].pasta_nome || "",
                    secret_access_key: data[0].secret_access_key || "",
                    access_key_id: data[0].access_key_id || ""
                });
            }
        }
        loadConfig();
    }, []);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setFormData(prev => ({ ...prev, [e.target.name]: e.target.value }));
    };

    const handleSave = async () => {
        setIsLoading(true);
        try {
            const { updateConfiguracoesGeraisAction } = await import("@/app/actions/clients");
            const res = await updateConfiguracoesGeraisAction(formData);
            if (!res.success) throw new Error(res.error);
            alert("Configurações salvas com sucesso!");
        } catch (error: any) {
            alert("Erro ao salvar: " + error.message);
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <section className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg space-y-6 shadow-xs animate-in fade-in duration-300">
            <div className="flex items-center gap-3 pb-gutter-md border-b border-light-outline-variant">
                <div className="w-10 h-10 rounded-md bg-light-primary-soft text-light-primary flex items-center justify-center shrink-0">
                    <Server className="w-5 h-5" />
                </div>
                <div>
                    <h2 className="font-headline text-headline-md text-light-on-surface">
                        Integração do Servidor (Webhooks e Storage)
                    </h2>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                        Os dados abaixo serão anexados automaticamente na raiz do payload de todos os webhooks disparados.
                    </p>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                <div className="space-y-1.5 col-span-1 md:col-span-2">
                    <label className="font-label text-label-sm uppercase text-light-on-surface-variant">URL do Servidor (servidor_url)</label>
                    <input
                        name="servidor_url"
                        value={formData.servidor_url}
                        onChange={handleChange}
                        placeholder="ex: https://meu-servidor.com/upload"
                        className="w-full h-10 rounded border border-light-outline-variant bg-light-surface-container-low px-3 text-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-1 focus:ring-light-primary outline-none"
                    />
                </div>
                <div className="space-y-1.5">
                    <label className="font-label text-label-sm uppercase text-light-on-surface-variant">Nome do Bucket (bucket_nome)</label>
                    <input
                        name="bucket_nome"
                        value={formData.bucket_nome}
                        onChange={handleChange}
                        placeholder="ex: meus-assets"
                        className="w-full h-10 rounded border border-light-outline-variant bg-light-surface-container-low px-3 text-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-1 focus:ring-light-primary outline-none"
                    />
                </div>
                <div className="space-y-1.5">
                    <label className="font-label text-label-sm uppercase text-light-on-surface-variant">Nome da Pasta (pasta_nome)</label>
                    <input
                        name="pasta_nome"
                        value={formData.pasta_nome}
                        onChange={handleChange}
                        placeholder="ex: uploads/2026"
                        className="w-full h-10 rounded border border-light-outline-variant bg-light-surface-container-low px-3 text-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-1 focus:ring-light-primary outline-none"
                    />
                </div>
                <div className="space-y-1.5">
                    <label className="font-label text-label-sm uppercase text-light-on-surface-variant">Access Key ID</label>
                    <input
                        name="access_key_id"
                        type="text"
                        value={formData.access_key_id}
                        onChange={handleChange}
                        placeholder="Access Key ID"
                        className="w-full h-10 rounded border border-light-outline-variant bg-light-surface-container-low px-3 text-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-1 focus:ring-light-primary outline-none"
                    />
                </div>
                <div className="space-y-1.5">
                    <label className="font-label text-label-sm uppercase text-light-on-surface-variant">Secret Access Key</label>
                    <input
                        name="secret_access_key"
                        type="password"
                        value={formData.secret_access_key}
                        onChange={handleChange}
                        placeholder="Secret Access Key"
                        className="w-full h-10 rounded border border-light-outline-variant bg-light-surface-container-low px-3 text-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:border-light-primary focus:ring-1 focus:ring-light-primary outline-none"
                    />
                </div>
            </div>

            <div className="pt-gutter-md border-t border-light-outline-variant flex justify-end">
                <button
                    type="button"
                    onClick={handleSave}
                    disabled={isLoading}
                    className="inline-flex items-center justify-center gap-2 px-gutter-lg py-2.5 rounded bg-[#0037B0] hover:bg-[#1D4ED8] text-white font-label text-label-lg transition-colors disabled:opacity-50"
                >
                    {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                    <span>Salvar Configurações</span>
                </button>
            </div>
        </section>
    );
}
