"use server";

import { supabase } from "@/lib/supabase";

export interface ControleRelatorioMelinaItem {
    id: number;
    created_at: string;
    cliente_enviado: string | null;
    mensagem_relatorio: string | null;
    mensagem_melina: string | null;
    mensagem_relatório_enviada: boolean | null;
    mensagem_melina_enviada: boolean | null;
    horario_mensagem_relatorio_enviada: string | null;
    horario_mensagem_melina_enviada: string | null;
    telefone_grupo: string | null;
    /** Dia do registro (YYYY-MM-DD) no horário de Brasília; null se não houver nenhuma data. */
    data_br: string | null;
}

const BR_DATE_FMT = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
});

function toBrDateKey(iso: string | null | undefined): string | null {
    if (!iso) return null;
    const d = new Date(String(iso).replace(" ", "T"));
    if (isNaN(d.getTime())) return null;
    return BR_DATE_FMT.format(d); // en-CA => YYYY-MM-DD
}

// Data real do registro: created_at do banco; se vier vazio, o horário de envio do relatório ou da Melina.
function resolveRelatorioDate(row: any): string | null {
    const dbCreated = row._created_at_fallback ? null : row.created_at;
    return dbCreated || row.horario_mensagem_relatorio_enviada || row.horario_mensagem_melina_enviada || null;
}

// 1. Obter o Token UAZAPI salvo nas configurações
export async function getUazapiTokenAction() {
    try {
        const { data, error } = await supabase
            .from("configuracoes_gerais")
            .select("token")
            .limit(1)
            .maybeSingle();

        if (error) throw error;
        return { success: true, token: data?.token || "" };
    } catch (e: any) {
        return { success: false, error: e.message || "Erro ao buscar token UAZAPI." };
    }
}

// 2. Salvar o Token UAZAPI (Apenas Master)
export async function saveUazapiTokenAction(token: string) {
    try {
        const { data: existing } = await supabase
            .from("configuracoes_gerais")
            .select("id")
            .limit(1);

        if (existing && existing.length > 0) {
            const { error } = await supabase
                .from("configuracoes_gerais")
                .update({ token: token.trim(), updated_at: new Date().toISOString() })
                .eq("id", existing[0].id);
            if (error) throw error;
        } else {
            const { error } = await supabase
                .from("configuracoes_gerais")
                .insert([{ token: token.trim() }]);
            if (error) throw error;
        }

        return { success: true };
    } catch (e: any) {
        return { success: false, error: e.message || "Erro ao salvar token UAZAPI." };
    }
}

// 3. Obter lista de e-mails de usuários com acesso permitido à Lista de Carros
export async function getAllowedUsersListaCarrosAction() {
    try {
        const { data, error } = await supabase
            .from("configuracoes_gerais")
            .select("pasta_nome")
            .limit(1)
            .maybeSingle();

        if (error) throw error;

        let allowed: string[] = [];
        if (data?.pasta_nome) {
            try {
                allowed = JSON.parse(data.pasta_nome);
            } catch (e) {
                allowed = [];
            }
        }
        return { success: true, data: Array.isArray(allowed) ? allowed : [] };
    } catch (e: any) {
        return { success: false, error: e.message || "Erro ao carregar permissões de usuários." };
    }
}

// 4. Salvar lista de usuários permitidos (Apenas Master)
export async function saveAllowedUsersListaCarrosAction(emails: string[]) {
    try {
        const cleanEmails = Array.from(new Set(emails.map((e) => e.trim().toLowerCase()).filter(Boolean)));
        const { data: existing } = await supabase
            .from("configuracoes_gerais")
            .select("id")
            .limit(1);

        if (existing && existing.length > 0) {
            const { error } = await supabase
                .from("configuracoes_gerais")
                .update({
                    pasta_nome: JSON.stringify(cleanEmails),
                    updated_at: new Date().toISOString()
                })
                .eq("id", existing[0].id);
            if (error) throw error;
        } else {
            const { error } = await supabase
                .from("configuracoes_gerais")
                .insert([{ pasta_nome: JSON.stringify(cleanEmails) }]);
            if (error) throw error;
        }

        return { success: true };
    } catch (e: any) {
        return { success: false, error: e.message || "Erro ao salvar permissões." };
    }
}

