/*
 * Copyright 2025-2026 Lucy Robotics Team
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

export function urdfMeshDepths(urdf: string): Map<string, number> {
    const doc = new DOMParser().parseFromString(urdf, 'text/xml');
    const parentOf = new Map<string, string>();
    for (const joint of doc.querySelectorAll('robot > joint')) {
        const child = joint.querySelector('child')?.getAttribute('link');
        const parent = joint.querySelector('parent')?.getAttribute('link');
        if (child && parent) parentOf.set(child, parent);
    }
    const depthOf = new Map<string, number>();
    for (const link of doc.querySelectorAll('robot > link')) {
        let depth = 0;
        for (let p = parentOf.get(link.getAttribute('name') ?? ''); p !== undefined && depth < parentOf.size; p = parentOf.get(p)) depth++;
        for (const mesh of link.querySelectorAll('visual mesh')) {
            const file = mesh.getAttribute('filename');
            if (file && !depthOf.has(file)) depthOf.set(file, depth);
        }
    }
    return depthOf;
}

export function baseFirstOrder(paths: string[], depthOf: Map<string, number>): number[] {
    return paths.map((_, i) => i).sort((a, b) => (depthOf.get(paths[a]) ?? Infinity) - (depthOf.get(paths[b]) ?? Infinity));
}
