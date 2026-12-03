/*
 * Copyright 2026 Lucy Robotics Team
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { asMapping } from './documentHelpers';

export const PHYSICAL_LIMIT_KEYS = ['offset', 'limit_min', 'limit_max', 'default'] as const;

export function missingPhysicalLimits(doc: Record<string, unknown> | null | undefined): string[] {
    const actuators = doc?.actuators;
    if (!Array.isArray(actuators)) return [];
    return actuators
        .map(asMapping)
        .filter((a): a is Record<string, unknown> => a !== null)
        .filter((a) => a.enabled !== false)
        .filter((a) => !PHYSICAL_LIMIT_KEYS.every((key) => key in a))
        .map((a) => (typeof a.id === 'string' && a.id.trim() ? a.id : '<unknown>'));
}
