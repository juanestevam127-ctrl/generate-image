import { ChevronDown, Search } from 'lucide-react';

interface ClientSelectorProps {
    clients: string[];
    selectedClient: string | null;
    onSelectClient: (client: string | null) => void;
    isLoading?: boolean;
}

export default function ClientSelector({
    clients,
    selectedClient,
    onSelectClient,
    isLoading
}: ClientSelectorProps) {
    return (
        <div className="relative w-full flex flex-col gap-gutter-xs">
            <label className="font-label text-label-sm text-light-on-surface-variant uppercase">
                Filtrar por Cliente
            </label>
            <div className="relative">
                <select
                    className="block w-full pl-gutter-md pr-10 py-2 rounded border border-light-outline-variant bg-light-surface-container-low text-light-on-surface font-body text-body-md focus:outline-none focus:ring-1 focus:ring-light-primary focus:border-light-primary appearance-none cursor-pointer"
                    value={selectedClient || ''}
                    onChange={(e) => onSelectClient(e.target.value || null)}
                    disabled={isLoading}
                >
                    <option value="">Todos os Clientes ({clients.length})</option>
                    {clients.map((client) => (
                        <option key={client} value={client}>
                            {client}
                        </option>
                    ))}
                </select>
                <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2.5 text-light-on-surface-variant">
                    <ChevronDown className="h-4 w-4" />
                </div>
            </div>
        </div>
    );
}
