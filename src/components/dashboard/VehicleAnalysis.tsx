import React from 'react';
import { Truck, Image, ArrowDown, ArrowUp, Users } from 'lucide-react';
import { VehicleStats, VehicleClientStats, VehicleSummary } from '@/lib/dashboardQueries';

interface VehicleAnalysisProps {
    data: {
        summary: VehicleSummary;
        stats: VehicleStats[];
        clientStats: VehicleClientStats[];
    };
    isLoading: boolean;
}

export default function VehicleAnalysis({ data, isLoading }: VehicleAnalysisProps) {
    if (isLoading) {
        return (
            <div className="space-y-gutter-md">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
                    {[1, 2, 3, 4].map((i) => (
                        <div key={i} className="bg-light-surface rounded-md p-gutter-lg border border-light-outline-variant animate-pulse h-28" />
                    ))}
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-gutter-md">
                    <div className="bg-light-surface rounded-md p-gutter-lg border border-light-outline-variant animate-pulse h-96" />
                    <div className="bg-light-surface rounded-md p-gutter-lg border border-light-outline-variant animate-pulse h-96" />
                </div>
            </div>
        );
    }

    const { summary, stats, clientStats } = data;

    return (
        <section className="flex flex-col gap-gutter-md pt-gutter-md border-t border-light-outline-variant">
            <div className="flex flex-col gap-gutter-xs">
                <h2 className="font-headline text-headline-md text-light-on-surface">
                    Análise por Veículo Gerado
                </h2>
                <p className="font-body text-body-md text-light-on-surface-variant">
                    Modelos com maior recorrência de geração e resumo por estabelecimento
                </p>
            </div>

            {/* BLOCK 1: Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md">
                <article className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-xs shadow-xs">
                    <div className="flex items-center justify-between gap-2">
                        <span className="font-label text-label-sm text-light-on-surface-variant uppercase">Total de Veículos</span>
                        <div className="p-2 rounded-md bg-light-primary-soft text-light-primary">
                            <Truck className="w-4 h-4" />
                        </div>
                    </div>
                    <p className="font-display text-display-lg text-light-on-surface tabular-nums">{summary.total_veiculos}</p>
                    <p className="font-body text-body-sm text-light-on-surface-variant">Modelos únicos ativos</p>
                </article>

                <article className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-xs shadow-xs">
                    <div className="flex items-center justify-between gap-2">
                        <span className="font-label text-label-sm text-light-on-surface-variant uppercase">Veículo com Mais Imagens</span>
                        <div className="p-2 rounded-md bg-success-container text-on-success-container shrink-0">
                            <Image className="w-4 h-4" />
                        </div>
                    </div>
                    <p className="font-title text-title-md text-light-on-surface leading-snug line-clamp-2" title={summary.mostImages?.name || '-'}>
                        {summary.mostImages?.name || '-'}
                    </p>
                    <p className="font-label text-label-sm text-on-success-container flex items-center gap-1">
                        <ArrowUp className="w-3.5 h-3.5" /> {summary.mostImages?.count || 0} artes geradas
                    </p>
                </article>

                <article className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-xs shadow-xs">
                    <div className="flex items-center justify-between gap-2">
                        <span className="font-label text-label-sm text-light-on-surface-variant uppercase">Veículo com Menos Imagens</span>
                        <div className="p-2 rounded-md bg-warning-container text-on-warning-container shrink-0">
                            <Truck className="w-4 h-4" />
                        </div>
                    </div>
                    <p className="font-title text-title-md text-light-on-surface leading-snug line-clamp-2" title={summary.leastImages?.name || '-'}>
                        {summary.leastImages?.name || '-'}
                    </p>
                    <p className="font-label text-label-sm text-on-warning-container flex items-center gap-1">
                        <ArrowDown className="w-3.5 h-3.5" /> {summary.leastImages?.count || 0} arte(s) gerada(s)
                    </p>
                </article>

                <article className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-xs shadow-xs">
                    <div className="flex items-center justify-between gap-2">
                        <span className="font-label text-label-sm text-light-on-surface-variant uppercase">Cliente Mais Ativo</span>
                        <div className="p-2 rounded-md bg-light-primary-soft text-light-primary shrink-0">
                            <Users className="w-4 h-4" />
                        </div>
                    </div>
                    <p className="font-title text-title-md text-light-primary leading-snug line-clamp-2" title={summary.mostActiveClient?.name || '-'}>
                        {summary.mostActiveClient?.name || '-'}
                    </p>
                    <p className="font-body text-body-sm text-light-on-surface-variant flex items-center gap-1">
                        <Users className="w-3.5 h-3.5 text-light-primary" /> {summary.mostActiveClient?.count || 0} artes no período
                    </p>
                </article>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-md">
                {/* BLOCK 2: Imagens por Veículo */}
                <article className="lg:col-span-7 bg-light-surface rounded-md border border-light-outline-variant overflow-hidden flex flex-col shadow-xs">
                    <div className="p-gutter-lg border-b border-light-outline-variant flex items-center justify-between gap-2">
                        <h3 className="font-title text-title-md text-light-on-surface">Imagens por Veículo</h3>
                        <span className="font-label text-label-sm text-light-on-surface-variant">
                            {stats.length} de {summary.total_veiculos} modelos
                        </span>
                    </div>
                    <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
                        <table className="w-full text-left border-collapse">
                            <thead className="bg-light-surface-container-low border-b border-light-outline-variant sticky top-0 z-10">
                                <tr>
                                    <th className="px-gutter-md py-gutter-sm font-label text-label-sm text-light-on-surface-variant uppercase">#</th>
                                    <th className="px-gutter-md py-gutter-sm font-label text-label-sm text-light-on-surface-variant uppercase">Veículo</th>
                                    <th className="px-gutter-md py-gutter-sm font-label text-label-sm text-light-on-surface-variant uppercase">Cliente</th>
                                    <th className="px-gutter-md py-gutter-sm font-label text-label-sm text-light-on-surface-variant uppercase text-right">Artes</th>
                                    <th className="px-gutter-md py-gutter-sm font-label text-label-sm text-light-on-surface-variant uppercase text-right">%</th>
                                    <th className="px-gutter-md py-gutter-sm font-label text-label-sm text-light-on-surface-variant uppercase w-24">Barra</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-light-outline-variant">
                                {stats.map((v, i) => {
                                    const maxCount = stats[0]?.total_imagens || 1;
                                    const barWidth = `${(v.total_imagens / maxCount) * 100}%`;

                                    return (
                                        <tr key={v.veiculo_gerado} className="hover:bg-light-surface-container-low transition-colors">
                                            <td className="px-gutter-md py-gutter-sm font-mono text-mono-sm text-light-on-surface-variant">{i + 1}</td>
                                            <td className="px-gutter-md py-gutter-sm font-label text-label-sm text-light-on-surface uppercase leading-tight min-w-[150px]">{v.veiculo_gerado}</td>
                                            <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-light-on-surface-variant uppercase">{v.top_empresa}</td>
                                            <td className="px-gutter-md py-gutter-sm font-mono text-mono-sm font-bold text-light-on-surface text-right tabular-nums">{v.total_imagens}</td>
                                            <td className="px-gutter-md py-gutter-sm font-mono text-mono-sm text-light-on-surface-variant text-right tabular-nums">{v.percentual}%</td>
                                            <td className="px-gutter-md py-gutter-sm">
                                                <div className="h-2 bg-light-surface-container rounded-full overflow-hidden">
                                                    <div
                                                        className="h-full bg-light-primary rounded-full"
                                                        style={{ width: barWidth }}
                                                    />
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                                {stats.length === 0 && (
                                    <tr>
                                        <td colSpan={6} className="px-6 py-12 text-center text-light-on-surface-variant font-body text-body-sm">
                                            Nenhum dado de veículo encontrado no período.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                            {stats.length > 0 && (
                                <tfoot className="bg-light-surface-container border-t border-light-outline-variant sticky bottom-0 z-10">
                                    <tr>
                                        <td className="px-gutter-md py-gutter-sm font-label text-label-sm text-light-on-surface uppercase">Total</td>
                                        <td colSpan={2} className="px-gutter-md py-gutter-sm font-label text-label-sm text-light-on-surface uppercase">
                                            {summary.total_veiculos} veículos únicos
                                        </td>
                                        <td className="px-gutter-md py-gutter-sm font-mono text-mono-sm font-bold text-light-primary text-right tabular-nums">{summary.total_imagens}</td>
                                        <td className="px-gutter-md py-gutter-sm font-mono text-mono-sm text-light-on-surface text-right tabular-nums">100%</td>
                                        <td />
                                    </tr>
                                </tfoot>
                            )}
                        </table>
                    </div>
                </article>

                {/* BLOCK 3: Resumo por Cliente */}
                <article className="lg:col-span-5 bg-light-surface rounded-md border border-light-outline-variant overflow-hidden flex flex-col shadow-xs">
                    <div className="p-gutter-lg border-b border-light-outline-variant flex items-center justify-between gap-2">
                        <h3 className="font-title text-title-md text-light-on-surface">Resumo por Cliente</h3>
                        <span className="font-label text-label-sm text-light-on-surface-variant">Veículos únicos x artes</span>
                    </div>
                    <div className="overflow-x-auto max-h-[520px] overflow-y-auto">
                        <table className="w-full text-left border-collapse">
                            <thead className="bg-light-surface-container-low border-b border-light-outline-variant sticky top-0 z-10">
                                <tr>
                                    <th className="px-gutter-md py-gutter-sm font-label text-label-sm text-light-on-surface-variant uppercase">Estabelecimento</th>
                                    <th className="px-gutter-md py-gutter-sm font-label text-label-sm text-light-on-surface-variant uppercase text-right">Veículos Únicos</th>
                                    <th className="px-gutter-md py-gutter-sm font-label text-label-sm text-light-on-surface-variant uppercase text-right">Total Artes</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-light-outline-variant">
                                {clientStats.map((item) => (
                                    <tr
                                        key={item.nome_empresa}
                                        className="hover:bg-light-surface-container-low transition-colors"
                                    >
                                        <td className="px-gutter-md py-gutter-sm font-label text-label-sm text-light-on-surface uppercase">
                                            {item.nome_empresa}
                                        </td>
                                        <td className="px-gutter-md py-gutter-sm font-mono text-mono-sm text-light-on-surface-variant text-right tabular-nums">
                                            {item.total_veiculos}
                                        </td>
                                        <td className="px-gutter-md py-gutter-sm font-mono text-mono-sm font-bold text-light-primary text-right tabular-nums">
                                            {item.total_imagens}
                                        </td>
                                    </tr>
                                ))}
                                {clientStats.length === 0 && (
                                    <tr>
                                        <td colSpan={3} className="px-6 py-12 text-center text-light-on-surface-variant font-body text-body-sm">
                                            Nenhum dado de cliente encontrado.
                                        </td>
                                    </tr>
                                )}
                            </tbody>
                            {clientStats.length > 0 && (
                                <tfoot className="bg-light-surface-container border-t border-light-outline-variant sticky bottom-0 z-10">
                                    <tr>
                                        <td className="px-gutter-md py-gutter-sm font-label text-label-sm text-light-on-surface uppercase">TOTAL GERAL</td>
                                        <td className="px-gutter-md py-gutter-sm font-mono text-mono-sm font-bold text-light-on-surface text-right tabular-nums">
                                            {summary.total_veiculos} veículos
                                        </td>
                                        <td className="px-gutter-md py-gutter-sm font-mono text-mono-sm font-bold text-light-primary text-right tabular-nums">
                                            {summary.total_imagens} artes
                                        </td>
                                    </tr>
                                </tfoot>
                            )}
                        </table>
                    </div>
                </article>
            </div>
        </section>
    );
}
