import { useState, useMemo } from 'react';
import { ChevronLeft, ChevronRight, ArrowUpDown, Download, Search } from 'lucide-react';
import { format } from 'date-fns';

interface DetailedTableProps {
    data: any[];
    isLoading: boolean;
    selectedClient: string | null;
}

export default function DetailedTable({ data, isLoading, selectedClient }: DetailedTableProps) {
    const [searchTerm, setSearchTerm] = useState('');
    const [sortConfig, setSortConfig] = useState<{ key: string; direction: 'asc' | 'desc' } | null>(null);
    const [currentPage, setCurrentPage] = useState(1);
    const itemsPerPage = selectedClient ? 50 : 20;

    // 1. Filter & Aggregate Data
    const processedData = useMemo(() => {
        if (!data) return [];

        let filtered = data;

        // Filter by search term (client name)
        if (searchTerm) {
            filtered = filtered.filter(item =>
                item.nome_empresa?.toLowerCase().includes(searchTerm.toLowerCase())
            );
        }

        if (selectedClient) {
            // Just return raw logs for specific client
            return filtered;
        } else {
            // Aggregate for "All Clients" view
            const aggregated: Record<string, any> = {};

            filtered.forEach(item => {
                const name = item.nome_empresa || 'Desconhecido';
                if (!aggregated[name]) {
                    aggregated[name] = {
                        client: name,
                        total: 0,
                        feed: 0,
                        stories: 0,
                        lastGenerated: item.created_at, // assuming ordered by desc initially or we compare
                    };
                }

                const entry = aggregated[name];
                entry.total++;
                if (item.formato === 'FEED') entry.feed++;
                if (item.formato === 'STORIES') entry.stories++;
                if (new Date(item.created_at) > new Date(entry.lastGenerated)) {
                    entry.lastGenerated = item.created_at;
                }
            });

            return Object.values(aggregated).map(item => ({
                ...item,
                percentFeed: item.total ? Math.round((item.feed / item.total) * 100) : 0,
                percentStories: item.total ? Math.round((item.stories / item.total) * 100) : 0,
            }));
        }
    }, [data, searchTerm, selectedClient]);

    // 2. Sort Data
    const sortedData = useMemo(() => {
        if (!sortConfig) return processedData;

        return [...processedData].sort((a, b) => {
            const aValue = a[sortConfig.key];
            const bValue = b[sortConfig.key];

            if (aValue < bValue) return sortConfig.direction === 'asc' ? -1 : 1;
            if (aValue > bValue) return sortConfig.direction === 'asc' ? 1 : -1;
            return 0;
        });
    }, [processedData, sortConfig]);

    // 3. Paginate Data
    const paginatedData = useMemo(() => {
        const startIndex = (currentPage - 1) * itemsPerPage;
        return sortedData.slice(startIndex, startIndex + itemsPerPage);
    }, [sortedData, currentPage, itemsPerPage]);

    const totalPages = Math.ceil(sortedData.length / itemsPerPage);

    const handleSort = (key: string) => {
        setSortConfig(current => ({
            key,
            direction: current?.key === key && current.direction === 'asc' ? 'desc' : 'asc',
        }));
    };

    const handleExportCSV = () => {
        if (!sortedData.length) return;

        const headers = selectedClient
            ? ['Data', 'Formato', 'URL da Imagem']
            : ['Cliente', 'Total', 'Feed', 'Stories', '% Feed', '% Stories', 'Última Arte'];

        const rows = sortedData.map(item => {
            if (selectedClient) {
                return [
                    format(new Date(item.created_at), 'dd/MM/yyyy HH:mm'),
                    item.formato,
                    item.imagem
                ];
            } else {
                return [
                    item.client,
                    item.total,
                    item.feed,
                    item.stories,
                    `${item.percentFeed}%`,
                    `${item.percentStories}%`,
                    format(new Date(item.lastGenerated), 'dd/MM/yyyy HH:mm')
                ];
            }
        });

        const csvContent = [
            headers.join(','),
            ...rows.map(row => row.join(','))
        ].join('\n');

        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.setAttribute('download', 'dashboard_export.csv');
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    if (isLoading) {
        return (
            <div className="bg-light-surface p-gutter-lg rounded-md border border-light-outline-variant animate-pulse h-96" />
        );
    }

    return (
        <section className="bg-light-surface rounded-md border border-light-outline-variant overflow-hidden shadow-xs">
            <div className="p-gutter-lg border-b border-light-outline-variant flex flex-wrap justify-between items-center gap-gutter-md">
                <div className="flex flex-col gap-gutter-xs">
                    <h3 className="font-title text-title-md text-light-on-surface">
                        {selectedClient ? `Histórico de ${selectedClient}` : 'Visão Geral por Cliente'}
                    </h3>
                    <p className="font-body text-body-sm text-light-on-surface-variant">
                        Detalhamento de volume e proporção entre Feed e Stories
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-gutter-sm w-full sm:w-auto">
                    {!selectedClient && (
                        <div className="relative flex-1 sm:w-64">
                            <input
                                type="text"
                                placeholder="Buscar cliente..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="w-full bg-light-surface-container-low border border-light-outline-variant rounded py-gutter-sm pl-9 pr-gutter-md font-body text-body-md text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:border-light-primary focus:ring-1 focus:ring-light-primary"
                            />
                            <Search className="w-4 h-4 text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        </div>
                    )}

                    <button
                        type="button"
                        onClick={handleExportCSV}
                        className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-sm rounded border border-light-outline-variant bg-light-surface text-light-on-surface hover:bg-light-surface-container font-label text-label-lg transition-colors duration-state-change"
                    >
                        <Download className="w-4 h-4 text-light-primary" />
                        <span>Exportar CSV</span>
                    </button>
                </div>
            </div>

            <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                    <thead>
                        <tr className="bg-light-surface-container-low border-b border-light-outline-variant">
                            {selectedClient ? (
                                <>
                                    <th className="px-gutter-lg py-gutter-md font-label text-label-sm text-light-on-surface-variant uppercase cursor-pointer hover:text-light-on-surface" onClick={() => handleSort('created_at')}>
                                        Data/Hora <ArrowUpDown className="inline w-3 h-3 ml-1" />
                                    </th>
                                    <th className="px-gutter-md py-gutter-md font-label text-label-sm text-light-on-surface-variant uppercase cursor-pointer hover:text-light-on-surface" onClick={() => handleSort('formato')}>
                                        Formato <ArrowUpDown className="inline w-3 h-3 ml-1" />
                                    </th>
                                    <th className="px-gutter-lg py-gutter-md font-label text-label-sm text-light-on-surface-variant uppercase">Imagem</th>
                                </>
                            ) : (
                                <>
                                    <th className="px-gutter-lg py-gutter-md font-label text-label-sm text-light-on-surface-variant uppercase cursor-pointer hover:text-light-on-surface" onClick={() => handleSort('client')}>
                                        Cliente <ArrowUpDown className="inline w-3 h-3 ml-1" />
                                    </th>
                                    <th className="px-gutter-md py-gutter-md font-label text-label-sm text-light-on-surface-variant uppercase cursor-pointer text-right hover:text-light-on-surface" onClick={() => handleSort('total')}>
                                        Total <ArrowUpDown className="inline w-3 h-3 ml-1" />
                                    </th>
                                    <th className="px-gutter-md py-gutter-md font-label text-label-sm text-light-on-surface-variant uppercase cursor-pointer text-right hover:text-light-on-surface" onClick={() => handleSort('feed')}>
                                        Feed <ArrowUpDown className="inline w-3 h-3 ml-1" />
                                    </th>
                                    <th className="px-gutter-md py-gutter-md font-label text-label-sm text-light-on-surface-variant uppercase cursor-pointer text-right hover:text-light-on-surface" onClick={() => handleSort('stories')}>
                                        Stories <ArrowUpDown className="inline w-3 h-3 ml-1" />
                                    </th>
                                    <th className="px-gutter-md py-gutter-md font-label text-label-sm text-light-on-surface-variant uppercase cursor-pointer text-right hover:text-light-on-surface" onClick={() => handleSort('percentFeed')}>
                                        % Feed <ArrowUpDown className="inline w-3 h-3 ml-1" />
                                    </th>
                                    <th className="px-gutter-md py-gutter-md font-label text-label-sm text-light-on-surface-variant uppercase cursor-pointer text-right hover:text-light-on-surface" onClick={() => handleSort('percentStories')}>
                                        % Stories <ArrowUpDown className="inline w-3 h-3 ml-1" />
                                    </th>
                                    <th className="px-gutter-lg py-gutter-md font-label text-label-sm text-light-on-surface-variant uppercase cursor-pointer text-right hover:text-light-on-surface" onClick={() => handleSort('lastGenerated')}>
                                        Última Arte <ArrowUpDown className="inline w-3 h-3 ml-1" />
                                    </th>
                                </>
                            )}
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-light-outline-variant">
                        {paginatedData.length > 0 ? (
                            paginatedData.map((item, idx) => (
                                <tr key={idx} className="hover:bg-light-surface-container-low transition-colors duration-state-change">
                                    {selectedClient ? (
                                        <>
                                            <td className="px-gutter-lg py-gutter-md font-mono text-mono-sm text-light-on-surface tabular-nums">
                                                {format(new Date(item.created_at), 'dd/MM/yyyy HH:mm')}
                                            </td>
                                            <td className="px-gutter-md py-gutter-md">
                                                <span className={`px-2 py-1 rounded text-xs font-semibold ${
                                                    item.formato === 'FEED'
                                                        ? 'bg-light-primary-soft text-light-on-primary-soft'
                                                        : 'bg-light-surface-container text-light-secondary'
                                                }`}>
                                                    {item.formato}
                                                </span>
                                            </td>
                                            <td className="px-gutter-lg py-gutter-md">
                                                <a
                                                    href={item.imagem}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="text-light-primary hover:underline font-label text-label-sm truncate max-w-xs block"
                                                >
                                                    Ver Imagem
                                                </a>
                                            </td>
                                        </>
                                    ) : (
                                        <>
                                            <td className="px-gutter-lg py-gutter-md font-label text-label-lg text-light-on-surface">{item.client}</td>
                                            <td className="px-gutter-md py-gutter-md font-mono text-mono-sm text-light-on-surface text-right tabular-nums">{item.total}</td>
                                            <td className="px-gutter-md py-gutter-md font-mono text-mono-sm text-light-primary text-right tabular-nums">{item.feed}</td>
                                            <td className="px-gutter-md py-gutter-md font-mono text-mono-sm text-light-on-surface-variant text-right tabular-nums">{item.stories}</td>
                                            <td className="px-gutter-md py-gutter-md text-right">
                                                <span className={`inline-block px-gutter-sm py-0.5 rounded font-mono text-mono-sm tabular-nums ${
                                                    item.percentFeed >= 90
                                                        ? 'bg-success-container text-on-success-container'
                                                        : 'bg-light-primary-soft text-light-on-primary-soft'
                                                }`}>
                                                    {item.percentFeed}%
                                                </span>
                                            </td>
                                            <td className="px-gutter-md py-gutter-md font-mono text-mono-sm text-light-on-surface-variant text-right tabular-nums">{item.percentStories}%</td>
                                            <td className="px-gutter-lg py-gutter-md font-mono text-mono-sm text-light-on-surface-variant text-right tabular-nums">{format(new Date(item.lastGenerated), 'dd/MM/yyyy HH:mm')}</td>
                                        </>
                                    )}
                                </tr>
                            ))
                        ) : (
                            <tr>
                                <td colSpan={selectedClient ? 3 : 7} className="px-6 py-10 text-center text-light-on-surface-variant font-body text-body-sm">
                                    Nenhum dado encontrado para o filtro atual.
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>

            <div className="px-gutter-lg py-gutter-md border-t border-light-outline-variant flex flex-wrap items-center justify-between gap-gutter-sm bg-light-surface">
                <span className="font-body text-body-sm text-light-on-surface-variant">
                    Mostrando {Math.min(paginatedData.length, itemsPerPage)} de {sortedData.length} resultados
                </span>
                <div className="flex items-center gap-gutter-sm">
                    <span className="font-label text-label-sm text-light-on-surface-variant">
                        Página {currentPage} de {Math.max(1, totalPages)}
                    </span>
                    <button
                        type="button"
                        onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                        disabled={currentPage === 1}
                        className="inline-flex items-center gap-1 px-gutter-sm py-gutter-xs rounded border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container disabled:opacity-40 disabled:cursor-not-allowed font-label text-label-sm transition-colors"
                    >
                        <ChevronLeft className="w-4 h-4" /> Anterior
                    </button>
                    <button
                        type="button"
                        onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                        disabled={currentPage === totalPages || totalPages === 0}
                        className="inline-flex items-center gap-1 px-gutter-sm py-gutter-xs rounded border border-light-outline-variant text-light-on-surface hover:bg-light-surface-container disabled:opacity-40 disabled:cursor-not-allowed font-label text-label-sm transition-colors"
                    >
                        Próxima <ChevronRight className="w-4 h-4" />
                    </button>
                </div>
            </div>
        </section>
    );
}