// 5. Listar todos os usuários do sistema (para o master gerenciar quem tem acesso)
export async function getAllSystemUsersAction() {
    try {
        const { data, error } = await supabase
            .from("usuarios")
            .select("email, role, name")
            .order("name", { ascending: true });

        if (error) throw error;
        return { success: true, data: data || [] };
    } catch (e: any) {
        return { success: false, error: e.message || "Erro ao carregar usuários." };
    }
}

// 6. Buscar relatórios por intervalo de datas ou geral
export async function getRelatoriosMelinaAction(params?: { startDate?: string; endDate?: string }) {
    try {
        let query = supabase
            .from("controle_relatorio_melina")
            .select("*")
            .order("created_at", { ascending: false });

        if (params?.startDate) {
            query = query.gte("created_at", params.startDate);
        }
        if (params?.endDate) {
            query = query.lte("created_at", params.endDate);
        }

        const { data, error } = await query;
        if (error) throw error;

        const rows: ControleRelatorioMelinaItem[] = (data || []).map((row: any) => {
            const { _created_at_fallback, ...rest } = row;
            const realDate = resolveRelatorioDate(row);
            return {
                ...rest,
                created_at: realDate || "",
                data_br: toBrDateKey(realDate),
            };
        });

        // Mais recentes primeiro, pela data real
        const ts = (s: string) => {
            const t = new Date(String(s).replace(" ", "T")).getTime();
            return isNaN(t) ? 0 : t;
        };
        rows.sort((a, b) => ts(b.created_at) - ts(a.created_at) || b.id - a.id);

        return { success: true, data: rows };
    } catch (e: any) {
        return { success: false, error: e.message || "Erro ao buscar relatórios." };
    }
}

// 7. Envio UAZAPI
async function sendUazapiText(token: string, number: string, text: string) {
    const cleanNumber = number.trim();
    const endpoint = "https://designonline.uazapi.com/send/text";

    const response = await fetch(endpoint, {
        method: "POST",
        headers: {
            "Accept": "application/json",
            "Content-Type": "application/json",
            "token": token,
            "Authorization": token
        },
        body: JSON.stringify({
            number: cleanNumber,
            text: text
        })
    });

    const responseText = await response.text();
    let responseData: any = {};
    try {
        responseData = JSON.parse(responseText);
    } catch (e) {
        responseData = { raw: responseText };
    }

    if (!response.ok) {
        throw new Error(responseData?.message || responseData?.error || `Erro HTTP ${response.status}`);
    }

    return responseData;
}

// 8. Disparar registro
export async function dispararRelatorioMelinaItemAction(id: number) {
    try {
        const { data: item, error: fetchError } = await supabase
            .from("controle_relatorio_melina")
            .select("*")
            .eq("id", id)
            .single();

        if (fetchError || !item) {
            return { success: false, error: "Registro não encontrado." };
        }

        if (!item.telefone_grupo) {
            return { success: false, error: "Registro não possui telefone_grupo preenchido." };
        }

        // Se já foi enviado com sucesso em ambos, aborta para evitar disparos duplicados
        if (item["mensagem_relatório_enviada"] === true && item.mensagem_melina_enviada === true) {
            return { success: false, error: "Este cliente já recebeu todas as mensagens com sucesso." };
        }

        const tokenRes = await getUazapiTokenAction();
        const token = tokenRes.token || "";

        if (!token) {
            return { success: false, error: "Token da UAZAPI não configurado pelo administrador." };
        }

        const nowIso = new Date().toISOString();
        let relatorioSucesso = item["mensagem_relatório_enviada"] === true;
        let melinaSucesso = item.mensagem_melina_enviada === true;
        let erroRelatorio = "";
        let erroMelina = "";

        // Enviar relatório apenas se ainda não foi enviado
        if (!relatorioSucesso && item.mensagem_relatorio) {
            try {
                await sendUazapiText(token, item.telefone_grupo, item.mensagem_relatorio);
                relatorioSucesso = true;
            } catch (err: any) {
                erroRelatorio = err.message || "Erro no relatório";
                console.error("Falha ao disparar mensagem_relatorio:", err);
            }
        }

        // Enviar melina apenas se ainda não foi enviada
        if (!melinaSucesso && item.mensagem_melina) {
            try {
                if (item.mensagem_relatorio && !item["mensagem_relatório_enviada"]) {
                    await new Promise((r) => setTimeout(r, 1500));
                }
                await sendUazapiText(token, item.telefone_grupo, item.mensagem_melina);
                melinaSucesso = true;
            } catch (err: any) {
                erroMelina = err.message || "Erro na melina";
                console.error("Falha ao disparar mensagem_melina:", err);
            }
        }

        const updates: Partial<ControleRelatorioMelinaItem> = {
            "mensagem_relatório_enviada": relatorioSucesso,
            mensagem_melina_enviada: melinaSucesso,
            horario_mensagem_relatorio_enviada: relatorioSucesso ? nowIso : (item.horario_mensagem_relatorio_enviada || nowIso),
            horario_mensagem_melina_enviada: melinaSucesso ? nowIso : (item.horario_mensagem_melina_enviada || nowIso)
        };

        await supabase
            .from("controle_relatorio_melina")
            .update(updates)
            .eq("id", id);

        if (!relatorioSucesso || !melinaSucesso) {
            const detalhe = [
                !relatorioSucesso ? `Relatório: ${erroRelatorio || 'Falhou'}` : null,
                !melinaSucesso ? `Melina: ${erroMelina || 'Falhou'}` : null
            ].filter(Boolean).join(" | ");

            return {
                success: false,
                error: `Falha no envio (${detalhe})`,
                relatorioSucesso,
                melinaSucesso
            };
        }

        return {
            success: true,
            relatorioSucesso: true,
            melinaSucesso: true
        };
    } catch (e: any) {
        console.error("dispararRelatorioMelinaItemAction error:", e);
        return { success: false, error: e.message || "Erro interno ao processar disparo." };
    }
}

