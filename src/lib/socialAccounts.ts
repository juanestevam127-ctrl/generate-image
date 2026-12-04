export interface SocialAccount {
    id: string;
    nome: string;
    facebookId: string;
    instagramId: string;
    token: string;
    isPrimary?: boolean;
}

export interface ClientWithSocials {
    name?: string;
    facebookId?: string;
    instagramId?: string;
    token?: string;
    contasSociais?: SocialAccount[];
}

/**
 * Normaliza a lista completa de páginas/contas sociais de um cliente.
 * - A conta principal sempre usa os campos live (facebookId, instagramId, token)
 *   para manter 100% de compatibilidade com automações que renovam clientes.token.
 * - O nome personalizado da conta principal pode estar salvo em contasSociais (item com isPrimary: true).
 * - Contas extras (!isPrimary) são anexadas em seguida com suas próprias credenciais.
 */
export function getClientSocialAccounts(client?: ClientWithSocials | null): SocialAccount[] {
    if (!client) return [];

    let rawList: SocialAccount[] = [];
    if (Array.isArray(client.contasSociais)) {
        rawList = client.contasSociais;
    } else if (typeof client.contasSociais === "string") {
        try {
            const parsed = JSON.parse(client.contasSociais);
            if (Array.isArray(parsed)) rawList = parsed;
        } catch {
            rawList = [];
        }
    }

    const primaryMeta = rawList.find((a) => a && a.isPrimary);
    const extraAccounts = rawList
        .filter((a) => a && !a.isPrimary && (a.facebookId || a.instagramId || a.token || a.nome))
        .map((a, idx) => ({
            id: a.id || `extra-${idx + 1}`,
            nome: (a.nome || "").trim() || `Página ${idx + 2}`,
            facebookId: (a.facebookId || "").trim(),
            instagramId: (a.instagramId || "").trim(),
            token: (a.token || "").trim(),
            isPrimary: false,
        }));

    const hasPrimaryCreds = Boolean(
        (client.facebookId && client.facebookId.trim()) ||
        (client.instagramId && client.instagramId.trim()) ||
        (client.token && client.token.trim())
    );

    const accounts: SocialAccount[] = [];

    if (hasPrimaryCreds || extraAccounts.length === 0) {
        if (hasPrimaryCreds) {
            accounts.push({
                id: primaryMeta?.id || "principal",
                nome: (primaryMeta?.nome || "").trim() || (client.name ? `${client.name} (Principal)` : "Página Principal"),
                facebookId: (client.facebookId || "").trim(),
                instagramId: (client.instagramId || "").trim(),
                token: (client.token || "").trim(),
                isPrimary: true,
            });
        }
    }

    accounts.push(...extraAccounts);
    return accounts;
}
