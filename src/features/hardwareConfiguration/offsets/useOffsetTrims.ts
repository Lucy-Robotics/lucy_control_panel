/*
 * Copyright 2026 Lucy Robotics Team
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useActiveHardwareRos } from '../../../contexts/ActiveHardwareRosContext.tsx';
import { applyOffsetTrims, type AppliedTrims } from './applyOffsetTrims.ts';
import {
    clampCorrection,
    pendingCorrections,
    trimmableActuators,
    type Corrections,
} from './offsetTrimModel.ts';

export type TrimPhase = 'editing' | 'applying' | 'applied' | 'failed';

export function useOffsetTrims() {
    const { activeHardwareDoc, serverRobotPackage, refetchActiveHardware } = useActiveHardwareRos();
    const [corrections, setCorrections] = useState<Corrections>({});
    const [phase, setPhase] = useState<TrimPhase>('editing');
    const [detail, setDetail] = useState('');
    const [applied, setApplied] = useState<AppliedTrims | null>(null);
    const mounted = useRef(true);

    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);

    const actuators = useMemo(() => trimmableActuators(activeHardwareDoc), [activeHardwareDoc]);
    const pending = useMemo(() => pendingCorrections(corrections), [corrections]);
    const pendingCount = Object.keys(pending).length;

    const setCorrection = useCallback((joint: string, rad: number) => {
        setCorrections((prev) => ({ ...prev, [joint]: clampCorrection(rad) }));
        setPhase((p) => (p === 'applying' ? p : 'editing'));
    }, []);

    const resetAll = useCallback(() => {
        setCorrections({});
        setPhase('editing');
    }, []);

    const apply = useCallback(async () => {
        if (pendingCount === 0) return;
        setPhase('applying');
        try {
            const done = await applyOffsetTrims({
                corrections: pending,
                robotPackage: serverRobotPackage,
                onProgress: (text) => mounted.current && setDetail(text),
            });
            await refetchActiveHardware();
            if (!mounted.current) return;
            setApplied(done);
            setCorrections({});
            setPhase('applied');
            setDetail('');
        } catch (e) {
            if (!mounted.current) return;
            setPhase('failed');
            setDetail(e instanceof Error ? e.message : String(e));
        }
    }, [pending, pendingCount, serverRobotPackage, refetchActiveHardware]);

    return {
        actuators,
        corrections,
        pendingCount,
        setCorrection,
        resetAll,
        phase,
        busy: phase === 'applying',
        detail,
        applied,
        apply,
    };
}

export type OffsetTrims = ReturnType<typeof useOffsetTrims>;
