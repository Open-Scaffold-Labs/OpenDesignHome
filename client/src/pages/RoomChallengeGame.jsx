import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Sparkles,
  Paintbrush,
  Layers,
  Armchair,
  RotateCcw,
  Trophy,
  Sun,
} from 'lucide-react';
import { CHALLENGES, getChallenge } from '../game/challenges.mjs';
import {
  FLOOR_FINISHES,
  ITEM_FINISHES,
  WALL_FINISHES,
  getFloorFinish,
  getItemFinish,
  getWallFinish,
} from '../game/finishes.mjs';
import {
  PROGRESS_STORAGE_KEY,
  STORAGE_PREFIX,
  buildSceneForState,
  createChallengeState,
  restoreState,
  selectFinish,
  selectOption,
  serializeState,
} from '../game/state.mjs';
import { judge } from '../game/judge/judge.mjs';
import ChallengeRoomViewer from '../components/ChallengeRoomViewer';
import ResultsPanel from '../components/ResultsPanel';

function loadSavedProgress() {
  try {
    const raw = localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveProgress(progress) {
  try {
    localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // ignore storage quota failures
  }
}

function loadSavedChallengeState(challenge) {
  try {
    const raw = localStorage.getItem(`${STORAGE_PREFIX}room_${challenge.id}`);
    return restoreState(raw, challenge);
  } catch {
    return createChallengeState(challenge);
  }
}

function saveChallengeState(challengeId, state) {
  try {
    localStorage.setItem(`${STORAGE_PREFIX}room_${challengeId}`, serializeState(state));
  } catch {
    // ignore storage quota failures
  }
}

export default function RoomChallengeGame() {
  const [challengeId, setChallengeId] = useState(CHALLENGES[0].id);
  const challenge = useMemo(() => getChallenge(challengeId), [challengeId]);

  const [designStates, setDesignStates] = useState(() =>
    Object.fromEntries(CHALLENGES.map((ch) => [ch.id, loadSavedChallengeState(ch)]))
  );
  const [progress, setProgress] = useState(() => loadSavedProgress());
  const [activeTab, setActiveTab] = useState('furniture'); // 'furniture' | 'surfaces'
  const [selectedSlotId, setSelectedSlotId] = useState(() => CHALLENGES[0].slots[0].id);
  const [submittedResult, setSubmittedResult] = useState(null);
  const [isNewBest, setIsNewBest] = useState(false);
  const resultsRef = useRef(null);

  const currentState = designStates[challenge.id] || createChallengeState(challenge);

  // Persist current challenge state on edits
  useEffect(() => {
    saveChallengeState(challenge.id, currentState);
  }, [challenge.id, currentState]);

  // Keep selectedSlotId valid when switching challenges
  useEffect(() => {
    if (!challenge.slots.some((s) => s.id === selectedSlotId)) {
      setSelectedSlotId(challenge.slots[0].id);
    }
  }, [challenge, selectedSlotId]);

  const scene = useMemo(
    () => buildSceneForState(challenge, currentState),
    [challenge, currentState]
  );

  const selectedSlot = useMemo(
    () => challenge.slots.find((s) => s.id === selectedSlotId) || challenge.slots[0],
    [challenge, selectedSlotId]
  );

  const selectedPick = currentState.slots?.[selectedSlot.id] || {
    optionId: selectedSlot.options[0].id,
    finishId: selectedSlot.options[0].finishOptions[0],
  };

  const selectedOption =
    selectedSlot.options.find((o) => o.id === selectedPick.optionId) || selectedSlot.options[0];

  function updateCurrentState(updater) {
    setSubmittedResult(null);
    setDesignStates((prev) => {
      const base = prev[challenge.id] || createChallengeState(challenge);
      const next = updater(base);
      return { ...prev, [challenge.id]: next };
    });
  }

  function handleSelectChallenge(nextId) {
    setChallengeId(nextId);
    setSubmittedResult(null);
    setIsNewBest(false);
    const nextCh = getChallenge(nextId);
    setSelectedSlotId(nextCh.slots[0].id);
  }

  function handleSelectFromViewer(itemId) {
    if (challenge.slots.some((s) => s.id === itemId)) {
      setActiveTab('furniture');
      setSelectedSlotId(itemId);
    }
  }

  function handleSubmitRoom() {
    const prevBest = progress[challenge.id] || null;
    const result = judge(currentState, challenge, { previousBest: prevBest });
    const beatPrev = !prevBest || result.total > prevBest.total;

    if (beatPrev) {
      const nextProgress = {
        ...progress,
        [challenge.id]: {
          total: result.total,
          tierKey: result.tier.key,
          tierLabel: result.tier.label,
          subScores: result.subScores,
        },
      };
      setProgress(nextProgress);
      saveProgress(nextProgress);
    }

    setIsNewBest(beatPrev);
    setSubmittedResult(result);
    requestAnimationFrame(() => {
      resultsRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  }

  function handleResetRoom() {
    updateCurrentState(() => createChallengeState(challenge));
  }

  function handleNextChallenge() {
    const idx = CHALLENGES.findIndex((c) => c.id === challenge.id);
    const next = CHALLENGES[(idx + 1) % CHALLENGES.length];
    handleSelectChallenge(next.id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  const currentIdx = CHALLENGES.findIndex((c) => c.id === challenge.id);
  const completedCount = CHALLENGES.filter((c) => Boolean(progress[c.id])).length;
  const activeWall = getWallFinish(currentState.wallFinishId);
  const activeFloor = getFloorFinish(currentState.floorFinishId);

  return (
    <div className="min-h-screen bg-[#f6f1e9] text-stone-900">
      {/* Top Studio Header */}
      <header className="sticky top-0 z-30 border-b border-stone-200/90 bg-[#fcfaf6]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-stone-900 text-amber-100 shadow-sm">
              <Sparkles className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="font-serif text-lg font-semibold leading-tight text-stone-900 sm:text-xl">
                Open Design Home
              </h1>
              <p className="text-xs text-stone-500">
                Room Challenges · Every piece &amp; finish free for everyone
              </p>
            </div>
          </div>

          {/* 3 Challenge Switcher Pills */}
          <nav aria-label="Room challenges" className="flex flex-wrap items-center gap-2">
            {CHALLENGES.map((ch, idx) => {
              const active = ch.id === challenge.id;
              const best = progress[ch.id];
              return (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() => handleSelectChallenge(ch.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-xs font-semibold transition-all sm:text-sm ${
                    active
                      ? 'bg-stone-900 text-white shadow-sm'
                      : 'border border-stone-200 bg-white text-stone-700 hover:border-stone-300 hover:bg-stone-50'
                  }`}
                >
                  <span className="opacity-70">{idx + 1}.</span>
                  <span>{ch.title}</span>
                  {best && (
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[11px] tabular-nums ${
                        active
                          ? 'bg-amber-400/20 text-amber-200'
                          : 'bg-emerald-50 text-emerald-800'
                      }`}
                    >
                      {best.total.toFixed(0)}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="hidden items-center gap-2 rounded-full border border-amber-200/80 bg-amber-50/70 px-3 py-1.5 text-xs font-medium text-amber-950 lg:inline-flex">
            <Trophy className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
            <span>
              {completedCount}/{CHALLENGES.length} rooms scored
            </span>
          </div>
        </div>
      </header>

      {/* Main Playable Studio Grid: Large 3D Viewer Left | Picker Panel Right */}
      <main className="mx-auto max-w-[1440px] px-4 py-4 sm:px-6 sm:py-5">
        {/* Compact Warm Brief Card */}
        <section
          aria-label="Design brief"
          className="mb-4 rounded-2xl border border-stone-200/90 bg-white/90 px-4 py-3.5 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="max-w-3xl">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-950">
                  {challenge.brief.style}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2.5 py-0.5 text-xs font-medium text-stone-700">
                  <Sun className="h-3 w-3 text-amber-600" aria-hidden="true" />
                  Target {challenge.brief.targetTimeLabel}
                </span>
                <span className="text-xs text-stone-500">
                  {Math.round(challenge.roomWidth / 12)}&apos; × {Math.round(challenge.roomDepth / 12)}&apos; room
                </span>
              </div>
              <p className="mt-1.5 text-sm leading-relaxed text-stone-700">
                {challenge.brief.summary}
              </p>
            </div>

            {/* Brief Target Palette Swatches */}
            <div className="flex items-center gap-2 rounded-xl border border-stone-100 bg-stone-50/90 px-3 py-2">
              <span className="text-xs font-medium text-stone-500">Palette</span>
              <div className="flex items-center gap-1.5">
                {challenge.brief.paletteSwatches.map((swatch) => (
                  <span
                    key={swatch.name}
                    title={swatch.name}
                    aria-label={swatch.name}
                    className="h-6 w-6 rounded-full border border-stone-300/80 shadow-inner"
                    style={{ backgroundColor: swatch.hex }}
                  />
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Viewer + Picker Workspace */}
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
          {/* Left / Top: Large 3D Viewer */}
          <div className="lg:col-span-7 xl:col-span-8">
            <ChallengeRoomViewer
              scene={scene}
              challenge={challenge}
              selectedSlotId={selectedSlotId}
              onSelectSlot={handleSelectFromViewer}
            />
          </div>

          {/* Right / Bottom Sheet: Furniture & Finish Picker */}
          <aside
            aria-label="Room designer controls"
            className="flex flex-col rounded-3xl border border-stone-200/90 bg-white p-4 shadow-md sm:p-5 lg:sticky lg:top-20 lg:col-span-5 xl:col-span-4"
          >
            {/* Picker Mode Tabs */}
            <div
              role="tablist"
              aria-label="Customize room sections"
              className="grid grid-cols-2 gap-1 rounded-2xl bg-stone-100 p-1"
            >
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'furniture'}
                onClick={() => setActiveTab('furniture')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-all sm:text-sm ${
                  activeTab === 'furniture'
                    ? 'bg-white text-stone-900 shadow-sm'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <Armchair className="h-4 w-4" aria-hidden="true" />
                <span>Furniture ({challenge.slots.length})</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'surfaces'}
                onClick={() => setActiveTab('surfaces')}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-all sm:text-sm ${
                  activeTab === 'surfaces'
                    ? 'bg-white text-stone-900 shadow-sm'
                    : 'text-stone-600 hover:text-stone-900'
                }`}
              >
                <Paintbrush className="h-4 w-4" aria-hidden="true" />
                <span>Walls &amp; Floor</span>
              </button>
            </div>

            {activeTab === 'furniture' ? (
              <div className="mt-4 flex flex-col gap-4">
                {/* Slot Selector Chips */}
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                      1. Pick a Spot
                    </span>
                    <span className="text-xs text-stone-400">All slots open</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {challenge.slots.map((slot) => {
                      const active = slot.id === selectedSlot.id;
                      const pick = currentState.slots?.[slot.id];
                      const fin = getItemFinish(pick?.finishId);
                      return (
                        <button
                          key={slot.id}
                          type="button"
                          onClick={() => setSelectedSlotId(slot.id)}
                          aria-pressed={active}
                          className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-all ${
                            active
                              ? 'bg-stone-900 text-white shadow-sm'
                              : 'border border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100'
                          }`}
                        >
                          <span
                            className="h-2.5 w-2.5 rounded-full border border-black/15"
                            style={{ backgroundColor: fin.hex }}
                            aria-hidden="true"
                          />
                          <span>{slot.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Furniture Option Cards for Selected Slot */}
                <div>
                  <span className="mb-2 block text-xs font-semibold uppercase tracking-wide text-stone-500">
                    2. Choose {selectedSlot.label} Style
                  </span>
                  <div className="space-y-2">
                    {selectedSlot.options.map((opt) => {
                      const chosen = opt.id === selectedOption.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            updateCurrentState((st) =>
                              selectOption(st, challenge, selectedSlot.id, opt.id)
                            )
                          }
                          aria-pressed={chosen}
                          className={`flex w-full items-start justify-between gap-3 rounded-2xl border p-3 text-left transition-all ${
                            chosen
                              ? 'border-amber-600 bg-amber-50/70 shadow-sm'
                              : 'border-stone-200 bg-white hover:border-stone-300 hover:bg-stone-50/70'
                          }`}
                        >
                          <div>
                            <div className="text-sm font-semibold text-stone-900">{opt.name}</div>
                            <div className="mt-0.5 text-xs leading-snug text-stone-600">
                              {opt.tagline}
                            </div>
                          </div>
                          {chosen && (
                            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-700 text-white">
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Finish Swatches for Selected Option */}
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                      3. Pick Finish
                    </span>
                    <span className="text-xs font-medium text-stone-700">
                      {getItemFinish(selectedPick.finishId).name}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {selectedOption.finishOptions.map((fid) => {
                      const fin = ITEM_FINISHES[fid];
                      if (!fin) return null;
                      const chosen = fid === selectedPick.finishId;
                      return (
                        <button
                          key={fid}
                          type="button"
                          onClick={() =>
                            updateCurrentState((st) =>
                              selectFinish(st, challenge, selectedSlot.id, fid)
                            )
                          }
                          aria-label={`Set ${selectedSlot.label} finish to ${fin.name}`}
                          aria-pressed={chosen}
                          className={`inline-flex items-center gap-2 rounded-full border px-2.5 py-1.5 text-xs font-medium transition-all ${
                            chosen
                              ? 'border-stone-900 bg-stone-900 text-white shadow-sm'
                              : 'border-stone-200 bg-stone-50 text-stone-700 hover:border-stone-300 hover:bg-white'
                          }`}
                        >
                          <span
                            className="h-4 w-4 rounded-full border border-black/15"
                            style={{ backgroundColor: fin.hex }}
                            aria-hidden="true"
                          />
                          <span>{fin.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-4 flex flex-col gap-5">
                {/* Wall Paint Picker */}
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                      Wall Paint
                    </span>
                    <span className="text-xs font-medium text-stone-700">{activeWall.name}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {WALL_FINISHES.map((wf) => {
                      const chosen = wf.id === currentState.wallFinishId;
                      return (
                        <button
                          key={wf.id}
                          type="button"
                          onClick={() =>
                            updateCurrentState((st) => selectFinish(st, challenge, 'wall', wf.id))
                          }
                          aria-pressed={chosen}
                          className={`flex items-center gap-2.5 rounded-2xl border p-2.5 text-left text-xs font-medium transition-all ${
                            chosen
                              ? 'border-stone-900 bg-amber-50/70 text-stone-900 shadow-sm'
                              : 'border-stone-200 bg-white text-stone-700 hover:border-stone-300'
                          }`}
                        >
                          <span
                            className="h-6 w-6 shrink-0 rounded-full border border-stone-300"
                            style={{ backgroundColor: wf.hex }}
                            aria-hidden="true"
                          />
                          <span className="leading-tight">{wf.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Floor Finish Picker */}
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wide text-stone-500">
                      Flooring
                    </span>
                    <span className="text-xs font-medium text-stone-700">{activeFloor.name}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    {FLOOR_FINISHES.map((ff) => {
                      const chosen = ff.id === currentState.floorFinishId;
                      return (
                        <button
                          key={ff.id}
                          type="button"
                          onClick={() =>
                            updateCurrentState((st) => selectFinish(st, challenge, 'floor', ff.id))
                          }
                          aria-pressed={chosen}
                          className={`flex items-center gap-2.5 rounded-2xl border p-2.5 text-left text-xs font-medium transition-all ${
                            chosen
                              ? 'border-stone-900 bg-amber-50/70 text-stone-900 shadow-sm'
                              : 'border-stone-200 bg-white text-stone-700 hover:border-stone-300'
                          }`}
                        >
                          <span
                            className="h-6 w-6 shrink-0 rounded-full border border-stone-300"
                            style={{ backgroundColor: ff.hex }}
                            aria-hidden="true"
                          />
                          <span className="leading-tight">{ff.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Helpful Design Tips */}
                <div className="rounded-2xl border border-amber-200/70 bg-amber-50/50 p-3.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-950">
                    <Layers className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />
                    <span>Designer Tips</span>
                  </div>
                  <ul className="mt-1.5 space-y-1 text-xs leading-relaxed text-amber-900/85">
                    {challenge.brief.tips.map((tip, idx) => (
                      <li key={idx}>• {tip}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            {/* Submit & Reset Footer */}
            <div className="mt-5 flex items-center gap-2 border-t border-stone-200/80 pt-4">
              <button
                type="button"
                onClick={handleResetRoom}
                aria-label="Reset room to starter selections"
                className="inline-flex items-center justify-center gap-1.5 rounded-full border border-stone-200 bg-stone-50 px-3.5 py-3 text-xs font-semibold text-stone-700 transition-colors hover:bg-stone-100"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reset</span>
              </button>

              <button
                type="button"
                onClick={handleSubmitRoom}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-full bg-amber-800 px-5 py-3 text-sm font-semibold text-amber-50 shadow-sm transition-all hover:bg-amber-900 active:scale-[0.99]"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>Submit Room</span>
              </button>
            </div>
          </aside>
        </div>

        {/* Instant Deterministic Results Panel */}
        {submittedResult && (
          <div ref={resultsRef} className="mt-6">
            <ResultsPanel
              challenge={challenge}
              result={submittedResult}
              isNewBest={isNewBest}
              hasNextChallenge={currentIdx < CHALLENGES.length - 1}
              onTryAgain={() => {
                setSubmittedResult(null);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              onNextChallenge={handleNextChallenge}
            />
          </div>
        )}
      </main>
    </div>
  );
}
