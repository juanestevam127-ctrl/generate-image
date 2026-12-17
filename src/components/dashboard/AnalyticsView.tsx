'use client';

import { useState, useMemo } from 'react';
import { getDateRangeFromPreset } from '@/lib/dateHelpers';
import { useDashboardData } from '@/hooks/useDashboardData';
import { useStore } from '@/lib/store-context';

import ClientSelector from '@/components/dashboard/ClientSelector';
import DateFilter from '@/components/dashboard/DateFilter';
import MetricsCards from '@/components/dashboard/MetricsCards';
import EvolutionChart from '@/components/dashboard/EvolutionChart';
import FormatDistribution from '@/components/dashboard/FormatDistribution';
import ClientRanking from '@/components/dashboard/ClientRanking';
import HourlyDistribution from '@/components/dashboard/HourlyDistribution';
import WeeklyTrend from '@/components/dashboard/WeeklyTrend';
import DetailedTable from '@/components/dashboard/DetailedTable';
import VehicleAnalysis from '@/components/dashboard/VehicleAnalysis';

interface AnalyticsViewProps {
    isSold?: boolean;
}

export default function AnalyticsView({ isSold }: AnalyticsViewProps) {
    // 1. Get clients from global store
    const { clients: storeClients, soldClients } = useStore();
    const clients = isSold ? soldClients : storeClients;
    const [selectedClient, setSelectedClient] = useState<string | null>(null);
    const [dateRange, setDateRange] = useState(getDateRangeFromPreset('last-7-days'));

    // 2. Extract just the names for the selector
    const clientNames = useMemo(() => {
        return clients.map(c => c.name).sort((a, b) => a.localeCompare(b));
    }, [clients]);

    const {
        metrics,
        evolution,
        ranking,
        hourly,
        weekly,
        tableData,
        vehicleData,
        isLoading
    } = useDashboardData({
        dateRange,
        selectedClient,
        formats: isSold ? ['VENDIDO FEED', 'VENDIDO STORIES', 'VENDIDO REELS'] : ['FEED', 'STORIES', 'STORY', 'REELS']
    });

    return (
        <div className="flex flex-col gap-gutter-lg animate-in fade-in duration-300">
            {/* Header & Filters */}
            <section className="bg-light-surface border border-light-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-md shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-gutter-md">
                    <div className="flex flex-col gap-gutter-xs">
                        <h2 className="font-headline text-headline-md text-light-on-surface">
                            Visão Geral
                        </h2>
                        <p className="font-body text-body-sm text-light-on-surface-variant">
                            Performance de geração de artes
                        </p>
                    </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-md items-end pt-gutter-sm border-t border-light-outline-variant">
                    <div className="lg:col-span-4">
                        <ClientSelector
                            clients={clientNames}
                            selectedClient={selectedClient}
                            onSelectClient={setSelectedClient}
                            isLoading={false}
                        />
                    </div>
                    <div className="lg:col-span-8 flex flex-col gap-gutter-xs">
                        <label className="font-label text-label-sm text-light-on-surface-variant uppercase">
                            Período
                        </label>
                        <DateFilter
                            currentRange={dateRange}
                            onRangeChange={setDateRange}
                        />
                    </div>
                </div>
            </section>

            {/* Metrics Cards */}
            <MetricsCards
                stats={metrics}
                isLoading={isLoading}
                selectedClient={selectedClient}
            />

            {/* Charts Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-md">
                {/* Row 1: Evolution (8 cols) + Format Dist (4 cols) */}
                <div className="lg:col-span-8 flex flex-col h-full">
                    <EvolutionChart data={evolution} isLoading={isLoading} />
                </div>
                <div className="lg:col-span-4 h-full">
                    <FormatDistribution
                        feed={metrics?.feed || 0}
                        stories={metrics?.stories || 0}
                        isLoading={isLoading}
                    />
                </div>

                {/* Row 2: Logic Split based on View */}
                {selectedClient ? (
                    <div className="lg:col-span-12 grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                        <HourlyDistribution data={hourly} isLoading={isLoading} />
                        <WeeklyTrend data={weekly} isLoading={isLoading} />
                    </div>
                ) : (
                    <div className="lg:col-span-12">
                        <ClientRanking data={ranking} isLoading={isLoading} />
                    </div>
                )}
            </div>

            {/* Detailed Table */}
            <DetailedTable
                data={tableData}
                isLoading={isLoading}
                selectedClient={selectedClient}
            />

            {/* Vehicle Analysis Section - Hidden for Sold View as per request */}
            {!isSold && (
                <VehicleAnalysis
                    data={vehicleData}
                    isLoading={isLoading}
                />
            )}
        </div>
    );
}
