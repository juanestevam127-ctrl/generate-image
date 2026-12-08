"use server";

import { supabase } from "@/lib/supabase";
import { NOCO_URL, NOCO_TOKEN, NOCO_TABLES } from "@/lib/nocoClient";

export async function fetchSchedulerImagesAction(clientName: string, isSold?: boolean) {
    try {
        let query = supabase
            .from("publicacoes_design_online")
            .select("*")
            .eq("nome_empresa", clientName)
            .eq("publicado", false)
            .is("data_agendamento", null);

        if (isSold === true) {
            query = query.ilike("formato", "VENDIDO %");
        } else if (isSold === false) {
            query = query.not("formato", "ilike", "VENDIDO %");
        }
        // If isSold is undefined, fetch ALL images (both normal and sold)

        const { data, error } = await query
            .order("ordem", { ascending: true })
            .order("created_at", { ascending: true });

        if (error) throw error;
        return { success: true, data: data || [] };
    } catch (error: any) {
        console.error("fetchSchedulerImagesAction Error:", error);
        return { success: false, error: error.message };
    }
}

export async function updateSchedulerRecordAction(id: number | number[], updates: any) {
    try {
        let query = supabase.from("publicacoes_design_online").update(updates);
        
        if (Array.isArray(id)) {
            query = query.in("id", id);
        } else {
            query = query.eq("id", id);
        }

        const { error } = await query;
        if (error) throw error;
        return { success: true };
    } catch (error: any) {
        console.error("updateSchedulerRecordAction Error:", error);
        return { success: false, error: error.message };
    }
}

export async function deleteSchedulerImageAction(id: number) {
    try {
        const { error } = await supabase
            .from("publicacoes_design_online")
            .delete()
            .eq("id", id);

        if (error) throw error;
        return { success: true };
    } catch (error: any) {
        console.error("deleteSchedulerImageAction Error:", error);
        return { success: false, error: error.message };
    }
}

export async function insertSchedulerPostAction(data: any) {
    try {
        const { data: inserted, error } = await supabase
            .from("publicacoes_design_online")
            .insert(data)
            .select();

        if (error) throw error;
        return { success: true, data: inserted };
    } catch (error: any) {
        console.error("insertSchedulerPostAction Error:", error);
        return { success: false, error: error.message };
    }
}

// Special action for format updates because it affects multiple rows by criteria
export async function updateGroupFormatAction(clientName: string, vehicle: string, oldFormat: string, newFormat: string) {
    try {
        const { error } = await supabase
            .from("publicacoes_design_online")
            .update({ formato: newFormat })
            .eq("nome_empresa", clientName)
            .eq("veiculo_gerado", vehicle)
            .eq("formato", oldFormat)
            .eq("publicado", false)
            .is("data_agendamento", null);

        if (error) throw error;
        return { success: true };
    } catch (error: any) {
        console.error("updateGroupFormatAction Error:", error);
        return { success: false, error: error.message };
    }
}

export async function fetchAllScheduledPostsAction() {
    // Filtramos posts com agendamento a partir de 24h atrás para incluir agendamentos de hoje/futuros
    // e cobrir qualquer post recente sem estourar o limite de 1000 registros de posts antigos/históricos.
    const horizonDate = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

    const { data: posts, error } = await supabase
        .from("publicacoes_design_online")
        .select("id, data_agendamento, formato, veiculo_gerado, nome_empresa, descricao, identificador_veiculo, publicado")
        .not("data_agendamento", "is", null)
        .gte("data_agendamento", horizonDate)
        .order("data_agendamento", { ascending: true });

    if (error) {
        console.error("Error in fetchAllScheduledPostsAction:", error);
        return [];
    }

    // Como publicacoes_design_online não tem divisao_developrs, buscamos do cliente
    const { data: clients, error: clientErr } = await supabase
        .from("clientes")
        .select("name, divisao_developrs");

    if (clientErr || !clients) {
        return posts || [];
    }

    const clientGroupMap = new Map<string, number | null>();
    (clients as any[]).forEach((c: any) => {
        if (c.name) {
            clientGroupMap.set(c.name.toLowerCase(), c.divisao_developrs);
        }
    });

    const mappedPosts = ((posts || []) as any[]).map((post: any) => {
        const clientNameLower = post.nome_empresa ? post.nome_empresa.toLowerCase() : "";
        return {
            ...post,
            divisao_developrs: clientGroupMap.get(clientNameLower) || null
        };
    });

    return mappedPosts;
}

