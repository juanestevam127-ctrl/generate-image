"use server";
import { supabase } from "@/lib/supabase";
import { unstable_noStore as noStore } from "next/cache";

const CLICKUP_TOKEN = process.env.CLICKUP_TOKEN || "pk_176588553_JHHVMSEUND8MFYUW4S6QNQKK8QW1F9LN";
const CLIENTES_LIST_ID = "900101297340";
const GOS_LIST_ID = "901306161617";

export async function getClickupClientsAction() {
    try {
        let allTasks: any[] = [];
        let page = 0;
        let hasMore = true;

        while (hasMore) {
            const res = await fetch(`https://api.clickup.com/api/v2/list/${CLIENTES_LIST_ID}/task?archived=false&page=${page}`, {
                method: 'GET',
                headers: {
                    'Authorization': CLICKUP_TOKEN,
                    'Content-Type': 'application/json'
                },
                next: { revalidate: 60 } // Cache for 60s
            });

            if (!res.ok) throw new Error("Failed to fetch from ClickUp");
            
            const data = await res.json();
            const tasks = data.tasks || [];
            allTasks = [...allTasks, ...tasks];

            if (data.last_page) {
                hasMore = false;
            } else if (tasks.length === 0) {
                hasMore = false;
            } else {
                page++;
            }
        }

        const clients = allTasks.map((t: any) => ({
            id: t.id,
            name: t.name
        }));

        // Sort alphabetically
        clients.sort((a: any, b: any) => a.name.localeCompare(b.name));

        return { success: true, data: clients };
    } catch (e: any) {
        return { success: false, error: e.message };
    }
}

export async function createClickupTaskAction(params: {
    nomeVeiculo: string;
    cor: string;
    ano: string;
    precoFormatado: string; // Ex: R$99.990
    clienteClickupId: string;
    observacoesGOS?: string;
    contemVideo?: boolean;
}) {
    try {
        // Formata o nome "VEICULO COR ANO"
        const taskName = `${params.nomeVeiculo} ${params.cor} ${params.ano}`.toUpperCase();

        // Tenta parsear o preço (remove R$, pontos de milhar, troca vírgula por ponto)
        let precoNumerico = 0;
        if (params.precoFormatado) {
            const limpo = params.precoFormatado.replace(/[R$\s.]/g, '').replace(',', '.');
            precoNumerico = parseFloat(limpo) || 0;
        }

        const formatoLabels = ["cd18d768-d9ae-4391-a517-d7635782cd43"]; // "Arte"
        if (params.contemVideo) {
            formatoLabels.push("979bfaf9-21e3-4e16-b539-573b82bd53be"); // "Video"
        }

        const custom_fields: any[] = [
            {
                // Preço
                id: "bb59624a-e911-4831-94e5-f77b50ed8e19",
                value: precoNumerico
            },
            {
                // Formato
                id: "d75481ec-10fc-46e3-8a69-4f632c88e749",
                value: formatoLabels
            },
            {
                // CLIENTE (Task Relationship)
                id: "1bbe66ba-1e2a-4827-b1c2-75c5c615de51",
                value: {
                    add: [params.clienteClickupId]
                }
            },
            {
                // Postar no Story
                id: "1d74654f-138f-4bbe-962c-29de9c795d58",
                value: true
            }
        ];

        if (params.observacoesGOS) {
            custom_fields.push({
                // Observações - GOS
                id: "cf65e83a-e4b3-4ac7-ae3c-3e76ba56a34e",
                value: params.observacoesGOS
            });
        }

        const body = {
            name: taskName,
            status: "FALTA ARTE | EDIÇÃO",
            custom_fields
        };

        let res: Response | null = null;
        let errText = "";
        for (let attempt = 0; attempt < 3; attempt++) {
            res = await fetch(`https://api.clickup.com/api/v2/list/${GOS_LIST_ID}/task`, {
                method: 'POST',
                headers: {
                    'Authorization': CLICKUP_TOKEN,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify(body)
            });

            if (res.ok) break;
            errText = await res.text();
            if (res.status === 429 && attempt < 2) {
                const waitMs = (attempt + 1) * 4000;
                console.warn(`ClickUp 429 Rate Limit, aguardando ${waitMs}ms antes de tentar novamente...`);
                await new Promise((r) => setTimeout(r, waitMs));
                continue;
            }
            break;
        }

        if (!res || !res.ok) {
            console.warn("ClickUp Create Error, acionando fallback n8n:", res?.status, errText);
            const fallbackRes = await fetch("https://wordpress-n8n-webhook.5rqumh.easypanel.host/webhook/clickup-criar-tarefa", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(body),
            });

            if (fallbackRes.ok) {
                const fbData = await fallbackRes.json().catch(() => ({}));
                const fbTaskId = fbData?.taskId || fbData?.id || fbData?.data?.id || fbData?.data?.taskId || "";
                return { success: true, data: { taskId: fbTaskId } };
            }

            const fbErr = await fallbackRes.text().catch(() => "");
            throw new Error(`Falha ao criar tarefa no ClickUp (HTTP ${res?.status ?? 500}) e no fallback n8n (HTTP ${fallbackRes.status}): ${fbErr.slice(0, 200)}`);
        }

        const data = await res.json();
        return { success: true, data: { taskId: data.id } };

    } catch (e: any) {
        return { success: false, error: e.message };
    }
}

