export interface DesignVersionChange {
    campo: string;
    anterior: string;
    novo: string;
}

export type DesignVersionOrigin =
    | "GERADO_IMAGEM"
    | "REFEITO_IMAGEM"
    | "EDITADO_DADOS"
    | "LEGADO";

export interface DesignVersion {
    id: string;
    versionNumber: number;
    createdAt: string;
    usuario: string;
    origem: DesignVersionOrigin;
    titulo: string;
    layoutId: string | null;
    layoutNome: string | null;
    rowCount: number;
    rows: Record<string, any>[];
    alteracoes?: DesignVersionChange[];
    resumoDados?: Record<string, string>;
    thumbnail?: string | null;
}

export interface DesignStateV2 {
    version: 2;
    layoutId: string | null;
    layoutNome: string | null;
    rows: Record<string, any>[];
}

export interface DesignStateV3 {
    version: 3;
    currentVersionId: string;
    layoutId: string | null;
    layoutNome: string | null;
    rows: Record<string, any>[];
    versions: DesignVersion[];
}

const MAX_STORED_VERSIONS = 30;

function generateSafeId(prefix: string = "ver"): string {
    if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
        return crypto.randomUUID();
    }
    return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function normalizeColumnKey(str: string): string {
    return String(str || "")
        .trim()
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
}

export function isImageUrlString(val: any): boolean {
    if (typeof val !== "string") return false;
    const trimmed = val.trim().toLowerCase();
    return trimmed.startsWith("http://") || trimmed.startsWith("https://") || trimmed.startsWith("data:image/");
}

export function extractThumbnailFromRows(
    rows: Record<string, any>[],
    columns?: any[]
): string | null {
    if (!Array.isArray(rows) || rows.length === 0) return null;

    const imageColIds = new Set(
        (columns || [])
            .filter((c: any) => c?.type === "image")
            .map((c: any) => c.id)
    );

    for (const row of rows) {
        if (!row || typeof row !== "object") continue;

        // Primeiro tenta colunas marcadas como imagem
        for (const colId of imageColIds) {
            const val = row[colId];
            if (isImageUrlString(val)) return String(val).trim();
            if (Array.isArray(val) && val.length > 0 && isImageUrlString(val[0])) {
                return String(val[0]).trim();
            }
        }

        // Fallback: qualquer valor de URL de imagem na linha
        for (const [k, val] of Object.entries(row)) {
            if (k.startsWith("_")) continue;
            if (isImageUrlString(val)) return String(val).trim();
            if (Array.isArray(val) && val.length > 0 && isImageUrlString(val[0])) {
                return String(val[0]).trim();
            }
        }
    }

    return null;
}

export function buildResumoDadosFromRows(
    rows: Record<string, any>[],
    columns: any[],
    fallbackDados?: Record<string, any> | null
): Record<string, string> {
    const resumo: Record<string, string> = {};

    if (Array.isArray(columns) && columns.length > 0 && Array.isArray(rows) && rows.length > 0) {
        columns.forEach((col: any) => {
            if (!col || col.type === "image" || col.type === "checkbox") return;
            const firstWithVal = rows.find(
                (r) =>
                    r &&
                    r[col.id] !== undefined &&
                    r[col.id] !== null &&
                    String(r[col.id]).trim() !== "" &&
                    !isImageUrlString(r[col.id])
            );
            if (firstWithVal) {
                resumo[col.name] = String(firstWithVal[col.id]).trim();
            }
        });
    }

    if (Object.keys(resumo).length === 0 && fallbackDados && typeof fallbackDados === "object") {
        Object.entries(fallbackDados).forEach(([k, v]) => {
            if (k.startsWith("_") || k === "clickup_status_updated") return;
            if (v === undefined || v === null || String(v).trim() === "") return;
            if (isImageUrlString(v)) return;
            const kn = normalizeColumnKey(k);
            if (kn === "formato" || kn.includes("imagem") || kn.includes("foto")) return;
            resumo[k] = String(v).trim();
        });
    }

    return resumo;
}

