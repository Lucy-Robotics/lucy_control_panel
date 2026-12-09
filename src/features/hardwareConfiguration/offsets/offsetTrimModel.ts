/*
 * Copyright 2026 Lucy Robotics Team
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

export const MAX_CORRECTION_RAD = Math.PI / 12;

type Row = Record<string, unknown>;

export type Corrections = Record<string, number>;

export interface TrimmableActuator {
    id: string;
    joint: string;
}

export interface TrimmedActuator {
    id: string;
    joint: string;
    offsetBefore: number;
    offsetAfter: number;
}

export interface TrimResult {
    doc: Row;
    trimmed: TrimmedActuator[];
}

const isRow = (value: unknown): value is Row =>
    Boolean(value) && typeof value === 'object' && !Array.isArray(value);

const finiteOr = (value: unknown, fallback: number): number => {
    const n = Number(value);
    return Number.isFinite(n) ? n : fallback;
};

const nonZeroOr = (value: unknown, fallback: number): number => {
    const n = Number(value);
    return Number.isFinite(n) && n !== 0 ? n : fallback;
};

const jointOf = (row: Row): string => String(row.urdf_joint ?? '').trim();

const isTrimmable = (row: unknown): row is Row =>
    isRow(row) && row.enabled !== false && jointOf(row) !== '' && Number.isFinite(Number(row.offset));

export function clampCorrection(correctionRad: number): number {
    return Math.min(MAX_CORRECTION_RAD, Math.max(-MAX_CORRECTION_RAD, correctionRad));
}

export function offsetDeltaFor(correctionRad: number, direction: number, scale: number): number {
    return -correctionRad / (direction * scale);
}

export function trimmableActuators(doc: Row | null): TrimmableActuator[] {
    const actuators = doc && Array.isArray(doc.actuators) ? doc.actuators : [];
    return actuators.filter(isTrimmable).map((row) => ({
        id: String(row.id ?? jointOf(row)),
        joint: jointOf(row),
    }));
}

export function pendingCorrections(corrections: Corrections): Corrections {
    return Object.fromEntries(Object.entries(corrections).filter(([, rad]) => rad !== 0));
}

function trimRow(row: Row, correctionRad: number): Row {
    const offsetBefore = finiteOr(row.offset, 0);
    const delta = offsetDeltaFor(
        clampCorrection(correctionRad),
        nonZeroOr(row.direction, 1),
        nonZeroOr(row.scale, 1),
    );
    const defaultBefore = finiteOr(row.default, offsetBefore);
    const low = finiteOr(row.limit_min, -Infinity);
    const high = finiteOr(row.limit_max, Infinity);
    return {
        ...row,
        offset: offsetBefore + delta,
        default: Math.min(high, Math.max(low, defaultBefore + delta)),
    };
}

export function trimJointOffsets(doc: Row, corrections: Corrections): TrimResult {
    const wanted = pendingCorrections(corrections);
    const actuators = Array.isArray(doc.actuators) ? doc.actuators.slice() : [];
    const trimmed: TrimmedActuator[] = [];
    actuators.forEach((row, index) => {
        if (!isTrimmable(row) || !(jointOf(row) in wanted)) return;
        const next = trimRow(row, wanted[jointOf(row)]);
        actuators[index] = next;
        trimmed.push({
            id: String(row.id ?? jointOf(row)),
            joint: jointOf(row),
            offsetBefore: Number(row.offset),
            offsetAfter: Number(next.offset),
        });
    });
    const missing = Object.keys(wanted).filter((joint) => !trimmed.some((t) => t.joint === joint));
    if (missing.length > 0) {
        throw new Error(`No calibrated actuator drives ${missing.join(', ')}.`);
    }
    return { doc: { ...doc, actuators }, trimmed };
}

export function previewAngles(angles: Map<string, number>, corrections: Corrections): Map<string, number> {
    const wanted = Object.entries(pendingCorrections(corrections)).filter(([joint]) => angles.has(joint));
    if (wanted.length === 0) return angles;
    const next = new Map(angles);
    for (const [joint, rad] of wanted) next.set(joint, (angles.get(joint) as number) + rad);
    return next;
}
