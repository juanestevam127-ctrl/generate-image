"use client";

import { useEffect, useState } from "react";
import { fetchImportQueueAction } from "@/app/actions/importQueue";
import { Loader2, RefreshCw, PlusCircle, AlertCircle, CheckCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

export function TaskQueueUI({ 
    onImportTask,
    lockedClientId
}: { 
    onImportTask: (task: any, clientId: string) => void,
    lockedClientId: string | null
}) {
    const [queue, setQueue] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const loadQueue = async () => {
        setLoading(true);
        setError(null);
        try {
            const res = await fetchImportQueueAction();
            if (res.success && res.data) {
                setQueue(res.data);
            } else {
                setError(res.error || "Erro ao carregar fila");
            }
        } catch (e: any) {
            setError(e.message);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadQueue();
    }, []);

    if (loading) {
        return (
            <section className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg flex flex-col items-center justify-center py-10 text-light-primary shadow-xs">
                <Loader2 className="w-7 h-7 animate-spin mb-3" />
                <p className="font-body text-body-sm text-light-on-surface-variant">Sincronizando tarefas do ClickUp...</p>
            </section>
        );
    }

    if (error) {
        return (
            <section className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg flex flex-col items-center justify-center py-8 text-light-error shadow-xs">
                <AlertCircle className="w-8 h-8 mb-3" />
                <p className="font-body text-body-sm text-center max-w-sm">{error}</p>
                <button
                    type="button"
                    onClick={loadQueue}
                    className="mt-4 inline-flex items-center gap-1.5 px-gutter-md py-gutter-sm rounded border border-light-error/30 bg-light-error-container text-light-on-error-container font-label text-label-sm hover:opacity-90 transition-opacity"
                >
                    <RefreshCw className="w-4 h-4" /> Tentar Novamente
                </button>
            </section>
        );
    }

    if (queue.length === 0) {
        return (
            <section className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg flex flex-col items-center justify-center py-8 text-light-on-surface-variant shadow-xs">
                <p className="font-body text-body-md">Nenhuma tarefa com status &quot;Falta Arte | Edição&quot; no ClickUp.</p>
                <button
                    type="button"
                    onClick={loadQueue}
                    className="mt-4 inline-flex items-center gap-1.5 px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface text-light-on-surface hover:bg-light-surface-container font-label text-label-sm transition-colors"
                >
                    <RefreshCw className="w-4 h-4 text-light-primary" /> Atualizar Fila
                </button>
            </section>
        );
    }

    return (
        <section className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-gutter-md">
                <div className="flex items-center gap-gutter-sm">
                    <span className="w-2.5 h-2.5 rounded-full bg-light-error" aria-hidden="true" />
                    <h2 className="font-headline text-headline-md text-light-on-surface">
                        Fila de Demanda: Falta Arte
                    </h2>
                </div>
                <button
                    type="button"
                    onClick={loadQueue}
                    className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface text-light-on-surface hover:bg-light-surface-container font-label text-label-lg transition-colors duration-state-change"
                >
                    <RefreshCw className="w-4 h-4 text-light-primary" />
                    <span>Atualizar</span>
                </button>
            </div>

            {lockedClientId && (
                <div role="status" className="flex items-center gap-gutter-sm px-gutter-md py-gutter-sm rounded border border-warning bg-warning-container text-on-warning-container">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <p className="font-label text-label-lg">
                        Você tem itens na tabela. Conclua ou limpe a tabela para importar tarefas de outros clientes.
                    </p>
                </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-gutter-md">
                {queue.map((group, idx) => {
                    const isLockedOut = lockedClientId && group.tasks.some((t: any) => t.clientId) && group.tasks[0].clientId !== lockedClientId;

                    return (
                        <article
                            key={idx}
                            className={`bg-light-surface-container-low border border-light-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-sm ${isLockedOut ? 'opacity-55' : ''}`}
                        >
                            <div className="flex items-center justify-between gap-gutter-sm pb-gutter-xs border-b border-light-outline-variant">
                                <h3 className="font-label text-label-lg text-light-on-surface truncate">
                                    {group.clientName}
                                </h3>
                                <span className="font-mono text-mono-sm px-gutter-sm py-0.5 rounded-full bg-light-primary-soft text-light-primary tabular-nums shrink-0">
                                    {group.tasks.length}
                                </span>
                            </div>
                            <div className="flex flex-col gap-gutter-sm max-h-[300px] overflow-y-auto custom-scrollbar pr-0.5">
                                {group.tasks.map((task: any) => (
                                    <div key={task.clickupTaskId} className="bg-light-surface border border-light-outline-variant rounded p-gutter-sm flex flex-col gap-gutter-xs">
                                        <p className="font-label text-label-sm text-light-on-surface leading-snug">
                                            {task.taskName}
                                        </p>
                                        {task.preco && (
                                            <p className="font-mono text-mono-sm text-light-primary">
                                                R$ {task.preco}
                                            </p>
                                        )}
                                        <p className="inline-flex items-center gap-1 font-label text-[11px] text-on-success-container">
                                            <CheckCircle className="w-3.5 h-3.5 text-success shrink-0" />
                                            <span>Imagens disponíveis no banco</span>
                                        </p>
                                        <button
                                            type="button"
                                            disabled={isLockedOut || !task.clientId}
                                            onClick={() => onImportTask(task, task.clientId)}
                                            title={!task.clientId ? "Cliente não encontrado no sistema" : isLockedOut ? "Finalize a tabela atual primeiro" : "Importar tarefa"}
                                            className="mt-1 w-full inline-flex items-center justify-center gap-1.5 px-gutter-sm py-1.5 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface hover:border-light-primary hover:bg-light-primary-soft hover:text-light-primary font-label text-label-sm transition-colors disabled:opacity-45 disabled:cursor-not-allowed"
                                        >
                                            <PlusCircle className="w-3.5 h-3.5" />
                                            <span>Importar para Tabela</span>
                                        </button>
                                    </div>
                                ))}
                            </div>
                        </article>
                    );
                })}
            </div>
        </section>
    );
}
