import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

/**
 * Callback chamado pelo n8n ao finalizar a extração de estoque da OLX.
 * Aceita:
 *  - Body JSON: { cliente, auth, veiculos: [...] } ou { cliente, auth, data: [...] }
 *  - Ou body JSON sendo diretamente o array [...] com query params ?cliente=...&auth=...
 */
export async function POST(req: NextRequest) {
    try {
        const { searchParams } = new URL(req.url);
        const rawBody = await req.json();

        let clienteName = searchParams.get("cliente") || "";
        let authToken = searchParams.get("auth") || "";
        let vehicles: any[] = [];

        if (Array.isArray(rawBody)) {
            vehicles = rawBody;
            if (!clienteName && rawBody[0]?.loja) {
                clienteName = String(rawBody[0].loja);
            }
        } else if (rawBody && typeof rawBody === "object") {
            clienteName = rawBody.cliente || rawBody.client || clienteName;
            authToken = rawBody.auth || rawBody.olx_auth || authToken;
            if (Array.isArray(rawBody.veiculos)) {
                vehicles = rawBody.veiculos;
            } else if (Array.isArray(rawBody.data)) {
                vehicles = rawBody.data;
            } else if (Array.isArray(rawBody.items)) {
                vehicles = rawBody.items;
            }
        }

        if (!clienteName && !authToken) {
            return NextResponse.json(
                { error: "Informe 'cliente' ou 'auth' no payload ou query string." },
                { status: 400 }
            );
        }

        // Busca o cliente no NocoDB
        const { data: clients, error } = await supabase
            .from("clientes")
            .select("id,name,olx_auth,integracao_tipo")
            .eq("integracao_tipo", "OLX");

        if (error) {
            return NextResponse.json({ error: error.message }, { status: 500 });
        }

        const norm = (s: string) => String(s || "").trim().toLowerCase();
        const targetClient = (clients || []).find((c: any) => {
            if (authToken && c.olx_auth && String(c.olx_auth).trim() === String(authToken).trim()) {
                return true;
            }
            if (clienteName && norm(c.name) === norm(clienteName)) {
                return true;
            }
            return false;
        });

        if (!targetClient) {
            return NextResponse.json(
                { error: `Cliente OLX não encontrado para cliente='${clienteName}'.` },
                { status: 404 }
            );
        }

        if (targetClient.olx_auth && authToken && String(targetClient.olx_auth).trim() !== String(authToken).trim()) {
            return NextResponse.json({ error: "Auth inválido para este cliente." }, { status: 401 });
        }

        const nowIso = new Date().toISOString();
        const validVehicles = vehicles.filter((v) => !v?.status || String(v.status).toLowerCase() === "ok");

        const { error: updateError } = await supabase
            .from("clientes")
            .update({
                olx_estoque_cache: JSON.stringify(validVehicles),
                olx_ultima_atualizacao: nowIso,
                olx_status_sync: "idle",
            })
            .eq("id", targetClient.id);

        if (updateError) {
            return NextResponse.json({ error: updateError.message }, { status: 500 });
        }

        return NextResponse.json({
            success: true,
            cliente: targetClient.name,
            total_recebido: validVehicles.length,
            atualizado_em: nowIso,
        });
    } catch (e: any) {
        console.error("[Webhook OLX Estoque] Erro:", e);
        return NextResponse.json({ error: e?.message || "Erro interno" }, { status: 500 });
    }
}