export async function getGosTasksAction() {
    try {
        let allTasks: any[] = [];
        const BATCH_SIZE = 10;
        const MAX_PAGES = 30; // Até 3.000 tarefas recentes (cobre com folga todos os veículos ativos e anunciados)
        let stop = false;

        for (let batch = 0; batch < MAX_PAGES / BATCH_SIZE; batch++) {
            const pageIndices = Array.from({ length: BATCH_SIZE }, (_, i) => batch * BATCH_SIZE + i);
            
            const results = await Promise.all(
                pageIndices.map(async (page) => {
                    try {
                        const res = await fetch(`https://api.clickup.com/api/v2/list/${GOS_LIST_ID}/task?archived=false&include_closed=true&page=${page}&order_by=updated`, {
                            method: 'GET',
                            headers: {
                                'Authorization': CLICKUP_TOKEN,
                                'Content-Type': 'application/json'
                            }
                        });
                        if (!res.ok) return { tasks: [], last_page: true };
                        return await res.json();
                    } catch (e) {
                        return { tasks: [], last_page: true };
                    }
                })
            );

            for (const r of results) {
                const tasks = r.tasks || [];
                allTasks.push(...tasks);
                if (r.last_page || tasks.length === 0) {
                    stop = true;
                }
            }

            if (stop) break;
        }

        const formattedTasks = allTasks.map(t => {
            const clientField = t.custom_fields?.find((cf: any) => cf.id === "1bbe66ba-1e2a-4827-b1c2-75c5c615de51");
            const clientId = clientField?.value ? clientField.value[0]?.id : null;

            return {
                id: t.id,
                name: t.name,
                status: t.status?.status,
                statusColor: t.status?.color,
                assignees: t.assignees?.map((a: any) => ({ id: a.id, username: a.username, initials: a.initials, color: a.color })) || [],
                clientId: clientId
            };
        });

        return { success: true, data: formattedTasks };
    } catch (e: any) {
        return { success: false, error: e.message };
    }
}

export async function getClickupListStatusesAction() {
    try {
        const res = await fetch(`https://api.clickup.com/api/v2/list/${GOS_LIST_ID}`, {
            method: 'GET',
            headers: {
                'Authorization': CLICKUP_TOKEN,
                'Content-Type': 'application/json'
            }
        });

        if (!res.ok) throw new Error("Failed to fetch list details");
        
        const data = await res.json();
        return { success: true, statuses: data.statuses };
    } catch (e: any) {
        return { success: false, error: e.message };
    }
}

export async function updateClickupTaskStatusAction(taskId: string, status: string) {
    try {
        const res = await fetch(`https://api.clickup.com/api/v2/task/${taskId}`, {
            method: 'PUT',
            headers: {
                'Authorization': CLICKUP_TOKEN,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ status })
        });

        if (!res.ok) throw new Error("Failed to update status");
        
        return { success: true };
    } catch (e: any) {
        return { success: false, error: e.message };
    }
}



