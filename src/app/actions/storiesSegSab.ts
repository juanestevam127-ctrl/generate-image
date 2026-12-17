"use server";

import { NOCO_URL, NOCO_TOKEN, NOCO_TABLES } from "@/lib/nocoClient";

export interface StorySegSabRecord {
    id: number;
    created_at: string;
    data_postagem: string;
    nome_empresa: string;
    link_imagem: string | null;
    postado_facebook: boolean;
    postado_instagram: boolean;
}

export async function fetchStoriesSegSabAction(): Promise<{
    success: boolean;
    data?: StorySegSabRecord[];
    error?: string;
}> {
    try {
        const tableId = NOCO_TABLES.design_online_stories_seg_sab;
        const allRows: any[] = [];
        const pageSize = 1000;
        let offset = 0;

        while (true) {
            const url = `${NOCO_URL}/api/v2/tables/${tableId}/records?limit=${pageSize}&offset=${offset}&sort=-Id`;
            const res = await fetch(url, {
                headers: {
                    "xc-token": NOCO_TOKEN,
                    "Content-Type": "application/json",
                },
                cache: "no-store",
            });

            if (!res.ok) {
                const errText = await res.text();
                throw new Error(`NocoDB error ${res.status}: ${errText.slice(0, 200)}`);
            }

            const json = await res.json();
            const list = json.list || [];
            allRows.push(...list);

            if (list.length < pageSize || json.pageInfo?.isLastPage) {
                break;
            }
            offset += pageSize;
            if (offset >= 5000) break;
        }

        const normalized: StorySegSabRecord[] = allRows.map((row: any) => {
            const createdRaw = row.CreatedAt || row.created_at || "";
            const dateFromCreated = typeof createdRaw === "string" && createdRaw.length >= 10 ? createdRaw.slice(0, 10) : "";
            const dataPostagem =
                typeof row.data_postagem === "string" && row.data_postagem.trim().length >= 10
                    ? row.data_postagem.trim().slice(0, 10)
                    : dateFromCreated;

            return {
                id: Number(row.Id ?? row.id ?? 0),
                created_at: createdRaw,
                data_postagem: dataPostagem,
                nome_empresa: String(row.nome_empresa || "").trim() || "Sem Cliente",
                link_imagem: typeof row.link_imagem === "string" && row.link_imagem.trim() ? row.link_imagem.trim() : null,
                postado_facebook: row.postado_facebook === true,
                postado_instagram: row.postado_instagram === true,
            };
        });

        return { success: true, data: normalized };
    } catch (err: any) {
        console.error("Erro ao buscar stories Segunda e Sábado:", err);
        return { success: false, error: err?.message || "Erro ao consultar tabela de stories." };
    }
}
