import {
    BarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    ResponsiveContainer,
} from 'recharts';

interface WeeklyTrendProps {
    data: { day: string; count: number }[];
    isLoading: boolean;
}

export default function WeeklyTrend({ data, isLoading }: WeeklyTrendProps) {
    if (isLoading) {
        return (
            <div className="h-80 bg-light-surface rounded-md border border-light-outline-variant animate-pulse flex items-center justify-center">
                <span className="text-light-on-surface-variant text-body-sm">Carregando tendência semanal...</span>
            </div>
        );
    }

    if (!data || data.length === 0) {
        return (
            <div className="h-80 bg-light-surface rounded-md border border-light-outline-variant flex items-center justify-center">
                <span className="text-light-on-surface-variant text-body-sm">Sem dados semanais</span>
            </div>
        );
    }

    return (
        <article className="bg-light-surface p-gutter-lg rounded-md border border-light-outline-variant shadow-xs">
            <h3 className="font-title text-title-md text-light-on-surface mb-gutter-md">Distribuição por Dia da Semana</h3>
            <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2EAF5" vertical={false} />
                        <XAxis dataKey="day" stroke="#475569" tick={{ fill: '#475569', fontSize: 12 }} />
                        <YAxis stroke="#475569" tick={{ fill: '#475569', fontSize: 12 }} allowDecimals={false} />
                        <Tooltip
                            cursor={{ fill: '#EFF4FB' }}
                            contentStyle={{ backgroundColor: '#FFFFFF', borderColor: '#CBD5E1', borderRadius: '8px', color: '#0F172A' }}
                        />
                        <Bar dataKey="count" fill="#4D5B94" radius={[4, 4, 0, 0]} name="Artes Geradas" />
                    </BarChart>
                </ResponsiveContainer>
            </div>
        </article>
    );
}
