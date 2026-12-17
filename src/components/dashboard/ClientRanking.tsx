import {
    BarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    Legend,
    ResponsiveContainer,
} from 'recharts';

interface ClientRankingProps {
    data: { name: string; total: number }[];
    isLoading: boolean;
}

export default function ClientRanking({ data, isLoading }: ClientRankingProps) {
    if (isLoading) {
        return (
            <div className="h-72 bg-light-surface rounded-md border border-light-outline-variant animate-pulse flex items-center justify-center">
                <span className="text-light-on-surface-variant text-body-sm">Carregando ranking...</span>
            </div>
        );
    }

    if (!data || data.length === 0) {
        return (
            <div className="h-56 bg-light-surface rounded-md border border-light-outline-variant flex items-center justify-center">
                <span className="text-light-on-surface-variant text-body-sm">Sem dados de ranking</span>
            </div>
        );
    }

    const topItems = data.slice(0, 15);
    const maxTotal = Math.max(...topItems.map((d) => d.total), 1);
    const leader = topItems[0];
    const splitIndex = Math.ceil(topItems.length / 2);
    const leftCol = topItems.slice(0, splitIndex);
    const rightCol = topItems.slice(splitIndex);

    const renderBarRow = (item: { name: string; total: number }, rank: number) => {
        const pct = Math.max(4, Math.round((item.total / maxTotal) * 100));
        const barColor =
            rank <= 2
                ? 'bg-light-primary'
                : rank <= 5
                    ? 'bg-light-primary-container'
                    : 'bg-light-secondary';

        return (
            <div key={item.name} className="flex items-center gap-gutter-sm">
                <span className="font-label text-label-sm text-light-on-surface w-48 shrink-0 truncate" title={item.name}>
                    {rank}. {item.name}
                </span>
                <div className="flex-1 h-3 rounded-full bg-light-surface-container overflow-hidden">
                    <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
                </div>
                <span className="font-mono text-mono-sm text-light-on-surface w-12 text-right tabular-nums">
                    {item.total.toLocaleString('pt-BR')}
                </span>
            </div>
        );
    };

    return (
        <section className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                <div className="flex flex-col gap-gutter-xs">
                    <h3 className="font-title text-title-md text-light-on-surface">Top 15 Clientes por Volume</h3>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                        Ranking de volume de artes geradas no período selecionado
                    </p>
                </div>
                {leader && (
                    <span className="font-label text-label-sm text-light-primary bg-light-primary-soft border border-light-secondary-container px-gutter-sm py-gutter-xs rounded">
                        Líder: {leader.name} ({leader.total.toLocaleString('pt-BR')})
                    </span>
                )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-gutter-xl gap-y-gutter-sm">
                <div className="flex flex-col gap-gutter-sm">
                    {leftCol.map((item, idx) => renderBarRow(item, idx + 1))}
                </div>
                <div className="flex flex-col gap-gutter-sm">
                    {rightCol.map((item, idx) => renderBarRow(item, splitIndex + idx + 1))}
                </div>
            </div>
        </section>
    );
}
