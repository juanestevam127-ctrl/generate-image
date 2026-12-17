import {
    PieChart,
    Pie,
    Cell,
    Tooltip,
    Legend,
    ResponsiveContainer,
} from 'recharts';

interface FormatDistributionProps {
    feed: number;
    stories: number;
    isLoading: boolean;
}

export default function FormatDistribution({ feed, stories, isLoading }: FormatDistributionProps) {
    if (isLoading) {
        return (
            <div className="h-80 bg-light-surface rounded-md border border-light-outline-variant animate-pulse flex items-center justify-center">
                <span className="text-light-on-surface-variant text-body-sm">Carregando distribuição...</span>
            </div>
        );
    }

    const data = [
        { name: 'Feed (Quadrado)', value: feed },
        { name: 'Stories (Vertical)', value: stories },
    ].filter((item) => item.value > 0);

    const COLORS = ['#0037B0', '#4D5B94'];
    const total = feed + stories;
    const pctFeed = total > 0 ? Math.round((feed / total) * 100) : 0;
    const pctStories = total > 0 ? Math.round((stories / total) * 100) : 0;

    if (data.length === 0) {
        return (
            <div className="h-80 bg-light-surface rounded-md border border-light-outline-variant flex items-center justify-center">
                <span className="text-light-on-surface-variant text-body-sm">Sem dados de distribuição</span>
            </div>
        );
    }

    return (
        <article className="bg-light-surface p-gutter-lg rounded-md border border-light-outline-variant shadow-xs h-full flex flex-col justify-between gap-gutter-md">
            <div>
                <h3 className="font-title text-title-md text-light-on-surface">Distribuição por Formato</h3>
                <p className="font-body text-body-sm text-light-on-surface-variant">Proporção de artes geradas</p>
            </div>
            <div className="h-56 w-full flex items-center justify-center">
                <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                        <Pie
                            data={data}
                            cx="50%"
                            cy="50%"
                            innerRadius={56}
                            outerRadius={84}
                            paddingAngle={4}
                            dataKey="value"
                        >
                            {data.map((entry, index) => (
                                <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                            ))}
                        </Pie>
                        <Tooltip
                            contentStyle={{ backgroundColor: '#FFFFFF', borderColor: '#CBD5E1', borderRadius: '8px', color: '#0F172A', boxShadow: '0 4px 12px rgba(15,23,42,0.08)' }}
                        />
                    </PieChart>
                </ResponsiveContainer>
            </div>
            <div className="flex flex-col gap-gutter-sm pt-gutter-sm border-t border-light-outline-variant">
                <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-gutter-xs">
                        <span className="w-3 h-3 rounded-sm bg-light-primary" aria-hidden="true" />
                        <span className="font-body text-body-md text-light-on-surface">Feed (Quadrado)</span>
                    </span>
                    <span className="font-mono text-mono-sm text-light-on-surface tabular-nums">
                        {feed.toLocaleString('pt-BR')} ({pctFeed}%)
                    </span>
                </div>
                <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-gutter-xs">
                        <span className="w-3 h-3 rounded-sm bg-light-secondary" aria-hidden="true" />
                        <span className="font-body text-body-md text-light-on-surface">Stories (Vertical)</span>
                    </span>
                    <span className="font-mono text-mono-sm text-light-on-surface tabular-nums">
                        {stories.toLocaleString('pt-BR')} ({pctStories}%)
                    </span>
                </div>
            </div>
        </article>
    );
}