// 9. Disparo em lote dos pendentes/falhas
export async function dispararLoteRelatoriosMelinaAction(ids: number[]) {
    try {
        let sucessos = 0;
        let falhas = 0;
        const erros: string[] = [];

        for (const id of ids) {
            const res = await dispararRelatorioMelinaItemAction(id);
            if (res.success) {
                sucessos++;
            } else {
                falhas++;
                erros.push(`ID ${id}: ${res.error}`);
            }
            await new Promise((r) => setTimeout(r, 1000));
        }

        return {
            success: true,
            sucessos,
            falhas,
            erros
        };
    } catch (e: any) {
        return { success: false, error: e.message || "Erro no disparo em lote." };
    }
}

// 10. Deletar registro
export async function deleteRelatorioMelinaItemAction(id: number) {
    try {
        const { error } = await supabase
            .from("controle_relatorio_melina")
            .delete()
            .eq("id", id);

        if (error) throw error;
        return { success: true };
    } catch (e: any) {
        return { success: false, error: e.message || "Erro ao deletar registro." };
    }
}

// 11. Continuar disparos pelo fluxo do n8n (verificação humana).
// O próprio fluxo confere o que já foi enviado hoje e não repete cliente.
const N8N_WEBHOOK_DISPARA_RELATORIO_MELINA =
    process.env.N8N_WEBHOOK_DISPARA_RELATORIO_MELINA ||
    "https://criadordigital-n8n-webhook.5rqumh.easypanel.host/webhook/dispara-relatorio-melina";

export async function continuarDisparosRelatorioMelinaAction(solicitadoPor?: string | null) {
    const payload = {
        origem: "painel-lista-carros",
        solicitado_por: solicitadoPor || null,
        data: toBrDateKey(new Date().toISOString()),
        solicitado_em: new Date().toISOString(),
    };

    // O fluxo pode demorar para terminar todos os disparos; não esperamos ele acabar.
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 15000);

    try {
        let res = await fetch(N8N_WEBHOOK_DISPARA_RELATORIO_MELINA, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload),
            signal: controller.signal,
            cache: "no-store",
        });

        // Webhook do n8n configurado só para GET responde 404 ao POST
        if (res.status === 404) {
            const qs = new URLSearchParams(
                Object.entries(payload).map(([k, v]) => [k, String(v ?? "")])
            ).toString();
            res = await fetch(`${N8N_WEBHOOK_DISPARA_RELATORIO_MELINA}?${qs}`, {
                method: "GET",
                signal: controller.signal,
                cache: "no-store",
            });
        }

        if (!res.ok) {
            const text = await res.text().catch(() => "");
            throw new Error(`n8n respondeu HTTP ${res.status}${text ? `: ${text.slice(0, 300)}` : ""}`);
        }

        return { success: true, emAndamento: false };
    } catch (e: any) {
        if (e?.name === "AbortError") {
            // O n8n recebeu e ainda está processando: os disparos seguem no fluxo.
            return { success: true, emAndamento: true };
        }
        return { success: false, error: e.message || "Erro ao acionar o fluxo de disparos." };
    } finally {
        clearTimeout(timeoutId);
    }
}