export async function fetchGlobalScheduledPostsAction(selectedDate?: string) {
    try {
        let datePattern: string;

        if (selectedDate) {
            datePattern = selectedDate;
        } else {
            const now = new Date();
            const brazilTime = new Date(now.toLocaleString("en-US", { timeZone: "America/Sao_Paulo" }));
            const yyyy = brazilTime.getFullYear();
            const mm = String(brazilTime.getMonth() + 1).padStart(2, '0');
            const dd = String(brazilTime.getDate()).padStart(2, '0');
            datePattern = `${yyyy}-${mm}-${dd}`;
        }

        const { data, error } = await supabase
            .from("publicacoes_design_online")
            .select("id, data_agendamento, formato, veiculo_gerado, nome_empresa, publicado, publicado_instagram, identificador_veiculo")
            .not("data_agendamento", "is", null)
            .ilike("data_agendamento", `%${datePattern}%`)
            .order("data_agendamento", { ascending: true });

        if (error) throw error;
        return { success: true, data: data || [] };
    } catch (error: any) {
        console.error("fetchGlobalScheduledPostsAction Error:", error);
        return { success: false, error: error.message };
    }
}

export async function fetchScheduledPanelPostsAction(clientName: string, isSold?: boolean) {
    try {
        // Inclui tanto postagens com data_agendamento preenchida quanto postagens já publicadas/disparadas
        // cuja data_agendamento tenha sido limpa por alguma automação externa (ex: fluxo de Reels no n8n)
        const tableId = NOCO_TABLES["publicacoes_design_online"] || "mxjcuwmj3nto8b4";
        const statusOr = "((data_agendamento,isnot,null)~or(publicado,eq,true)~or(publicado_instagram,eq,true)~or(webhook_disparado,eq,true))";
        let whereClause = `(nome_empresa,eq,${clientName})~and${statusOr}`;

        if (isSold === true) {
            whereClause += `~and(formato,like,VENDIDO *)`;
        } else if (isSold === false) {
            whereClause += `~and(formato,nlike,VENDIDO *)`;
        }

        const params = new URLSearchParams();
        params.append("where", whereClause);
        params.append("sort", "-UpdatedAt,-id");
        params.append("limit", "1000");

        const res = await fetch(`${NOCO_URL}/api/v2/tables/${tableId}/records?${params.toString()}`, {
            headers: {
                "xc-token": NOCO_TOKEN,
                "Content-Type": "application/json"
            },
            cache: "no-store"
        });

        if (!res.ok) {
            throw new Error(`Falha ao consultar NocoDB (${res.status}): ${await res.text()}`);
        }

        const json = await res.json();
        const rows = (json.list || []).map((item: any) => {
            const fallbackDate = item.UpdatedAt
                ? String(item.UpdatedAt).replace(" ", "T")
                : (item.created_at || item.CreatedAt || new Date().toISOString());
            return {
                ...item,
                created_at: item.created_at || (item.CreatedAt ? String(item.CreatedAt).replace(" ", "T") : new Date().toISOString()),
                _effective_date: item.data_agendamento || fallbackDate
            };
        });

        return { success: true, data: rows };
    } catch (error: any) {
        console.error("fetchScheduledPanelPostsAction Error:", error);
        return { success: false, error: error.message };
    }
}

export async function cancelScheduledPostAction(ids: number[]) {
    try {
        const { error } = await supabase
            .from("publicacoes_design_online")
            .update({ 
                data_agendamento: null, 
                publicado: false, 
                publicado_instagram: false,
                webhook_disparado: false 
            })
            .in("id", ids);

        if (error) throw error;
        return { success: true };
    } catch (error: any) {
        console.error("cancelScheduledPostAction Error:", error);
        return { success: false, error: error.message };
    }
}

export async function checkVehicleNameUniquenessAction(clientName: string, vehicleName: string, excludeIds: number[]) {
    try {
        let query = supabase
            .from("publicacoes_design_online")
            .select("id")
            .eq("nome_empresa", clientName)
            .eq("veiculo_gerado", vehicleName)
            .eq("publicado", false);

        if (excludeIds && excludeIds.length > 0) {
            query = query.not("id", "in", `(${excludeIds.join(",")})`);
        }

        const { data, error } = await query;
        if (error) throw error;

        return { success: true, isUnique: !data || data.length === 0 };
    } catch (error: any) {
        console.error("checkVehicleNameUniquenessAction Error:", error);
        return { success: false, error: error.message };
    }
}

/**
 * Always reads identificador_veiculo from the DB for the given image IDs.
 * If none exists yet, generates a new one, saves it to all rows, and returns it.
 * This is the single source of truth — never depends on React state.
 */
export async function getOrCreateIdentificadorAction(imageIds: number[]): Promise<string> {
    // 1. Check if any of these images already have an identifier in DB
    const { data } = await supabase
        .from("publicacoes_design_online")
        .select("identificador_veiculo")
        .in("id", imageIds)
        .not("identificador_veiculo", "is", null)
        .limit(1);

    if (data && data.length > 0 && data[0].identificador_veiculo) {
        return data[0].identificador_veiculo;
    }

    // 2. None found — generate a new one and save to all rows
    const newId = Math.random().toString(36).substring(2, 10).toUpperCase();
    await supabase
        .from("publicacoes_design_online")
        .update({ identificador_veiculo: newId })
        .in("id", imageIds);

    return newId;
}
