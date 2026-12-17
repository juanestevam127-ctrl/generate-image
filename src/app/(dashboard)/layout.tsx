"use client";

import { useEffect, useState } from "react";
import { useRouter, usePathname } from "next/navigation";
import { useStore } from "@/lib/store-context";
import { Loader2, Menu, ShieldAlert } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Sidebar } from "@/components/layout/Sidebar";
import { hasPermission, getFirstAllowedRoute, PermissionKey } from "@/lib/permissions";

const V1_LIGHT_ROUTES = [
    "/dashboard",
    "/lista-carros",
    "/estoque",
    "/controle-stories",
    "/relatorio-stories-seg-sab",
    "/veiculos",
    "/dashboard/resize",
    "/configuracoes",
];

function getRequiredPermissionForPath(pathname: string | null): PermissionKey | null {
    if (!pathname) return null;
    if (pathname === "/dashboard/resize" || pathname.startsWith("/dashboard/resize/")) return "redimensionar";
    if (pathname === "/dashboard" || pathname.startsWith("/dashboard/")) return "gerenciar_imagens";
    if (pathname === "/veiculos" || pathname.startsWith("/veiculos/")) return "veiculos";
    if (pathname === "/estoque" || pathname.startsWith("/estoque/")) return "estoque";
    if (pathname === "/controle-stories" || pathname.startsWith("/controle-stories/")) return "relatorio_stories";
    if (pathname === "/relatorio-stories-seg-sab" || pathname.startsWith("/relatorio-stories-seg-sab/")) return "relatorio_stories_seg_sab";
    if (pathname === "/lista-carros" || pathname.startsWith("/lista-carros/")) return "relatorio_lista_carros";
    if (pathname === "/configuracoes" || pathname.startsWith("/configuracoes/")) return "configuracoes";
    return null;
}

export default function SharedDashboardLayout({
    children,
}: {
    children: React.ReactNode;
}) {
    const { user, isLoaded } = useStore();
    const router = useRouter();
    const pathname = usePathname();
    const [isSidebarOpen, setIsSidebarOpen] = useState(false);
    const [isMobile, setIsMobile] = useState(false);

    const isV1Light = V1_LIGHT_ROUTES.some(
        (route) => pathname === route || pathname?.startsWith(`${route}/`)
    );

    // Protected Route Logic
    useEffect(() => {
        if (!isLoaded) return;
        if (!user) {
            router.push("/login");
            return;
        }
        // If user lands on /dashboard right after login without permission, redirect to their first allowed route
        if (pathname === "/dashboard" && !hasPermission(user, "gerenciar_imagens")) {
            const firstAllowed = getFirstAllowedRoute(user);
            if (firstAllowed !== "/dashboard") {
                router.replace(firstAllowed);
            }
        }
    }, [user, isLoaded, pathname, router]);

    // Handle Resize & Initial Mobile Check
    useEffect(() => {
        const checkMobile = () => {
            const mobile = window.innerWidth < 768;
            setIsMobile(mobile);
            if (!mobile) {
                setIsSidebarOpen(true);
            } else {
                setIsSidebarOpen(false);
            }
        };

        checkMobile();
        window.addEventListener("resize", checkMobile);
        return () => window.removeEventListener("resize", checkMobile);
    }, []);

    if (!isLoaded || !user) {
        return (
            <div
                className={cn(
                    "flex items-center justify-center min-h-screen",
                    isV1Light ? "bg-light-background text-light-primary" : "bg-background text-primary"
                )}
            >
                <Loader2 className="animate-spin" />
            </div>
        );
    }

    return (
        <div
            className={cn(
                "flex min-h-screen relative",
                isV1Light
                    ? "v1-light-shell bg-light-background text-light-on-background font-body antialiased"
                    : "bg-background text-foreground"
            )}
        >
            {/* Mobile Backdrop */}
            {isMobile && isSidebarOpen && (
                <div
                    className="fixed inset-0 bg-black/60 backdrop-blur-sm z-30 animate-in fade-in"
                    onClick={() => setIsSidebarOpen(false)}
                />
            )}

            {/* Sidebar */}
            <Sidebar
                isMobile={isMobile}
                isSidebarOpen={isSidebarOpen}
                setIsSidebarOpen={setIsSidebarOpen}
            />

            {/* Main Content */}
            <main
                className={cn(
                    "flex-1 min-h-screen min-w-0 relative overflow-x-hidden transition-all duration-300",
                    "md:ml-64",
                    isV1Light ? "p-4 md:p-gutter-lg" : "p-4 md:p-8"
                )}
            >
                {/* Mobile Header / Menu Button */}
                <div className="md:hidden mb-4 flex items-center justify-between">
                    <Button
                        variant="outline"
                        size="icon"
                        onClick={() => setIsSidebarOpen(true)}
                        className={
                            isV1Light
                                ? "bg-light-surface border-light-outline-variant text-light-on-surface hover:bg-light-surface-container"
                                : "bg-background/50 backdrop-blur border-white/10 text-muted-foreground hover:text-foreground"
                        }
                    >
                        <Menu size={20} />
                    </Button>
                    <span
                        className={cn(
                            "font-title font-bold text-sm",
                            isV1Light ? "text-light-on-surface" : "text-muted-foreground"
                        )}
                    >
                        Artes Auto Design Online
                    </span>
                </div>

                {/* Top Gradient (legacy dark pages only) */}
                {!isV1Light && (
                    <div className="absolute top-0 left-0 w-full h-[300px] bg-gradient-to-b from-blue-900/10 to-transparent pointer-events-none -z-10" />
                )}

                <div className={isV1Light ? "max-w-[1440px] mx-auto" : "max-w-7xl mx-auto"}>
                    {(() => {
                        const requiredPerm = getRequiredPermissionForPath(pathname);
                        if (requiredPerm && !hasPermission(user, requiredPerm)) {
                            const fallbackHref = getFirstAllowedRoute(user);
                            return (
                                <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-4">
                                    <ShieldAlert className="w-16 h-16 text-light-error mb-4" />
                                    <h1 className="font-headline text-headline-lg text-light-on-surface mb-2">Acesso Restrito</h1>
                                    <p className="text-light-on-surface-variant max-w-md text-body-md mb-6">
                                        Você não possui permissão para visualizar esta tela. Solicite liberação nas Configurações Gerais a um administrador.
                                    </p>
                                    {fallbackHref !== pathname && (
                                        <button
                                            type="button"
                                            onClick={() => router.push(fallbackHref)}
                                            className="px-gutter-lg py-2.5 rounded-lg bg-[#0037B0] hover:bg-[#1D4ED8] text-white font-label text-label-lg transition-colors"
                                        >
                                            Ir para tela permitida
                                        </button>
                                    )}
                                </div>
                            );
                        }
                        return children;
                    })()}
                </div>
            </main>
        </div>
    );
}
