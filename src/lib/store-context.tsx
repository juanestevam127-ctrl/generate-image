"use client";

import React, { createContext, useContext, useEffect, useState } from "react";
import { verifyLoginAction, loadInitialDataAction } from "@/app/actions";
import { SocialAccount } from "@/lib/socialAccounts";
import { PermissionKey } from "@/lib/permissions";
import { 
    addClientAction, 
    updateClientAction, 
    deleteClientAction,
    addSoldClientAction, 
    updateSoldClientAction, 
    deleteSoldClientAction,
    addLayoutClientAction,
    updateLayoutClientAction,
    deleteLayoutClientAction,
    registerUserAction,
    updateUserAction,
    removeUserAction
} from "@/app/actions/clients";

// --- Types ---

export type UserRole = "master" | "common" | "operador";

export interface User {
    id?: string;
    email: string;
    role: UserRole;
    name?: string; // Optional name
    permissions?: PermissionKey[] | null;
}

// Internal type for storage (includes password)
export interface UserAccount extends User {
    password: string;
}

export type ColumnType = "text" | "image" | "checkbox";

export interface ColumnDefinition {
    id: string;
    name: string;
    type: ColumnType;
    options?: string[]; // For checkbox/select types
}

export interface ClientLayout {
    id: string; // uuid único do layout / tema
    nome: string; // ex: "Padrão", "Promoção DE/POR", "Vendido"
    tipo: "feed" | "stories" | "vendido" | "outro" | "tema";
    formato?: string; // ex: "Feed", "Stories", "Ambos"
    categoria?: "padrao" | "depor" | "vendido" | "outro";
    columns: ColumnDefinition[];
    
    // Configurações Feed
    renderformTemplateId?: string;
    renderformTemplateName?: string;
    renderformMapping?: Record<string, string>; // { "titulo_veiculo.text": "col_id" }
    cloudinaryTransformations?: Record<string, string>; // { "imagem_1.src": "..." }

    // Configurações Stories (quando o mesmo tema gera Stories)
    renderformTemplateIdStories?: string;
    renderformTemplateNameStories?: string;
    renderformMappingStories?: Record<string, string>;
    cloudinaryTransformationsStories?: Record<string, string>;

    // Modelo de Legenda específico deste Layout/Modelo
    captionTemplate?: string;

    previewUrl?: string;
    webhookUrl?: string; // opcional para webhook específico deste layout
}

export interface Client {
    id: string;
    name: string;
    webhookUrl: string;
    webhookPostagens?: string;
    prompt?: string;
    columns: ColumnDefinition[];
    layouts?: ClientLayout[]; // Múltiplos layouts por cliente
    captionTemplate?: string;
    pasta_veiculos?: string;
    facebookId?: string;
    instagramId?: string;
    token?: string;
    contasSociais?: SocialAccount[];
    jsonFeed?: string;
    jsonStories?: string;
    divisao_developrs?: number;
    horario_developers?: string;
    guideStories?: string;
    guideStoriesSegSab?: string;
    guideStoriesSegunda?: string;
    guideStoriesSabado?: string;
    guideFeed?: string;
    clienteAtivo?: boolean;
    idClickup?: string;
    clickupTarefaId?: string; // NOVO: Para vincular na criação de veículos
    webhookStoriesSegQuarSex?: string;
    storiesQuartaSextaDomingo?: boolean;
    integracaoTipo?: string;
    olxAuth?: string;
    bndvExternalKey?: string;
    bndvPassword?: string;
    bndvCustomerKey?: string;
    boomToken?: string;
    boomCustomerKey?: string;
    boomUrl?: string;
    lojaConectadaToken?: string;
    autocertoUsername?: string;
    autocertoPassword?: string;
    autocertoXmlUrl?: string;
    revendaMaisUrl?: string;
    nocodbInstancia?: string;
    nomeGrupoWhatsapp?: string;
    numeroGrupoWhatsapp?: string;
}

