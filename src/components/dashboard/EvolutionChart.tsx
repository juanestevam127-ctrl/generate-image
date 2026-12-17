import {
    LineChart,
    Line,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    Legend,
    ResponsiveContainer,
} from 'recharts';
import { format, parseISO } from 'date-fns';
import { ptBR } from 'date-fns/locale';

interface EvolutionChartProps {
    data: { date: string; feed: number; stories: number }[];
    isLoading: boolean;
}

export default function EvolutionChart({ data, isLoading }: EvolutionChartProps) {
    if (isLoading) {
        return (
            <div className="h-80 bg-light-surface rounded-md border border-light-outline-variant animate-pulse flex items-center justify-center">
                <span className="text-light-on-surface-variant text-body-sm">Carregando gráfico...</span>
            </div>
        );
    }

    if (!data || data.length === 0) {
        return (
            <div className="h-80 bg-light-surface rounded-md border border-light-outline-variant flex items-center justify-center">
                <span className="text-light-on-surface-variant text-body-sm">Sem dados para o período selecionado</span>
            </div>
        );
    }

    return (
        <article className="bg-light-surface p-gutter-lg rounded-md border border-light-outline-variant shadow-xs h-full flex flex-col">
            <div className="mb-gutter-md">
                <h3 className="font-title text-title-md text-light-on-surface">Artes Geradas ao Longo do Tempo</h3>
                <p className="font-body text-body-sm text-light-on-surface-variant">Comparativo diário entre formatos Feed e Stories</p>
            </div>
            <div className="h-72 w-full">
                <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={data}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2EAF5" />
                        <XAxis
                            dataKey="date"
                            stroke="#475569"
                            tick={{ fill: '#475569', fontSize: 12 }}
                            tickFormatter={(dateStr) => format(parseISO(dateStr), 'dd/MM', { locale: ptBR })}
                        />
                        <YAxis stroke="#475569" tick={{ fill: '#475569', fontSize: 12 }} allowDecimals={false} />
                        <Tooltip
                            contentStyle={{ backgroundColor: '#FFFFFF', borderColor: '#CBD5E1', borderRadius: '8px', color: '#0F172A', boxShadow: '0 4px 12px rgba(15,23,42,0.08)' }}
                            labelFormatter={(dateStr) => format(parseISO(dateStr as string), 'dd MMM yyyy', { locale: ptBR })}
                        />
                        <Legend wrapperStyle={{ paddingTop: '16px', fontSize: '13px' }} />
                        <Line
                            type="monotone"
                            dataKey="feed"
                            name="Feed (Quadrado)"
                            stroke="#0037B0"
                            strokeWidth={3}
                            dot={{ fill: '#FFFFFF', stroke: '#0037B0', strokeWidth: 2, r: 4 }}
                            activeDot={{ r: 6, fill: '#0037B0' }}
                        />
                        <Line
                            type="monotone"
                            dataKey="stories"
                            name="Stories (Vertical)"
                            stroke="#4D5B94"
                            strokeWidth={2.5}
                            strokeDasharray="5 4"
                            dot={{ fill: '#FFFFFF', stroke: '#4D5B94', strokeWidth: 2, r: 3.5 }}
                            activeDot={{ r: 6, fill: '#4D5B94' }}
                        />
                    </LineChart>
                </ResponsiveContainer>
            </div>
        </article>
    );
}
