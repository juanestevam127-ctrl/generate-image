import { MetricStats } from '@/lib/dashboardQueries';
import { Activity, Image as ImageIcon, Layers, TrendingUp, Users } from 'lucide-react';

interface MetricsCardsProps {
    stats: MetricStats | undefined;
    isLoading: boolean;
    selectedClient: string | null;
}

export default function MetricsCards({ stats, isLoading, selectedClient }: MetricsCardsProps) {
    if (isLoading) {
        return (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md">
                {[1, 2, 3, 4].map((i) => (
                    <div key={i} className="bg-light-surface rounded-md p-gutter-lg border border-light-outline-variant animate-pulse h-36" />
                ))}
            </div>
        );
    }

    if (!stats) return null;

    const cards = [
        {
            title: 'Total de Artes',
            value: stats.total.toLocaleString('pt-BR'),
            subValue: 'Geradas no período',
            icon: ImageIcon,
            iconClass: 'text-light-primary',
            bgConfig: 'bg-light-primary-soft',
            valueClass: 'font-display text-display-lg text-light-on-surface tabular-nums',
        },
        {
            title: 'Feed (Quadrado)',
            value: stats.feed.toLocaleString('pt-BR'),
            subValue: `${stats.percentFeed}% do total`,
            icon: Layers,
            iconClass: 'text-light-on-secondary-container',
            bgConfig: 'bg-light-secondary-container',
            valueClass: 'font-display text-display-lg text-light-primary tabular-nums',
        },
        {
            title: 'Stories (Vertical)',
            value: stats.stories.toLocaleString('pt-BR'),
            subValue: `${stats.percentStories}% do total`,
            icon: Activity,
            iconClass: 'text-light-secondary',
            bgConfig: 'bg-light-surface-container',
            valueClass: 'font-display text-display-lg text-light-on-surface tabular-nums',
        },
        {
            title: 'Média Diária',
            value: selectedClient ? 'Foco' : 'Top Performance',
            subValue: selectedClient ? 'Focado neste cliente' : 'Rankings disponíveis',
            icon: selectedClient ? TrendingUp : Users,
            iconClass: 'text-on-success-container',
            bgConfig: 'bg-success-container',
            valueClass: 'font-headline text-headline-lg text-light-on-surface',
        },
    ];

    return (
        <section aria-label="Indicadores principais de geração" className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-gutter-md">
            {cards.map((card, idx) => (
                <article key={idx} className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm shadow-xs">
                    <div className="flex items-center justify-between gap-gutter-sm">
                        <span className="font-label text-label-sm text-light-on-surface-variant uppercase">{card.title}</span>
                        <div className={`w-9 h-9 rounded-md flex items-center justify-center shrink-0 ${card.bgConfig}`}>
                            <card.icon className={`w-4 h-4 ${card.iconClass}`} />
                        </div>
                    </div>
                    <p className={card.valueClass}>{card.value}</p>
                    <p className="font-body text-body-sm text-light-on-surface-variant">{card.subValue}</p>
                </article>
            ))}
        </section>
    );
}
