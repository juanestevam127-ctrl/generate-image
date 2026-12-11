export interface DesignStateV2 {
    version: 2;
    layoutId: string | null;
    layoutNome: string | null;
    rows: Record<string, any>[];
}

export function normalizeColumnKey(str: string): string {
    return String(str || "")
        .trim()
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
}

export function extractDesignStateRows(designState: any): {
    rows: Record<string, any>[];
    layoutId: string | null;
    layoutNome: string | null;
    isV2: boolean;
} {
    if (!designState) {
        return { rows: [], layoutId: null, layoutNome: null, isV2: false };
    }

    if (typeof designState === "object" && !Array.isArray(designState) && Array.isArray(designState.rows)) {
        return {
            rows: designState.rows
                .filter((r: any) => r && typeof r === "object")
                .map((r: any) => ({ ...r })),
            layoutId: designState.layoutId || null,
            layoutNome: designState.layoutNome || null,
            isV2: true,
        };
    }

    if (Array.isArray(designState)) {
        return {
            rows: designState
                .filter((r: any) => r && typeof r === "object")
                .map((r: any) => ({ ...r })),
            layoutId: null,
            layoutNome: null,
            isV2: false,
        };
    }

    if (typeof designState === "object") {
        return {
            rows: [{ ...designState }],
            layoutId: designState._layoutId || null,
            layoutNome: null,
            isV2: false,
        };
    }

    return { rows: [], layoutId: null, layoutNome: null, isV2: false };
}

export function detectBestLayoutId(
    client: { layouts?: any[] } | null | undefined,
    rows: Record<string, any>[],
    explicitLayoutId?: string | null
): string | null {
    const layouts = Array.isArray(client?.layouts) ? client!.layouts : [];
    if (layouts.length === 0) return null;

    if (explicitLayoutId && layouts.some((l: any) => l.id === explicitLayoutId)) {
        return explicitLayoutId;
    }

    // Tenta identificar o layout comparando os IDs de coluna presentes nas linhas salvas
    if (rows.length > 0) {
        const presentKeys = new Set<string>();
        rows.forEach((r) => {
            Object.keys(r || {}).forEach((k) => {
                if (!k.startsWith("_")) presentKeys.add(k);
            });
        });

        let bestId: string | null = null;
        let bestScore = 0;

        layouts.forEach((lay: any) => {
            const cols = Array.isArray(lay.columns) ? lay.columns : [];
            let score = 0;
            cols.forEach((c: any) => {
                if (presentKeys.has(c.id)) score++;
            });
            if (score > bestScore) {
                bestScore = score;
                bestId = lay.id;
            }
        });

        if (bestId && bestScore > 0) {
            return bestId;
        }
    }

    // Fallback: layout padrão não-vendido
    const defaultLayout =
        layouts.find(
            (l: any) =>
                l.categoria !== "vendido" &&
                !String(l.nome || "").toLowerCase().includes("vendido") &&
                l.tipo !== "vendido"
        ) || layouts[0];

    return defaultLayout?.id || null;
}

export function getTargetColumnsForDesignState(
    client: { columns?: any[]; layouts?: any[] } | null | undefined,
    rows: Record<string, any>[],
    explicitLayoutId?: string | null
): { targetLayoutId: string | null; targetColumns: any[]; allColumns: any[] } {
    const layouts = Array.isArray(client?.layouts) ? client!.layouts : [];
    const targetLayoutId = detectBestLayoutId(client, rows, explicitLayoutId);
    const targetLayout = targetLayoutId ? layouts.find((l: any) => l.id === targetLayoutId) : null;
    const targetColumns = Array.isArray(targetLayout?.columns)
        ? targetLayout.columns
        : Array.isArray(client?.columns)
        ? client!.columns
        : [];

    const allMap = new Map<string, any>();
    targetColumns.forEach((c: any) => {
        if (c?.id) allMap.set(c.id, c);
    });
    layouts.forEach((lay: any) => {
        if (Array.isArray(lay?.columns)) {
            lay.columns.forEach((c: any) => {
                if (c?.id && !allMap.has(c.id)) allMap.set(c.id, c);
            });
        }
    });
    if (Array.isArray(client?.columns)) {
        client!.columns.forEach((c: any) => {
            if (c?.id && !allMap.has(c.id)) allMap.set(c.id, c);
        });
    }

    return {
        targetLayoutId,
        targetColumns,
        allColumns: Array.from(allMap.values()),
    };
}