export async function uploadStoryToClickupAction(taskId: string, imageUrl: string) {
    try {
        
        const STORIES_FIELD_ID = 'c3825f6c-e9d3-428f-a424-758fa44110ff';
        const WORKSPACE_ID = '9007045623';

        // Step 0: Check and clear existing images in the Stories field
        const taskRes = await fetch(`https://api.clickup.com/api/v2/task/${taskId}`, {
            headers: { 'Authorization': CLICKUP_TOKEN, 'Content-Type': 'application/json' }
        });
        if (taskRes.ok) {
            const taskData = await taskRes.json();
            const storiesField = taskData.custom_fields?.find((f: any) => f.id === STORIES_FIELD_ID);
            if (storiesField && storiesField.value && Array.isArray(storiesField.value) && storiesField.value.length > 0) {
                // Remove existing image
                await fetch(`https://api.clickup.com/api/v2/task/${taskId}/field/${STORIES_FIELD_ID}`, {
                    method: 'DELETE',
                    headers: { 'Authorization': CLICKUP_TOKEN, 'Content-Type': 'application/json' }
                });
            }
        }


        // Step 1: Download the image
        const imageRes = await fetch(imageUrl);
        if (!imageRes.ok) throw new Error('Failed to download image from R2');
        const buffer = await imageRes.arrayBuffer();
        const contentType = imageRes.headers.get('content-type') || 'image/jpeg';
        const ext = contentType.includes('png') ? 'png' : 'jpg';

        // Step 2: Upload to ClickUp workspace custom field attachments (v3)
        const fd = new FormData();
        const blob = new Blob([buffer], { type: contentType });
        fd.append('attachment', blob, `story.${ext}`);

        const uploadRes = await fetch(
            `https://api.clickup.com/api/v3/workspaces/${WORKSPACE_ID}/custom_fields/${STORIES_FIELD_ID}/attachments`,
            {
                method: 'POST',
                headers: { 'Authorization': CLICKUP_TOKEN },
                body: fd as any
            }
        );

        if (!uploadRes.ok) throw new Error('Upload failed: ' + await uploadRes.text());
        const uploadData = await uploadRes.json();

        const attachmentId = uploadData.id;
        if (!attachmentId) throw new Error('No attachment ID returned: ' + JSON.stringify(uploadData));

        // Step 3: Associate the attachment ID to the task custom field (v2)
        const fieldRes = await fetch(
            `https://api.clickup.com/api/v2/task/${taskId}/field/${STORIES_FIELD_ID}`,
            {
                method: 'POST',
                headers: {
                    'Authorization': CLICKUP_TOKEN,
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({ value: [attachmentId] })
            }
        );

        if (!fieldRes.ok) throw new Error('Field update failed: ' + await fieldRes.text());

        return { success: true, attachmentId };
    } catch (e: any) {
        console.error('ClickUp Story Upload Error:', e);
        return { success: false, error: e.message };
    }
}

export async function findClickupTaskForVehicleAction(clienteId: string, veiculoGerado: string) {
    noStore();
    try {
        // Obter cliente e verificar se possui clientes irmãos (mesmo clickup_tarefa_id ou base name)
        const { data: currentClient } = await supabase
            .from('clientes')
            .select('id, name, clickup_tarefa_id')
            .eq('id', clienteId)
            .single();

        let clientIdsToSearch = [clienteId];
        if (currentClient?.clickup_tarefa_id) {
            const { data: sisterClients } = await supabase
                .from('clientes')
                .select('id')
                .eq('clickup_tarefa_id', currentClient.clickup_tarefa_id);
            if (sisterClients && sisterClients.length > 0) {
                clientIdsToSearch = Array.from(new Set([clienteId, ...sisterClients.map((c: any) => c.id)]));
            }
        }

        const { data: veiculos } = await supabase
            .from('VeiculoOperador')
            .select('id, clickupTaskId, dados')
            .in('clienteId', clientIdsToSearch)
            .not('clickupTaskId', 'is', null)
            .order('createdAt', { ascending: false });

        if (!veiculos || veiculos.length === 0) return { success: false, error: 'No tasks found' };

        const veiculoFormatado = String(veiculoGerado).trim().toUpperCase().replace(/\s+/g, ' ');

        const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

        const extractVehicleFields = (v: any) => {
            const d = v.dados || {};
            const nomeField =
                d['Nome do Veiculo'] ||
                d['Nome do Veículo'] ||
                d['nome'] ||
                d['veiculo'] ||
                d['veículo'] ||
                d['modelo'] ||
                d['Título'] ||
                '';
            const anoField = d['Ano'] || d['ano'] || d['Ano Modelo'] || '';
            const corField = d['Cor'] || d['cor'] || '';
            const marcaField = d['Marca'] || d['marca'] || '';

            const nomeUpper = String(nomeField).trim().toUpperCase().replace(/\s+/g, ' ');
            const anoUpper = String(anoField).trim().toUpperCase().replace(/\s+/g, ' ');
            const corUpper = String(corField).trim().toUpperCase().replace(/\s+/g, ' ');
            const marcaUpper = String(marcaField).trim().toUpperCase().replace(/\s+/g, ' ');

            const candidates = [
                [nomeUpper, anoUpper, corUpper].filter(Boolean).join(' '),
                [nomeUpper, anoUpper].filter(Boolean).join(' '),
                [marcaUpper, nomeUpper, anoUpper, corUpper].filter(Boolean).join(' '),
                [marcaUpper, nomeUpper, anoUpper].filter(Boolean).join(' '),
                [marcaUpper, nomeUpper].filter(Boolean).join(' '),
                nomeUpper
            ].filter(Boolean);

            return { nomeUpper, anoUpper, corUpper, marcaUpper, candidates };
        };

        // 1. Prioridade máxima: correspondência exata com o nome composto (ex: "R3 2022", "CIVIC 2020 PRETO", etc.)
        const exactComposedMatch = (veiculos as any[]).find((v: any) => {
            const { candidates } = extractVehicleFields(v);
            return candidates.some(c => c === veiculoFormatado);
        });
        if (exactComposedMatch) return { success: true, clickupTaskId: exactComposedMatch.clickupTaskId };

        // 2. Prioridade: correspondência por palavra inteira do nome do veículo (suporta nomes curtos de 2+ chars como R3, KA, UP, C3, X1, Q3)
        // Preferindo quando o ano também bate (caso o cliente tenha 2 veículos iguais de anos diferentes)
        const wordMatches = (veiculos as any[]).filter((v: any) => {
            const { nomeUpper } = extractVehicleFields(v);
            if (nomeUpper.length < 2) return false;
            const regex = new RegExp(`(^|[^A-Z0-9])${escapeRegex(nomeUpper)}([^A-Z0-9]|$)`);
            return regex.test(veiculoFormatado);
        });

        if (wordMatches.length > 0) {
            const withYearMatch = wordMatches.find((v: any) => {
                const { anoUpper } = extractVehicleFields(v);
                return anoUpper.length >= 4 && veiculoFormatado.includes(anoUpper);
            });
            const chosen = withYearMatch || wordMatches[0];
            return { success: true, clickupTaskId: chosen.clickupTaskId };
        }

        // 3. Prioridade: Casamento por substring pelo campo específico de nome/modelo do veículo (>= 3 chars)
        const exactFieldMatch = (veiculos as any[]).find((v: any) => {
            const { nomeUpper } = extractVehicleFields(v);
            if (nomeUpper.length >= 3 && (veiculoFormatado.includes(nomeUpper) || nomeUpper.includes(veiculoFormatado))) {
                return true;
            }
            return false;
        });

        if (exactFieldMatch) return { success: true, clickupTaskId: exactFieldMatch.clickupTaskId };

        // 4. Fallback: Qualquer valor com tamanho > 3 que seja relevante (excluindo anos e cores pequenas)
        const match = (veiculos as any[]).find((v: any) => {
            const values = Object.values(v.dados || {}).map(val => String(val).trim().toUpperCase());
            return values.some(val => val.length > 3 && !/^\d{4}$/.test(val) && (veiculoFormatado.includes(val) || val.includes(veiculoFormatado)));
        });

        if (match) return { success: true, clickupTaskId: match.clickupTaskId };
        return { success: false, error: 'Vehicle not found' };
    } catch (e: any) {
        return { success: false, error: e.message };
    }
}

export async function getClickupTaskAction(taskId: string) {
    try {
        const res = await fetch(`https://api.clickup.com/api/v2/task/${taskId}`, {
            method: 'GET',
            headers: { 'Authorization': CLICKUP_TOKEN }
        });
        if (!res.ok) throw new Error('Failed to fetch task');
        const data = await res.json();
        return { success: true, data };
    } catch (e: any) {
        return { success: false, error: e.message };
    }
}


export async function updateClickupTaskDataAction(taskId: string, params: {
    nomeVeiculo: string;
    cor: string;
    ano: string;
    precoFormatado: string;
    observacoesGOS?: string;
}) {
    try {
        const taskName = `${params.nomeVeiculo} ${params.cor} ${params.ano}`.toUpperCase().trim();

        let precoNumerico = 0;
        if (params.precoFormatado) {
            const limpo = params.precoFormatado.replace(/[R$\s.]/g, "").replace(",", ".");
            precoNumerico = parseFloat(limpo) || 0;
        }

        const nameRes = await fetch(`https://api.clickup.com/api/v2/task/${taskId}`, {
            method: "PUT",
            headers: {
                "Authorization": CLICKUP_TOKEN,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                name: taskName,
                description: params.observacoesGOS || ""
            })
        });
        if (!nameRes.ok) throw new Error("Falha ao atualizar nome no ClickUp: " + await nameRes.text());
        
        const taskData = await nameRes.json();

        const PRECO_FIELD_ID = "bb59624a-e911-4831-94e5-f77b50ed8e19";
        const priceRes = await fetch(`https://api.clickup.com/api/v2/task/${taskId}/field/${PRECO_FIELD_ID}`, {
            method: "POST",
            headers: {
                "Authorization": CLICKUP_TOKEN,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ value: precoNumerico })
        });
        if (!priceRes.ok) throw new Error("Falha ao atualizar preço no ClickUp: " + await priceRes.text());

        // Question 2 Logic: Check status and clear Stories field if applicable
        const currentStatus = taskData.status?.status?.toLowerCase();
        
        if (currentStatus === "falta anuncio" || currentStatus === "falta anúncio" || currentStatus === "falta arte | edição" || currentStatus === "falta arte | edicao") {
            const STORIES_FIELD_ID = 'c3825f6c-e9d3-428f-a424-758fa44110ff';
            const storiesField = taskData.custom_fields?.find((f: any) => f.id === STORIES_FIELD_ID);
            
            if (storiesField && storiesField.value && Array.isArray(storiesField.value) && storiesField.value.length > 0) {
                // Clear the stories field
                await fetch(`https://api.clickup.com/api/v2/task/${taskId}/field/${STORIES_FIELD_ID}`, {
                    method: 'DELETE',
                    headers: { 'Authorization': CLICKUP_TOKEN, 'Content-Type': 'application/json' }
                });
            }

            // Change back to "falta arte | edição" if it was "falta anuncio"
            if (currentStatus === "falta anuncio" || currentStatus === "falta anúncio") {
                await updateClickupTaskStatusAction(taskId, "falta arte | edição");
            }
        }

        return { success: true };
    } catch (e: any) {
        console.error("ClickUp Update Error:", e);
        return { success: false, error: e.message };
    }
}



export async function getClickupTasksStatusesAction(taskIds: string[]) {
    try {
        if (!taskIds || taskIds.length === 0) return { success: true, data: {} };
        const results: Record<string, { status: string; statusColor?: string }> = {};

        // Fetch task info in parallel batches of 5 to avoid rate-limiting
        const chunks: string[][] = [];
        for (let i = 0; i < taskIds.length; i += 5) {
            chunks.push(taskIds.slice(i, i + 5));
        }

        for (const chunk of chunks) {
            await Promise.all(chunk.map(async (id) => {
                try {
                    const res = await fetch(`https://api.clickup.com/api/v2/task/${id}`, {
                        headers: { "Authorization": CLICKUP_TOKEN }
                    });
                    if (res.ok) {
                        const data = await res.json();
                        results[id] = {
                            status: data.status?.status || "desconhecido",
                            statusColor: data.status?.color
                        };
                    }
                } catch (e) {}
            }));
        }

        return { success: true, data: results };
    } catch (e: any) {
        return { success: false, error: e.message };
    }
}
