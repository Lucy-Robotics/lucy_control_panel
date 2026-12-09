/*
 * Copyright 2025-2026 Lucy Robotics Team
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { isMockHardware } from '../../Utils/productionMode.ts';
import { RobotDescriptionHandler } from './handlers/RobotDescription.handler.ts';

export function whileHardware(start: () => () => void): () => void {
  let stop: (() => void) | null = null;
  const stopWatching = RobotDescriptionHandler.getInstance().subscribe((urdf) => {
    const hardware = urdf === null || !isMockHardware(urdf);
    if (hardware && !stop) {
      stop = start();
    } else if (!hardware && stop) {
      stop();
      stop = null;
    }
  });
  return () => {
    stopWatching();
    stop?.();
    stop = null;
  };
}