export function extractDesignStateRows(designState: any): {
    rows: Record<string, any>[];
    layoutId: string | null;
    layoutNome: string | null;
    isV2: boolean;
    isV3: boolean;
} {
    if (!designState) {
        return { rows: [], layoutId: null, layoutNome: null, isV2: false, isV3: false };
    }

    // Formato v3 (versionado)
    if (
        typeof designState === "object" &&
        !Array.isArray(designState) &&
        Array.isArray(designState.versions) &&
        designState.versions.length > 0
    ) {
        const latest =
            designState.versions.find((v: any) => v.id === designState.currentVersionId) ||
            designState.versions[designState.versions.length - 1];
        const latestRows = Array.isArray(latest?.rows)
            ? latest.rows.filter((r: any) => r && typeof r === "object").map((r: any) => ({ ...r }))
            : [];
        return {
            rows: latestRows,
            layoutId: latest?.layoutId || designState.layoutId || null,
            layoutNome: latest?.layoutNome || designState.layoutNome || null,
            isV2: false,
            isV3: true,
        };
    }

    // Formato v2 (multi-linhas sem histórico de versões)
    if (typeof designState === "object" && !Array.isArray(designState) && Array.isArray(designState.rows)) {
        return {
            rows: designState.rows
                .filter((r: any) => r && typeof r === "object")
                .map((r: any) => ({ ...r })),
            layoutId: designState.layoutId || null,
            layoutNome: designState.layoutNome || null,
            isV2: true,
            isV3: false,
        };
    }

    // Array direto
    if (Array.isArray(designState)) {
        return {
            rows: designState
                .filter((r: any) => r && typeof r === "object")
                .map((r: any) => ({ ...r })),
            layoutId: null,
            layoutNome: null,
            isV2: false,
            isV3: false,
        };
    }

    // Legado v1 (objeto único de 1 linha)
    if (typeof designState === "object") {
        return {
            rows: [{ ...designState }],
            layoutId: designState._layoutId || null,
            layoutNome: null,
            isV2: false,
            isV3: false,
        };
    }

    return { rows: [], layoutId: null, layoutNome: null, isV2: false, isV3: false };
}

export function extractDesignVersions(
    designState: any,
    options?: {
        fallbackDados?: Record<string, any> | null;
        fallbackColumns?: any[];
        fallbackCreatedAt?: string;
    }
): { versions: DesignVersion[]; isVersioned: boolean } {
    if (!designState) {
        return { versions: [], isVersioned: false };
    }

    if (
        typeof designState === "object" &&
        !Array.isArray(designState) &&
        Array.isArray(designState.versions) &&
        designState.versions.length > 0
    ) {
        const normalized: DesignVersion[] = designState.versions.map((v: any, idx: number) => {
            const safeRows = Array.isArray(v.rows)
                ? v.rows.filter((r: any) => r && typeof r === "object").map((r: any) => ({ ...r }))
                : [];
            return {
                id: v.id || `ver-${idx + 1}`,
                versionNumber: typeof v.versionNumber === "number" ? v.versionNumber : idx + 1,
                createdAt: v.createdAt || options?.fallbackCreatedAt || new Date().toISOString(),
                usuario: v.usuario || "Sistema",
                origem: v.origem || "GERADO_IMAGEM",
                titulo: v.titulo || `Versão ${idx + 1}`,
                layoutId: v.layoutId || null,
                layoutNome: v.layoutNome || null,
                rowCount: typeof v.rowCount === "number" ? v.rowCount : safeRows.length,
                rows: safeRows,
                alteracoes: Array.isArray(v.alteracoes) ? v.alteracoes : undefined,
                resumoDados:
                    v.resumoDados && Object.keys(v.resumoDados).length > 0
                        ? v.resumoDados
                        : buildResumoDadosFromRows(safeRows, options?.fallbackColumns || [], options?.fallbackDados),
                thumbnail: v.thumbnail ?? extractThumbnailFromRows(safeRows, options?.fallbackColumns),
            };
        });
        return { versions: normalized, isVersioned: true };
    }

    // Converte legado (v1 ou v2) em uma Versão 1 virtual para manter 100% de retrocompatibilidade
    const extracted = extractDesignStateRows(designState);
    if (extracted.rows.length === 0) {
        return { versions: [], isVersioned: false };
    }

    const legacyVersion: DesignVersion = {
        id: "legacy-v1",
        versionNumber: 1,
        createdAt: options?.fallbackCreatedAt || "",
        usuario: "Versão anterior",
        origem: extracted.isV2 ? "GERADO_IMAGEM" : "LEGADO",
        titulo: extracted.layoutNome
            ? `Versão Anterior (${extracted.layoutNome})`
            : "Versão Salva Anteriormente",
        layoutId: extracted.layoutId || options?.fallbackDados?._layoutId || null,
        layoutNome: extracted.layoutNome || null,
        rowCount: extracted.rows.length,
        rows: extracted.rows,
        resumoDados: buildResumoDadosFromRows(
            extracted.rows,
            options?.fallbackColumns || [],
            options?.fallbackDados
        ),
        thumbnail: extractThumbnailFromRows(extracted.rows, options?.fallbackColumns),
    };

    return { versions: [legacyVersion], isVersioned: false };
}