export interface LayoutClient {
    id: string;
    name: string;
    webhookUrl: string;
    webhookPostagens?: string;
    prompt?: string;
    columns: ColumnDefinition[];
    instagramUserId?: string;
    instagramToken?: string;
    facebookUserId?: string;
    facebookToken?: string;
    modeloFeedId?: string;
    modeloStoriesId?: string;
    jsonCliente: any;
    idClickup?: string;
}

interface StoreContextType {
    // Auth
    user: User | null;
    login: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
    logout: () => void;

    // User Management (Admin only)
    registeredUsers: UserAccount[];
    registerUser: (user: UserAccount) => Promise<void>;
    updateUser: (email: string, updates: { name?: string; role?: UserRole; password?: string; permissions?: PermissionKey[] | null }) => Promise<boolean>;
    removeUser: (email: string) => Promise<void>;

    // Data
    clients: Client[];
    addClient: (client: Omit<Client, "id">) => Promise<void>;
    updateClient: (id: string, updates: Partial<Client>) => Promise<void>;
    deleteClient: (id: string) => Promise<void>;

    // Layout Clients
    layoutClients: LayoutClient[];
    addLayoutClient: (client: Omit<LayoutClient, "id">) => Promise<void>;
    updateLayoutClient: (id: string, updates: Partial<LayoutClient>) => Promise<void>;
    deleteLayoutClient: (id: string) => Promise<void>;

    // Sold Clients
    soldClients: Client[];
    addSoldClient: (client: Omit<Client, "id">) => Promise<void>;
    updateSoldClient: (id: string, updates: Partial<Client>) => Promise<void>;
    deleteSoldClient: (id: string) => Promise<void>;

    // Loading state (for hydration)
    isLoaded: boolean;
}

// --- Hardcoded Initial Master Credentials ---
const MASTER_EMAIL = "juanestevam19@outlook.com";
const MASTER_PASS = "Juan19022003@#";

// --- Context ---

const StoreContext = createContext<StoreContextType | undefined>(undefined);

