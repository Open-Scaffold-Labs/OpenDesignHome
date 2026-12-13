import React, { useRef, useState } from 'react';
import { Sun, Sunset, Moon } from 'lucide-react';
import { ImmersiveRoomViewer } from '@openscaffold/room-3d/viewer';
import { challengeRoom3dAdapter } from '../game/room3dAdapter.mjs';

const TIME_PRESETS = [
  { id: 'morning', label: 'Morning', sub: '10 AM', minutes: 600, Icon: Sun },
  { id: 'golden', label: 'Golden Hour', sub: '6 PM', minutes: 1080, Icon: Sunset },
  { id: 'evening', label: 'Evening', sub: '7 PM', minutes: 1140, Icon: Moon },
];

export default function ChallengeRoomViewer({
  scene,
  challenge,
  selectedSlotId,
  onSelectSlot,
}) {
  const wrapperRef = useRef(null);
  const [viewerPreset, setViewerPreset] = useState(() => ({
    challengeId: challenge.id,
    version: 0,
    mode: '3d',
    minutes: challenge.brief?.targetTimeMinutes ?? 600,
  }));

  // Reset lighting preset to the brief's target hour when switching challenges
  const effectivePreset =
    viewerPreset.challengeId === challenge.id
      ? viewerPreset
      : {
          challengeId: challenge.id,
          version: 0,
          mode: '3d',
          minutes: challenge.brief?.targetTimeMinutes ?? 600,
        };

  function handleTimePreset(minutes) {
    // Preserve whichever view mode (plan / 3d / interior / walk) Cindy is currently using
    const activeMode =
      wrapperRef.current?.querySelector('[data-immersive-viewer]')?.getAttribute('data-view-mode') ||
      effectivePreset.mode ||
      '3d';
    setViewerPreset((prev) => ({
      challengeId: challenge.id,
      version: prev.version + 1,
      mode: activeMode,
      minutes,
    }));
  }

  return (
    <div ref={wrapperRef} className="relative flex flex-col gap-2.5">
      {/* Quick lighting check strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-stone-200/90 bg-white/90 px-3.5 py-2 shadow-sm">
        <div className="flex items-center gap-2 text-xs text-stone-600">
          <span className="inline-block h-2 w-2 rounded-full bg-amber-500" aria-hidden="true" />
          <span className="font-medium text-stone-800">Brief target light:</span>
          <span>{challenge.brief?.targetTimeLabel || '10:00 AM'}</span>
          <span className="hidden text-stone-400 sm:inline">· Click any piece in 3D to customize it</span>
        </div>

        <div role="group" aria-label="Quick lighting check presets" className="flex items-center gap-1.5">
          {TIME_PRESETS.map(({ id, label, sub, minutes, Icon }) => {
            const isTarget = Math.abs(minutes - (challenge.brief?.targetTimeMinutes ?? 600)) <= 60;
            const isActive = effectivePreset.minutes === minutes;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleTimePreset(minutes)}
                aria-label={`Check room lighting at ${label} (${sub})`}
                className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium transition-all ${
                  isActive
                    ? 'bg-amber-900 text-amber-50 shadow-sm'
                    : isTarget
                    ? 'border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                    : 'border border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Check {sub}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Live @openscaffold/room-3d Viewer */}
      <div className="overflow-hidden rounded-2xl shadow-md">
        <ImmersiveRoomViewer
          key={`${challenge.id}-${effectivePreset.version}`}
          scene={scene}
          adapter={challengeRoom3dAdapter}
          selected={selectedSlotId}
          onSelect={(itemId) => onSelectSlot?.(itemId)}
          initialMode={effectivePreset.mode}
          initialTimeMinutes={effectivePreset.minutes}
          initialShowFurniture={true}
          initialShowDimensions={false}
        />
      </div>
    </div>
  );
}