export function appendDesignVersion(
    existingDesignState: any,
    params: {
        usuario: string;
        origem: DesignVersionOrigin;
        titulo: string;
        layoutId: string | null;
        layoutNome: string | null;
        rows: Record<string, any>[];
        columns?: any[];
        alteracoes?: DesignVersionChange[];
        fallbackDados?: Record<string, any> | null;
    }
): { designState: DesignStateV3; newVersion: DesignVersion } {
    const { versions: prevVersions } = extractDesignVersions(existingDesignState, {
        fallbackDados: params.fallbackDados,
        fallbackColumns: params.columns,
    });

    const maxNum = prevVersions.reduce((acc, v) => Math.max(acc, v.versionNumber || 0), 0);
    const nextNumber = maxNum + 1;

    const cleanRows = params.rows.map((r) => ({ ...r }));
    const newVersion: DesignVersion = {
        id: generateSafeId(`v${nextNumber}`),
        versionNumber: nextNumber,
        createdAt: new Date().toISOString(),
        usuario: params.usuario || "Usuário",
        origem: params.origem,
        titulo: params.titulo,
        layoutId: params.layoutId,
        layoutNome: params.layoutNome,
        rowCount: cleanRows.length,
        rows: cleanRows,
        alteracoes: params.alteracoes && params.alteracoes.length > 0 ? params.alteracoes : undefined,
        resumoDados: buildResumoDadosFromRows(cleanRows, params.columns || [], params.fallbackDados),
        thumbnail: extractThumbnailFromRows(cleanRows, params.columns),
    };

    const allVersions = [...prevVersions, newVersion];
    const trimmedVersions =
        allVersions.length > MAX_STORED_VERSIONS
            ? allVersions.slice(allVersions.length - MAX_STORED_VERSIONS)
            : allVersions;

    const designState: DesignStateV3 = {
        version: 3,
        currentVersionId: newVersion.id,
        layoutId: newVersion.layoutId,
        layoutNome: newVersion.layoutNome,
        rows: newVersion.rows,
        versions: trimmedVersions,
    };

    return { designState, newVersion };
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
): { targetLayoutId: string | null; targetLayoutNome: string | null; targetColumns: any[]; allColumns: any[] } {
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
        targetLayoutNome: targetLayout?.nome || null,
        targetColumns,
        allColumns: Array.from(allMap.values()),
    };
}