function findMatchingValueInDados(dados: Record<string, any>, col: any): { found: boolean; value: any } {
    if (!dados || typeof dados !== "object") return { found: false, value: undefined };

    if (col.name && dados[col.name] !== undefined) {
        return { found: true, value: dados[col.name] };
    }
    if (col.id && dados[col.id] !== undefined) {
        return { found: true, value: dados[col.id] };
    }

    const colNorm = normalizeColumnKey(col.name);
    if (colNorm) {
        for (const [k, v] of Object.entries(dados)) {
            if (k.startsWith("_") || k === "clickup_status_updated") continue;
            if (normalizeColumnKey(k) === colNorm) {
                return { found: true, value: v };
            }
        }
    }

    // Fallback para campo de preço/valor (ex: "Valor" vs "Preço")
    if (colNorm.includes("pre") || colNorm.includes("valor")) {
        for (const [k, v] of Object.entries(dados)) {
            if (k.startsWith("_") || k === "clickup_status_updated") continue;
            const kNorm = normalizeColumnKey(k);
            if (kNorm === "valor" || kNorm === "preco" || kNorm.startsWith("valor") || kNorm.startsWith("preco")) {
                return { found: true, value: v };
            }
        }
    }

    return { found: false, value: undefined };
}

export function syncDadosIntoDesignRows(
    rows: Record<string, any>[],
    dados: Record<string, any> | null | undefined,
    targetColumns: any[],
    allColumns?: any[],
    vehicleId?: string
): Record<string, any>[] {
    const usedIds = new Set<string>();
    const targetColIds = new Set(targetColumns.map((c: any) => c.id));
    const colsToCheck = allColumns && allColumns.length > 0 ? allColumns : targetColumns;

    return rows.map((row, rowIdx) => {
        const nextRow: Record<string, any> = { ...row };

        // Garantir _id único por linha
        if (!nextRow._id || usedIds.has(String(nextRow._id))) {
            nextRow._id = typeof crypto !== "undefined" && crypto.randomUUID
                ? crypto.randomUUID()
                : `${Date.now()}-${rowIdx}-${Math.random().toString(36).slice(2, 9)}`;
        }
        usedIds.add(String(nextRow._id));

        if (vehicleId) {
            nextRow._vehicleId = vehicleId;
        }

        if (dados && typeof dados === "object") {
            colsToCheck.forEach((col: any) => {
                if (!col || col.type === "image" || col.type === "checkbox") return;

                const isTargetCol = targetColIds.has(col.id);
                const hasExistingKey = Object.prototype.hasOwnProperty.call(nextRow, col.id);

                // Não poluir a linha com UUIDs de outros layouts que não estão presentes nela
                if (!isTargetCol && !hasExistingKey) return;

                const match = findMatchingValueInDados(dados, col);
                if (!match.found) return;

                const currentVal = nextRow[col.id];
                const hasNonEmptyCurrentVal =
                    currentVal !== undefined &&
                    currentVal !== null &&
                    String(currentVal).trim() !== "";

                // Na 1ª linha sempre sincroniza; nas linhas seguintes (ex: carrossel 2..10),
                // sincroniza se a linha já possuía valor naquele campo (preservando linhas secundárias intencionalmente em branco)
                if (rowIdx === 0 || hasNonEmptyCurrentVal) {
                    nextRow[col.id] = match.value;
                }
            });
        }

        return nextRow;
    });
}

export function syncDadosIntoDesignState(
    designState: any,
    dados: Record<string, any> | null | undefined,
    client: { columns?: any[]; layouts?: any[] } | null | undefined,
    vehicleId?: string
): any {
    if (!designState) return null;

    const extracted = extractDesignStateRows(designState);
    if (extracted.rows.length === 0) return designState;

    const explicitLayoutId = extracted.layoutId || dados?._layoutId || null;
    const { targetColumns, allColumns } = getTargetColumnsForDesignState(client, extracted.rows, explicitLayoutId);
    const syncedRows = syncDadosIntoDesignRows(extracted.rows, dados, targetColumns, allColumns, vehicleId);

    if (extracted.isV2) {
        return {
            ...designState,
            rows: syncedRows,
        };
    }

    if (Array.isArray(designState)) {
        return syncedRows;
    }

    return syncedRows[0] || designState;
}