export function StoreProvider({ children }: { children: React.ReactNode }) {
    const [user, setUser] = useState<User | null>(null);
    const [clients, setClients] = useState<Client[]>([]);
    const [layoutClients, setLayoutClients] = useState<LayoutClient[]>([]);
    const [soldClients, setSoldClients] = useState<Client[]>([]);
    const [registeredUsers, setRegisteredUsers] = useState<UserAccount[]>([]);
    const [isLoaded, setIsLoaded] = useState(false);

    // Initial Load from Supabase
    useEffect(() => {
        async function loadData() {
            try {
                // 1. Check session in localStorage
                const savedUser = localStorage.getItem("ias_user");
                if (savedUser) {
                    try { setUser(JSON.parse(savedUser)); } catch (e) { }
                }

                // 2. Fetch all data using Server Action (bypasses client DNS issues)
                const result = await loadInitialDataAction();

                if (!result.success) {
                    throw new Error(result.error);
                }

                const { clients: clientsData, registeredUsers: usersData, layoutClients: layoutData, soldClients: soldData } = result.data!;

                // Map snake_case to camelCase for clients
                const formattedClients = (clientsData || []).map((c: any) => ({
                    id: c.id,
                    name: c.name,
                    webhookUrl: c.webhook_url,
                    webhookPostagens: c.webhook_postagens,
                    prompt: c.prompt,
                    columns: c.columns,
                    captionTemplate: c.caption_template,
                    pasta_veiculos: c.pasta_veiculos,
                    facebookId: c.id_facebook,
                    instagramId: c.id_instagram,
                    token: c.token,
                    contasSociais: Array.isArray(c.contas_sociais)
                        ? c.contas_sociais
                        : (typeof c.contas_sociais === "string" ? (() => { try { return JSON.parse(c.contas_sociais); } catch { return []; } })() : []),
                    divisao_developrs: c.divisao_developrs,
                    horario_developers: c.horario_developers,
                    guideStories: c.guide_stories,
                    guideStoriesSegunda: c.guide_stories_segunda || c.guide_stories_seg_sab,
                    guideStoriesSabado: c.guide_stories_sabado,
                    guideFeed: c.guide_feed,
                    clienteAtivo: c.cliente_ativo ?? true,
                    idClickup: c.id_clickup,
                    clickupTarefaId: c.clickup_tarefa_id,
                    webhookStoriesSegQuarSex: c.webhook_stories_seg_quar_sex,
                    storiesQuartaSextaDomingo: c.stories_quarta_sexta_domingo ?? false,
                    integracaoTipo: c.integracao_tipo,
                    olxAuth: c.olx_auth,
                    bndvExternalKey: c.bndv_external_key,
                    bndvPassword: c.bndv_password,
                    bndvCustomerKey: c.bndv_customer_key,
                    boomToken: c.boom_token,
                    boomCustomerKey: c.boom_customer_key,
                    boomUrl: c.boom_url,
                    lojaConectadaToken: c.loja_conectada_token,
                    autocertoUsername: c.autocerto_username,
                    autocertoPassword: c.autocerto_password,
                    autocertoXmlUrl: c.autocerto_xml_url,
                    revendaMaisUrl: c.revenda_mais_url,
                    nocodbInstancia: c.nocodb_instancia || "",
                    nomeGrupoWhatsapp: c.nome_grupo_whatsapp || "",
                    numeroGrupoWhatsapp: c.numero_grupo_whatsapp || "",
                    layouts: c.layouts || []
                }));
                setClients(formattedClients);

                // Set users
                const loadedUsers: UserAccount[] = usersData || [];
                setRegisteredUsers(loadedUsers);

                // Sync active session user's role/name/permissions from server DB so updates take effect immediately
                if (savedUser) {
                    try {
                        const parsedSaved = JSON.parse(savedUser);
                        const freshMatch = loadedUsers.find(
                            (u) => u.email.toLowerCase() === String(parsedSaved?.email || "").toLowerCase()
                        );
                        if (freshMatch) {
                            const { password: _pw, ...safeFresh } = freshMatch;
                            setUser(safeFresh);
                        }
                    } catch (e) { }
                }

                // Map layouts
                const formattedLayouts = (layoutData || []).map((l: any) => ({
                    id: l.id,
                    name: l.nome_cliente,
                    webhookUrl: l.webhook_url,
                    webhookPostagens: l.webhook_postagens,
                    prompt: l.prompt,
                    columns: l.columns || [],
                    instagramUserId: l.instagram_user_id,
                    instagramToken: l.instagram_token,
                    facebookUserId: l.facebook_user_id,
                    facebookToken: l.facebook_token,
                    modeloFeedId: l.modelo_feed_id,
                    modeloStoriesId: l.modelo_stories_id,
                    jsonCliente: l.json_cliente
                }));
                setLayoutClients(formattedLayouts);

                // Map sold clients
                const formattedSold = (soldData || []).map((c: any) => ({
                    id: c.id,
                    name: c.name,
                    webhookUrl: c.webhook_url,
                    webhookPostagens: c.webhook_postagens,
                    prompt: c.prompt,
                    columns: c.columns,
                    captionTemplate: c.caption_template,
                    pasta_veiculos: c.pasta_veiculos,
                    facebookId: c.id_facebook,
                    instagramId: c.id_instagram,
                    token: c.token,
                    jsonFeed: c.json_feed,
                    jsonStories: c.json_stories,
                    guideStories: c.guide_stories,
                    guideStoriesSegunda: c.guide_stories_segunda || c.guide_stories_seg_sab,
                    guideStoriesSabado: c.guide_stories_sabado,
                    guideFeed: c.guide_feed,
                    clienteAtivo: c.cliente_ativo ?? true
                }));
                setSoldClients(formattedSold);

            } catch (error: any) {
                console.error("Error loading data via Server Action:", error);
                if (typeof window !== 'undefined') alert("Falha na conexão com o banco de dados. Recarregue a página. Erro: " + error.message);
            } finally {
                setIsLoaded(true);
            }
        }
        loadData();
    }, []);

    // Persist session only (not the whole DB)
    useEffect(() => {
        if (isLoaded) {
            if (user) {
                localStorage.setItem("ias_user", JSON.stringify(user));
            } else {
                localStorage.removeItem("ias_user");
            }
        }
    }, [user, isLoaded]);

    // Warn user before closing/reloading the website
    useEffect(() => {
        const handleBeforeUnload = (e: BeforeUnloadEvent) => {
            e.preventDefault();
            e.returnValue = ""; // Standard requirement for modern browsers
            return "";
        };

        window.addEventListener("beforeunload", handleBeforeUnload);
        return () => {
            window.removeEventListener("beforeunload", handleBeforeUnload);
        };
    }, []);

    // Auth Actions
    const login = async (email: string, pass: string) => {
        try {
            // First try Server Action (Proxy)
            const result = await verifyLoginAction(email, pass);

            if (result.success && result.user) {
                setUser(result.user);
                return { success: true };
            }

            // Fallback: Check in memory if Server Action failed but data was somehow pre-loaded
            const foundInMemory = registeredUsers.find(u => u.email.toLowerCase() === email.toLowerCase() && u.password === pass);
            if (foundInMemory) {
                const { password, ...safeUser } = foundInMemory;
                setUser(safeUser);
                return { success: true };
            }

            return { success: false, error: result.error || "Credenciais inválidas." };
        } catch (e) {
            console.error("Login Error:", e);
            return { success: false, error: "Erro na comunicação com o servidor." };
        }
    };

    const logout = () => {
        setUser(null);
    };

    // User Management Actions
    const registerUser = async (data: UserAccount) => {
        const cleanData: UserAccount = {
            ...data,
            email: data.email.trim().toLowerCase(),
        };
        const result = await registerUserAction(cleanData);
        if (!result.success) {
            alert("Erro ao cadastrar usuário via servidor: " + (result.error || ""));
            return;
        }
        setRegisteredUsers((prev) => [...prev, cleanData]);
    };

    const updateUser = async (
        email: string,
        updates: { name?: string; role?: UserRole; password?: string; permissions?: PermissionKey[] | null }
    ): Promise<boolean> => {
        const result = await updateUserAction(email, updates);
        if (!result.success) {
            alert("Erro ao atualizar usuário: " + (result.error || ""));
            return false;
        }
        setRegisteredUsers((prev) =>
            prev.map((u) => {
                if (u.email.toLowerCase() !== email.toLowerCase()) return u;
                return {
                    ...u,
                    ...(updates.name !== undefined ? { name: updates.name } : {}),
                    ...(updates.role !== undefined ? { role: updates.role } : {}),
                    ...(updates.password && updates.password.trim() !== "" ? { password: updates.password } : {}),
                    ...(updates.permissions !== undefined ? { permissions: updates.permissions } : {}),
                };
            })
        );
        // Update active logged-in user if editing self
        setUser((prev) => {
            if (!prev || prev.email.toLowerCase() !== email.toLowerCase()) return prev;
            return {
                ...prev,
                ...(updates.name !== undefined ? { name: updates.name } : {}),
                ...(updates.role !== undefined ? { role: updates.role } : {}),
                ...(updates.permissions !== undefined ? { permissions: updates.permissions } : {}),
            };
        });
        return true;
    };

    const removeUser = async (email: string) => {
        const result = await removeUserAction(email);
        if (!result.success) {
            alert("Erro ao remover usuário via servidor.");
            return;
        }
        setRegisteredUsers((prev) => prev.filter((u) => u.email !== email));
    };

    // Client Actions
    const addClient = async (data: Omit<Client, "id">) => {
        const result = await addClientAction(data);
        if (!result.success) {
            alert("Erro ao adicionar cliente via servidor.");
            return;
        }

        const newClient: Client = {
            id: result.data.id,
            name: result.data.name,
            webhookUrl: result.data.webhook_url,
            webhookPostagens: result.data.webhook_postagens,
            prompt: result.data.prompt,
            columns: result.data.columns,
            captionTemplate: result.data.caption_template,
            facebookId: result.data.id_facebook,
            instagramId: result.data.id_instagram,
            token: result.data.token,
            contasSociais: Array.isArray(result.data.contas_sociais)
                ? result.data.contas_sociais
                : (typeof result.data.contas_sociais === "string" ? (() => { try { return JSON.parse(result.data.contas_sociais); } catch { return []; } })() : []),
            divisao_developrs: result.data.divisao_developrs,
            horario_developers: result.data.horario_developers,
            guideStories: result.data.guide_stories,
            guideStoriesSegunda: result.data.guide_stories_segunda || result.data.guide_stories_seg_sab,
            guideStoriesSabado: result.data.guide_stories_sabado,
            guideFeed: result.data.guide_feed,
            clienteAtivo: result.data.cliente_ativo ?? true,
            idClickup: result.data.id_clickup,
            clickupTarefaId: result.data.clickup_tarefa_id,
            webhookStoriesSegQuarSex: result.data.webhook_stories_seg_quar_sex,
            storiesQuartaSextaDomingo: result.data.stories_quarta_sexta_domingo ?? false,
            integracaoTipo: result.data.integracao_tipo,
            olxAuth: result.data.olx_auth,
            bndvExternalKey: result.data.bndv_external_key,
            bndvPassword: result.data.bndv_password,
            bndvCustomerKey: result.data.bndv_customer_key,
            boomToken: result.data.boom_token,
            boomCustomerKey: result.data.boom_customer_key,
            boomUrl: result.data.boom_url,
            lojaConectadaToken: result.data.loja_conectada_token,
            autocertoUsername: result.data.autocerto_username,
            autocertoPassword: result.data.autocerto_password,
            autocertoXmlUrl: result.data.autocerto_xml_url,
            revendaMaisUrl: result.data.revenda_mais_url,
            nocodbInstancia: result.data.nocodb_instancia || "",
            nomeGrupoWhatsapp: result.data.nome_grupo_whatsapp || "",
            numeroGrupoWhatsapp: result.data.numero_grupo_whatsapp || "",
            layouts: result.data.layouts || []
        };

        setClients((prev) => [...prev, newClient]);
    };

    const updateClient = async (id: string, updates: Partial<Client>) => {
        const result = await updateClientAction(id, updates);
        if (!result.success) {
            alert("Erro ao atualizar cliente via servidor.");
            return;
        }

        const mappedUpdates: Partial<Client> = { ...updates };
        if (result.data) {
            mappedUpdates.divisao_developrs = result.data.divisao_developrs;
            mappedUpdates.horario_developers = result.data.horario_developers;
            if (result.data.nome_grupo_whatsapp !== undefined) {
                mappedUpdates.nomeGrupoWhatsapp = result.data.nome_grupo_whatsapp;
            }
            if (result.data.numero_grupo_whatsapp !== undefined) {
                mappedUpdates.numeroGrupoWhatsapp = result.data.numero_grupo_whatsapp;
            }
            if (result.data.layouts !== undefined) {
                mappedUpdates.layouts = result.data.layouts;
            }
        }

        setClients((prev) =>
            prev.map((c) => (c.id === id ? { ...c, ...mappedUpdates } : c))
        );
    };

    const deleteClient = async (id: string) => {
        const result = await deleteClientAction(id);
        if (!result.success) {
            alert("Erro ao deletar cliente via servidor.");
            return;
        }

        setClients((prev) => prev.filter((c) => c.id !== id));
    };

    // Layout Client Actions
    const addLayoutClient = async (data: Omit<LayoutClient, "id">) => {
        const result = await addLayoutClientAction(data);
        if (!result.success) {
            alert("Erro ao adicionar cliente de layout via servidor.");
            return;
        }

        const newClient: LayoutClient = {
            id: result.data.id,
            name: result.data.nome_cliente,
            webhookUrl: result.data.webhook_url,
            webhookPostagens: result.data.webhook_postagens,
            prompt: result.data.prompt,
            columns: result.data.columns || [],
            instagramUserId: result.data.instagram_user_id,
            instagramToken: result.data.instagram_token,
            facebookUserId: result.data.facebook_user_id,
            facebookToken: result.data.facebook_token,
            modeloFeedId: result.data.modelo_feed_id,
            modeloStoriesId: result.data.modelo_stories_id,
            jsonCliente: result.data.json_cliente
        };

        setLayoutClients((prev) => [...prev, newClient]);
    };

    const updateLayoutClient = async (id: string, updates: Partial<LayoutClient>) => {
        const result = await updateLayoutClientAction(id, updates);
        if (!result.success) {
            alert("Erro ao atualizar cliente de layout via servidor.");
            return;
        }

        setLayoutClients((prev) =>
            prev.map((c) => (c.id === id ? { ...c, ...updates } : c))
        );
    };

    const deleteLayoutClient = async (id: string) => {
        const result = await deleteLayoutClientAction(id);
        if (!result.success) {
            alert("Erro ao deletar cliente de layout via servidor.");
            return;
        }

        setLayoutClients((prev) => prev.filter((c) => c.id !== id));
    };

    return (
        <StoreContext.Provider
            value={{
                user,
                login,
                logout,
                registeredUsers,
                registerUser,
                updateUser,
                removeUser,
                clients,
                addClient,
                updateClient,
                deleteClient,
                layoutClients,
                addLayoutClient,
                updateLayoutClient,
                deleteLayoutClient,
                soldClients,
                addSoldClient: async (data) => {
                    const result = await addSoldClientAction(data);
                    if (!result.success) {
                        alert("Erro ao adicionar cliente vendido via servidor.");
                        return;
                    }

                    const newClient: Client = {
                        id: result.data.id,
                        name: result.data.name,
                        webhookUrl: result.data.webhook_url,
                        webhookPostagens: result.data.webhook_postagens,
                        prompt: result.data.prompt,
                        columns: result.data.columns,
                        captionTemplate: result.data.caption_template,
                        facebookId: result.data.id_facebook,
                        instagramId: result.data.id_instagram,
                        token: result.data.token,
                        jsonFeed: result.data.json_feed,
                        jsonStories: result.data.json_stories,
                        guideStories: result.data.guide_stories,
                        guideFeed: result.data.guide_feed,
                        clienteAtivo: result.data.cliente_ativo ?? true
                    };

                    setSoldClients((prev) => [...prev, newClient]);
                },
                updateSoldClient: async (id, updates) => {
                    const result = await updateSoldClientAction(id, updates);
                    if (!result.success) {
                        alert("Erro ao atualizar cliente vendido via servidor.");
                        return;
                    }

                    setSoldClients((prev) =>
                        prev.map((c) => (c.id === id ? { ...c, ...updates } : c))
                    );
                },
                deleteSoldClient: async (id) => {
                    const result = await deleteSoldClientAction(id);
                    if (!result.success) {
                        alert("Erro ao deletar cliente vendido via servidor.");
                        return;
                    }
                    setSoldClients((prev) => prev.filter((c) => c.id !== id));
                },
                isLoaded,
            }}
        >
            {children}
        </StoreContext.Provider>
    );
}

export function useStore() {
    const context = useContext(StoreContext);
    if (context === undefined) {
        throw new Error("useStore must be used within a StoreProvider");
    }
    return context;
}


