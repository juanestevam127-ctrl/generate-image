import { useState } from 'react';
import { format } from 'date-fns';
import { Calendar as CalendarIcon, Filter } from 'lucide-react';
import { DateRange, DateRangePreset, getDateRangeFromPreset } from '@/lib/dateHelpers';

interface DateFilterProps {
    currentRange: DateRange;
    onRangeChange: (range: DateRange) => void;
}

export default function DateFilter({ currentRange, onRangeChange }: DateFilterProps) {
    const [activePreset, setActivePreset] = useState<DateRangePreset>('last-7-days');
    const [isCustomOpen, setIsCustomOpen] = useState(false);

    // Local state for custom dates before applying
    const [tempStart, setTempStart] = useState(format(currentRange.from, 'yyyy-MM-dd'));
    const [tempEnd, setTempEnd] = useState(format(currentRange.to, 'yyyy-MM-dd'));

    const presets: { label: string; value: DateRangePreset }[] = [
        { label: 'Hoje', value: 'today' },
        { label: '7 Dias', value: 'last-7-days' },
        { label: '30 Dias', value: 'last-30-days' },
        { label: 'Este Mês', value: 'this-month' },
        { label: 'Mês Passado', value: 'last-month' },
    ];

    const handlePresetClick = (preset: DateRangePreset) => {
        setActivePreset(preset);
        setIsCustomOpen(false);
        onRangeChange(getDateRangeFromPreset(preset));
    };

    const handleCustomApply = () => {
        const start = new Date(tempStart);
        const end = new Date(tempEnd);
        // Set end of day for the end date to include full day
        end.setHours(23, 59, 59, 999);

        onRangeChange({ from: start, to: end });
        setActivePreset('custom');
        setIsCustomOpen(false);
    };

    return (
        <div className="flex flex-wrap gap-gutter-sm items-center justify-between">
            {/* Quick Presets */}
            <div className="flex flex-wrap items-center gap-gutter-xs" role="group" aria-label="Selecionar período">
                {presets.map((preset) => (
                    <button
                        type="button"
                        key={preset.value}
                        onClick={() => handlePresetClick(preset.value)}
                        className={`px-gutter-md py-gutter-sm rounded border font-label text-label-lg whitespace-nowrap transition-colors duration-state-change ${
                            activePreset === preset.value
                                ? 'border-[#0037B0] bg-[#0037B0] text-white shadow-xs'
                                : 'border-light-outline-variant bg-light-surface text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface'
                        }`}
                    >
                        {preset.label}
                    </button>
                ))}
                <button
                    type="button"
                    onClick={() => setIsCustomOpen(!isCustomOpen)}
                    className={`px-gutter-md py-gutter-sm rounded border font-label text-label-lg whitespace-nowrap transition-colors duration-state-change inline-flex items-center gap-1.5 ${
                        activePreset === 'custom'
                            ? 'border-[#0037B0] bg-[#0037B0] text-white shadow-xs'
                            : 'border-light-outline-variant bg-light-surface text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface'
                    }`}
                >
                    <CalendarIcon className="w-3.5 h-3.5" />
                    <span>Personalizado</span>
                </button>
            </div>

            {/* Custom Date Inputs (Conditional) */}
            {isCustomOpen && (
                <div className="flex flex-wrap items-center gap-2 bg-light-surface-container-low p-2 rounded border border-light-outline-variant animate-in fade-in zoom-in-95 duration-200">
                    <input
                        type="date"
                        value={tempStart}
                        onChange={(e) => setTempStart(e.target.value)}
                        className="bg-light-surface border border-light-outline-variant text-light-on-surface text-sm rounded px-2 py-1 focus:outline-none focus:border-light-primary w-[135px]"
                    />
                    <span className="text-light-on-surface-variant">-</span>
                    <input
                        type="date"
                        value={tempEnd}
                        onChange={(e) => setTempEnd(e.target.value)}
                        className="bg-light-surface border border-light-outline-variant text-light-on-surface text-sm rounded px-2 py-1 focus:outline-none focus:border-light-primary w-[135px]"
                    />
                    <button
                        type="button"
                        onClick={handleCustomApply}
                        className="bg-[#0037B0] hover:bg-[#1D4ED8] text-white text-xs px-3 py-1.5 rounded font-semibold transition-colors"
                    >
                        Aplicar
                    </button>
                </div>
            )}

            {/* Current Range Display */}
            <div className="inline-flex items-center gap-gutter-xs px-gutter-md py-gutter-xs rounded bg-light-surface-container border border-light-outline-variant text-light-on-surface">
                <CalendarIcon className="w-3.5 h-3.5 text-light-primary" />
                <span className="font-mono text-mono-sm tabular-nums">
                    {format(currentRange.from, 'dd/MM/yyyy')} - {format(currentRange.to, 'dd/MM/yyyy')}
                </span>
            </div>
        </div>
    );
}
