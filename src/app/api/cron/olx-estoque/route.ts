import { NextRequest, NextResponse } from "next/server";
import { supabase } from "@/lib/supabase";

const OLX_WEBHOOK_URL = "https://n8n-webhook.vpsdesignonline.com.br/webhook/estoque-api-olx";

/**
 * Cron diário (05:00 BRT / 08:00 UTC) para disparar atualização do estoque OLX
 * para todos os clientes ativos com integração OLX configurada.
 */
export async function GET(req: NextRequest) {
    try {
        const host = req.headers.get("x-forwarded-host") || req.headers.get("host") || "localhost:3000";
        const proto = req.headers.get("x-forwarded-proto") || (host.includes("localhost") ? "http" : "https");
        const baseUrl = process.env.NEXT_PUBLIC_APP_URL || `${proto}://${host}`;
        const baseCallbackUrl = `${baseUrl.replace(/\/$/, "")}/api/webhooks/olx-estoque`;

        const { data: clients, error } = await supabase
            .from("clientes")
            .select("id,name,cliente_ativo,integracao_tipo,olx_auth")
            .eq("integracao_tipo", "OLX");

        if (error) {
            return NextResponse.json({ error: error.message }, { status: 500 });
        }

        const activeOlxClients = (clients || []).filter(
            (c: any) => c.cliente_ativo !== false && c.olx_auth && String(c.olx_auth).trim() !== ""
        );

        const results: Array<{ cliente: string; ok: boolean; status?: number; error?: string }> = [];

        for (const client of activeOlxClients) {
            try {
                await supabase
                    .from("clientes")
                    .update({ olx_status_sync: "atualizando" })
                    .eq("id", client.id);

                const callbackUrl = `${baseCallbackUrl}?cliente=${encodeURIComponent(client.name)}&auth=${encodeURIComponent(client.olx_auth)}`;
                const res = await fetch(OLX_WEBHOOK_URL, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({
                        cliente: client.name,
                        auth: client.olx_auth,
                        callback_url: callbackUrl,
                    }),
                });

                results.push({ cliente: client.name, ok: res.ok, status: res.status });
            } catch (err: any) {
                results.push({ cliente: client.name, ok: false, error: err?.message });
            }
        }

        return NextResponse.json({
            success: true,
            callback_url: baseCallbackUrl,
            disparados: results.length,
            results,
        });
    } catch (e: any) {
        console.error("[Cron OLX Estoque] Erro:", e);
        return NextResponse.json({ error: e?.message || "Erro interno" }, { status: 500 });
    }
}
