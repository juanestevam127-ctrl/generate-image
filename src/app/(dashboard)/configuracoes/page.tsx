"use client";

import { useState } from "react";
import { useStore } from "@/lib/store-context";
import { hasPermission } from "@/lib/permissions";
import { ClientManager } from "@/components/features/ClientManager";
import { UserManager } from "@/components/features/UserManager";
import { GeneralConfig } from "@/components/features/GeneralConfig";
import { Settings, Users, Building2, Server, ShieldAlert } from "lucide-react";

type ConfigTab = "clientes" | "usuarios" | "servidor";

export default function ConfiguracoesPage() {
    const { user, clients, registeredUsers } = useStore();
    const [activeTab, setActiveTab] = useState<ConfigTab>("clientes");

    if (!user || !hasPermission(user, "configuracoes")) {
        return (
            <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-4">
                <ShieldAlert className="w-16 h-16 text-light-error mb-4" />
                <h1 className="font-headline text-headline-lg text-light-on-surface mb-2">Acesso Restrito</h1>
                <p className="text-light-on-surface-variant max-w-md text-body-md">
                    Você não possui permissão para acessar as Configurações Gerais. Solicite liberação a um administrador.
                </p>
            </div>
        );
    }

    const activeClientsCount = clients.filter((c) => c.clienteAtivo !== false).length;

    return (
        <div className="flex flex-col gap-gutter-lg pb-20 animate-in fade-in duration-300">
            {/* Page Header + Sub-tabs (V1: Comando Azul Claro) */}
            <header className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-gutter-md">
                    <div className="flex items-center gap-gutter-md">
                        <div className="w-11 h-11 rounded-md bg-light-primary-soft text-light-primary flex items-center justify-center shrink-0">
                            <Settings className="w-5 h-5" />
                        </div>
                        <div className="flex flex-col gap-gutter-xs">
                            <h1 className="font-headline text-headline-lg text-light-on-surface">
                                Configurações Gerais
                            </h1>
                            <p className="font-body text-body-md text-light-on-surface-variant text-pretty">
                                Gerencie clientes, layouts, usuários, permissões de acesso e integrações do servidor.
                            </p>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-gutter-xs">
                        <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-light-primary-soft text-light-on-primary-soft border border-light-secondary-container font-label text-label-sm">
                            <span className="w-2 h-2 rounded-full bg-light-primary" aria-hidden="true" />
                            <span>{activeClientsCount} clientes ativos</span>
                        </span>
                        <span className="inline-flex items-center gap-gutter-xs px-gutter-sm py-gutter-xs rounded-full bg-light-surface-container text-light-on-surface border border-light-outline-variant font-label text-label-sm">
                            <span>{registeredUsers.length} usuário(s)</span>
                        </span>
                    </div>
                </div>

                {/* Sub-navigation Tabs */}
                <nav aria-label="Abas de Configurações Gerais" className="flex flex-wrap items-center gap-gutter-xs pt-gutter-sm border-t border-light-outline-variant">
                    <button
                        type="button"
                        onClick={() => setActiveTab("clientes")}
                        className={`inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded font-label text-label-lg transition-colors duration-state-change ${
                            activeTab === "clientes"
                                ? "bg-[#0037B0] text-white shadow-xs"
                                : "text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface"
                        }`}
                    >
                        <Building2 className="w-4 h-4" />
                        <span>Clientes &amp; Layouts</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveTab("usuarios")}
                        className={`inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded font-label text-label-lg transition-colors duration-state-change ${
                            activeTab === "usuarios"
                                ? "bg-[#0037B0] text-white shadow-xs"
                                : "text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface"
                        }`}
                    >
                        <Users className="w-4 h-4" />
                        <span>Usuários &amp; Permissões</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => setActiveTab("servidor")}
                        className={`inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded font-label text-label-lg transition-colors duration-state-change ${
                            activeTab === "servidor"
                                ? "bg-[#0037B0] text-white shadow-xs"
                                : "text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface"
                        }`}
                    >
                        <Server className="w-4 h-4" />
                        <span>Servidor &amp; Webhooks</span>
                    </button>
                </nav>
            </header>

            {/* Tab Content */}
            <div>
                {activeTab === "clientes" && <ClientManager />}
                {activeTab === "usuarios" && <UserManager />}
                {activeTab === "servidor" && <GeneralConfig />}
            </div>
        </div>
    );
}