function findMatchingValueInDados(dados: Record<string, any>, col: any): { found: boolean; value: any; matchedKey?: string } {
    if (!dados || typeof dados !== "object") return { found: false, value: undefined };

    if (col.name && dados[col.name] !== undefined) {
        return { found: true, value: dados[col.name], matchedKey: col.name };
    }
    if (col.id && dados[col.id] !== undefined) {
        return { found: true, value: dados[col.id], matchedKey: col.id };
    }

    const colNorm = normalizeColumnKey(col.name);
    if (colNorm) {
        for (const [k, v] of Object.entries(dados)) {
            if (k.startsWith("_") || k === "clickup_status_updated") continue;
            if (normalizeColumnKey(k) === colNorm) {
                return { found: true, value: v, matchedKey: k };
            }
        }
    }

    if (colNorm.includes("pre") || colNorm.includes("valor")) {
        for (const [k, v] of Object.entries(dados)) {
            if (k.startsWith("_") || k === "clickup_status_updated") continue;
            const kNorm = normalizeColumnKey(k);
            if (kNorm === "valor" || kNorm === "preco" || kNorm.startsWith("valor") || kNorm.startsWith("preco")) {
                return { found: true, value: v, matchedKey: k };
            }
        }
    }

    return { found: false, value: undefined };
}

export function ensureRowsIntegrity(
    rows: Record<string, any>[],
    vehicleId?: string
): Record<string, any>[] {
    const usedIds = new Set<string>();
    return rows.map((row, rowIdx) => {
        const nextRow: Record<string, any> = { ...row };
        if (!nextRow._id || usedIds.has(String(nextRow._id))) {
            nextRow._id = generateSafeId(`row-${rowIdx}`);
        }
        usedIds.add(String(nextRow._id));
        if (vehicleId) {
            nextRow._vehicleId = vehicleId;
        }
        return nextRow;
    });
}

export function syncDadosIntoDesignRows(
    rows: Record<string, any>[],
    dados: Record<string, any> | null | undefined,
    targetColumns: any[],
    allColumns?: any[],
    vehicleId?: string,
    changedKeys?: string[]
): Record<string, any>[] {
    const baseRows = ensureRowsIntegrity(rows, vehicleId);
    if (!dados || typeof dados !== "object") return baseRows;

    const targetColIds = new Set(targetColumns.map((c: any) => c.id));
    const colsToCheck = allColumns && allColumns.length > 0 ? allColumns : targetColumns;
    const changedNormSet = new Set((changedKeys || []).map((k) => normalizeColumnKey(k)));

    return baseRows.map((nextRow, rowIdx) => {
        colsToCheck.forEach((col: any) => {
            if (!col || col.type === "image" || col.type === "checkbox") return;

            const isTargetCol = targetColIds.has(col.id);
            const hasExistingKey = Object.prototype.hasOwnProperty.call(nextRow, col.id);
            if (!isTargetCol && !hasExistingKey) return;

            const match = findMatchingValueInDados(dados, col);
            if (!match.found) return;

            const colNorm = normalizeColumnKey(col.name);
            const matchedNorm = match.matchedKey ? normalizeColumnKey(match.matchedKey) : "";
            const isExplicitlyChanged =
                changedNormSet.size > 0 &&
                (changedNormSet.has(colNorm) || (matchedNorm !== "" && changedNormSet.has(matchedNorm)));

            const currentVal = nextRow[col.id];
            const hasNonEmptyCurrentVal =
                currentVal !== undefined &&
                currentVal !== null &&
                String(currentVal).trim() !== "";

            // Se o campo foi explicitamente alterado (ex: Valor editado em Veículos GOS), aplica em TODAS as linhas do carrossel!
            // Caso contrário, sincroniza na linha 1 e nas linhas que já tinham valor preenchido naquela coluna.
            if (isExplicitlyChanged || rowIdx === 0 || hasNonEmptyCurrentVal) {
                nextRow[col.id] = match.value;
            }
        });

        return nextRow;
    });
}
