import {
    BarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    ResponsiveContainer,
} from 'recharts';

interface HourlyDistributionProps {
    data: { hour: number; count: number }[];
    isLoading: boolean;
}

export default function HourlyDistribution({ data, isLoading }: HourlyDistributionProps) {
    if (isLoading) {
        return (
            <div className="h-80 bg-light-surface rounded-md border border-light-outline-variant animate-pulse flex items-center justify-center">
                <span className="text-light-on-surface-variant text-body-sm">Carregando distribuição horária...</span>
            </div>
        );
    }

    if (!data || data.length === 0) {
        return (
            <div className="h-80 bg-light-surface rounded-md border border-light-outline-variant flex items-center justify-center">
                <span className="text-light-on-surface-variant text-body-sm">Sem dados horários</span>
            </div>
        );
    }

    return (
        <article className="bg-light-surface p-gutter-lg rounded-md border border-light-outline-variant shadow-xs">
            <h3 className="font-title text-title-md text-light-on-surface mb-gutter-md">Horários de Maior Geração</h3>
            <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2EAF5" vertical={false} />
                        <XAxis
                            dataKey="hour"
                            stroke="#475569"
                            tick={{ fill: '#475569', fontSize: 12 }}
                            tickFormatter={(hour) => `${hour}h`}
                        />
                        <YAxis stroke="#475569" tick={{ fill: '#475569', fontSize: 12 }} allowDecimals={false} />
                        <Tooltip
                            cursor={{ fill: '#EFF4FB' }}
                            contentStyle={{ backgroundColor: '#FFFFFF', borderColor: '#CBD5E1', borderRadius: '8px', color: '#0F172A' }}
                            labelFormatter={(hour) => `${hour}:00 - ${hour}:59`}
                        />
                        <Bar dataKey="count" fill="#0037B0" radius={[4, 4, 0, 0]} name="Artes Geradas" />
                    </BarChart>
                </ResponsiveContainer>
            </div>
        </article>
    );
}
