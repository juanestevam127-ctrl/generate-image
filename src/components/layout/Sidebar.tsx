"use client";

import { useRouter, usePathname } from "next/navigation";
import { useStore } from "@/lib/store-context";
import { hasPermission, PermissionKey } from "@/lib/permissions";
import {
    Database,
    Images,
    Car,
    LogOut,
    User as UserIcon,
    Maximize2,
    X,
    FilePlus2,
    Settings,
    ListChecks,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

interface SidebarProps {
    isMobile: boolean;
    isSidebarOpen: boolean;
    setIsSidebarOpen: (open: boolean) => void;
}

const BRAND_LOGO_URL = "https://cdn.artesdesignonline.com.br/temp-files/ado-logo-dark-BwPK4V9p.png";

const ALL_NAV_ITEMS: { label: string; href: string; icon: any; permission: PermissionKey }[] = [
    { label: "Gerenciar Imagens", href: "/dashboard", icon: Images, permission: "gerenciar_imagens" },
    { label: "Veículos", href: "/veiculos", icon: Car, permission: "veiculos" },
    { label: "Estoque Clientes", href: "/estoque", icon: Database, permission: "estoque" },
    { label: "Redimensionar com IA", href: "/dashboard/resize", icon: Maximize2, permission: "redimensionar" },
    { label: "Relatório - Stories (Qua, Sex e Dom)", href: "/controle-stories", icon: FilePlus2, permission: "relatorio_stories" },
    { label: "Relatório - Stories (Seg e Sáb)", href: "/relatorio-stories-seg-sab", icon: FilePlus2, permission: "relatorio_stories_seg_sab" },
    { label: "Relatório - Lista de Carros", href: "/lista-carros", icon: ListChecks, permission: "relatorio_lista_carros" },
    { label: "Configurações Gerais", href: "/configuracoes", icon: Settings, permission: "configuracoes" },
];

export function Sidebar({ isMobile, isSidebarOpen, setIsSidebarOpen }: SidebarProps) {
    const { user, logout } = useStore();
    const router = useRouter();
    const pathname = usePathname();

    if (!user) return null;

    const navItems = ALL_NAV_ITEMS.filter((item) => hasPermission(user, item.permission));

    return (
        <aside
            className={cn(
                "fixed top-0 left-0 z-40 h-screen w-64 transition-transform duration-300 ease-in-out border-r border-dark-outline-variant bg-navy-rail text-on-navy-rail shadow-2xl md:shadow-none flex flex-col justify-between p-gutter-md",
                !isSidebarOpen && "-translate-x-full md:translate-x-0"
            )}
        >
            <div className="flex flex-col gap-gutter-lg flex-1 overflow-y-auto">
                {/* Brand */}
                <div className="flex items-center justify-between px-gutter-xs py-gutter-xs">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <img
                            src={BRAND_LOGO_URL}
                            alt="Artes Auto Design Online"
                            className="w-10 h-10 rounded-md object-contain shrink-0"
                        />
                        <span className="font-title text-[15px] font-bold text-light-on-primary leading-tight">
                            Artes Auto Design Online
                        </span>
                    </div>
                    {/* Close Button (Mobile Only) */}
                    <Button
                        variant="ghost"
                        size="icon"
                        className="md:hidden text-on-navy-rail hover:text-white hover:bg-dark-surface-container shrink-0"
                        onClick={() => setIsSidebarOpen(false)}
                    >
                        <X size={20} />
                    </Button>
                </div>

                {/* Navigation */}
                <nav aria-label="Menu principal" className="flex flex-col gap-gutter-xs">
                    {navItems.map((item) => {
                        const isActive = pathname === item.href;
                        const Icon = item.icon;
                        return (
                            <a
                                key={item.label}
                                href={item.href}
                                title={item.label}
                                aria-current={isActive ? "page" : undefined}
                                onClick={() => isMobile && setIsSidebarOpen(false)}
                                className={cn(
                                    "flex items-center gap-2.5 px-3 py-2.5 rounded-lg font-label text-[13px] leading-snug font-semibold transition-colors duration-state-change ease-state-change",
                                    isActive
                                        ? "bg-navy-rail-active text-light-on-primary shadow-sm"
                                        : "text-on-navy-rail hover:bg-dark-surface-container hover:text-white"
                                )}
                            >
                                <Icon className="w-4 h-4 shrink-0" />
                                <span>{item.label}</span>
                            </a>
                        );
                    })}
                </nav>
            </div>

            {/* User Footer */}
            <div className="flex flex-col gap-gutter-sm pt-gutter-md border-t border-dark-outline-variant shrink-0">
                <div className="flex items-center gap-gutter-sm px-gutter-sm py-2 rounded-lg bg-dark-surface-container">
                    <div className="w-8 h-8 rounded-full bg-navy-rail-active text-light-on-primary flex items-center justify-center shrink-0">
                        <UserIcon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                        <p className="font-body text-body-sm text-light-on-primary truncate">
                            {user.email}
                        </p>
                        <p className="font-label text-label-sm text-dark-secondary capitalize">
                            {user.role}
                        </p>
                    </div>
                </div>
                <button
                    type="button"
                    onClick={() => {
                        logout();
                        router.push("/login");
                    }}
                    className="flex items-center justify-center gap-gutter-xs px-gutter-md py-2 rounded-lg text-on-navy-rail hover:bg-dark-surface-container hover:text-white font-label text-label-lg transition-colors duration-state-change ease-state-change"
                >
                    <LogOut className="w-4 h-4" />
                    <span>Sair</span>
                </button>
            </div>
        </aside>
    );
}
