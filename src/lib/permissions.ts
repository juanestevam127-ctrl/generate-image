export type PermissionKey =
    | "gerenciar_imagens"
    | "veiculos"
    | "estoque"
    | "redimensionar"
    | "relatorio_stories"
    | "relatorio_stories_seg_sab"
    | "relatorio_lista_carros"
    | "configuracoes";

export interface PermissionDefinition {
    key: PermissionKey;
    label: string;
    shortLabel: string;
    description: string;
    href: string;
}

export const ALL_PERMISSIONS: PermissionDefinition[] = [
    {
        key: "gerenciar_imagens",
        label: "Gerenciar Imagens",
        shortLabel: "Gerenciar Imagens",
        description: "Dashboard, Operação, Importação, Agendar e Estatísticas.",
        href: "/dashboard",
    },
    {
        key: "veiculos",
        label: "Veículos",
        shortLabel: "Veículos",
        description: "Painel GOS, histórico e cadastro manual de veículos.",
        href: "/veiculos",
    },
    {
        key: "estoque",
        label: "Estoque Clientes",
        shortLabel: "Estoque",
        description: "Sincronização e importação de estoque integrado dos clientes.",
        href: "/estoque",
    },
    {
        key: "redimensionar",
        label: "Redimensionar com IA",
        shortLabel: "Redimensionar IA",
        description: "Processamento e redimensionamento de fotos com IA.",
        href: "/dashboard/resize",
    },
    {
        key: "relatorio_stories",
        label: "Relatório - Stories (Qua, Sex e Dom)",
        shortLabel: "Stories Qua/Sex/Dom",
        description: "Acompanhamento de stories publicados em Quarta, Sexta e Domingo.",
        href: "/controle-stories",
    },
    {
        key: "relatorio_stories_seg_sab",
        label: "Relatório - Stories (Seg e Sáb)",
        shortLabel: "Stories Seg/Sáb",
        description: "Acompanhamento de stories de fachada e interna de Segunda e Sábado.",
        href: "/relatorio-stories-seg-sab",
    },
    {
        key: "relatorio_lista_carros",
        label: "Relatório - Lista de Carros",
        shortLabel: "Lista de Carros",
        description: "Conferência de disparos WhatsApp e mensagens Melina.",
        href: "/lista-carros",
    },
    {
        key: "configuracoes",
        label: "Configurações Gerais",
        shortLabel: "Configurações",
        description: "Gerenciamento de clientes, usuários, permissões e servidor.",
        href: "/configuracoes",
    },
];

export const ALL_PERMISSION_KEYS: PermissionKey[] = ALL_PERMISSIONS.map((p) => p.key);

const VALID_KEY_SET = new Set<string>(ALL_PERMISSION_KEYS);

export function getDefaultPermissionsForRole(role: string): PermissionKey[] {
    if (role === "master") {
        return [...ALL_PERMISSION_KEYS];
    }
    if (role === "operador") {
        return ["veiculos", "estoque"];
    }
    return ["gerenciar_imagens", "veiculos", "estoque", "redimensionar"];
}

export function parsePermissions(raw: unknown): PermissionKey[] | null {
    if (raw === null || raw === undefined || raw === "") return null;

    let arr: unknown = raw;
    if (typeof raw === "string") {
        try {
            arr = JSON.parse(raw);
        } catch {
            return null;
        }
    }

    if (!Array.isArray(arr)) return null;
    return Array.from(new Set(arr.filter((item): item is PermissionKey => typeof item === "string" && VALID_KEY_SET.has(item))));
}

export function getUserPermissions(user: { role?: string; permissions?: PermissionKey[] | null } | null | undefined): PermissionKey[] {
    if (!user) return [];
    if (user.role === "master") return [...ALL_PERMISSION_KEYS];
    if (Array.isArray(user.permissions)) {
        return user.permissions.filter((k) => VALID_KEY_SET.has(k));
    }
    return getDefaultPermissionsForRole(user.role || "common");
}

export function hasPermission(
    user: { role?: string; permissions?: PermissionKey[] | null } | null | undefined,
    permission: PermissionKey
): boolean {
    if (!user) return false;
    if (user.role === "master") return true;
    return getUserPermissions(user).includes(permission);
}

export function getFirstAllowedRoute(user: { role?: string; permissions?: PermissionKey[] | null } | null | undefined): string {
    const perms = getUserPermissions(user);
    for (const def of ALL_PERMISSIONS) {
        if (perms.includes(def.key)) return def.href;
    }
    return "/dashboard";
}
