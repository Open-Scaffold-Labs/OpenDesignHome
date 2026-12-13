import React, { useEffect, useState } from 'react';
import { Award, CheckCircle2, ArrowRight, RotateCcw, Sparkles, Trophy, Info } from 'lucide-react';

const SUB_BAR_COLORS = {
  layout: 'bg-emerald-600',
  palette: 'bg-amber-600',
  lighting: 'bg-sky-600',
  brief: 'bg-rose-600',
};

export default function ResultsPanel({
  challenge,
  result,
  isNewBest,
  hasNextChallenge,
  onTryAgain,
  onNextChallenge,
}) {
  const [displayScore, setDisplayScore] = useState(0);

  // Gentle count-up animation when results appear
  useEffect(() => {
    let frameId = 0;
    const start = performance.now();
    const duration = 680;
    const target = result?.total ?? 0;

    const tick = (now) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplayScore(Math.round(target * eased * 10) / 10);
      if (t < 1) frameId = requestAnimationFrame(tick);
    };
    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [result?.total]);

  if (!result) return null;

  const isCelebration = result.tier?.key === 'principal' || result.tier?.key === 'stylist';

  return (
    <section
      aria-label="Room judging results"
      className="relative overflow-hidden rounded-3xl border border-amber-200/90 bg-gradient-to-b from-amber-50/80 via-white to-stone-50/90 p-5 shadow-lg sm:p-6"
    >
      {/* Pure CSS celebration sparkles when earning Stylist or Principal tier */}
      {isCelebration && (
        <div aria-hidden="true" className="odh-confetti-stage pointer-events-none absolute inset-x-0 top-0 h-28 overflow-hidden">
          {Array.from({ length: 14 }).map((_, i) => (
            <span
              key={i}
              className="odh-sparkle"
              style={{
                left: `${6 + i * 6.8}%`,
                animationDelay: `${(i % 5) * 0.14}s`,
                backgroundColor: ['#d97706', '#5c7c69', '#8da9bb', '#c5a059', '#b96548'][i % 5],
              }}
            />
          ))}
        </div>
      )}

      {/* Header Score + Tier Badge */}
      <div className="relative flex flex-wrap items-center justify-between gap-4 border-b border-stone-200/80 pb-5">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900">
            <Award className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{result.tier?.label || 'Scored'}</span>
            {isNewBest && (
              <span className="ml-1 rounded-full bg-emerald-700 px-2 py-0.5 text-[10px] font-bold text-white">
                New Best!
              </span>
            )}
          </div>
          <h2 className="mt-2 font-serif text-2xl font-semibold text-stone-900">
            {result.tier?.headline}
          </h2>
          <p className="mt-1 text-sm text-stone-600">
            {challenge.title} · {challenge.brief?.style}
            {result.tier?.nextTarget
              ? ` · Beat ${result.tier.nextTarget.score} to out-design ${result.tier.nextTarget.name} (${result.tier.nextTarget.tier})`
              : ' · Top Studio League tier achieved!'}
          </p>
        </div>

        <div className="flex items-baseline gap-1 rounded-2xl border border-amber-200 bg-white px-5 py-3 shadow-sm">
          <span className="font-serif text-4xl font-bold tabular-nums text-stone-900">
            {displayScore.toFixed(1)}
          </span>
          <span className="text-sm font-medium text-stone-500">/ 100</span>
        </div>
      </div>

      {/* 4 Sub-score Bars with transparent formula explanations */}
      <div className="mt-5 grid gap-3.5 sm:grid-cols-2">
        {result.subScores.map((dim) => (
          <div
            key={dim.key}
            className="rounded-2xl border border-stone-200/80 bg-white p-3.5 shadow-sm"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-sm font-semibold text-stone-800">{dim.label}</span>
              <span className="text-sm font-bold tabular-nums text-stone-900">
                {dim.score.toFixed(1)}
                <span className="ml-1 text-xs font-normal text-stone-400">({dim.weight}%)</span>
              </span>
            </div>
            <div
              className="mt-2 h-2 w-full overflow-hidden rounded-full bg-stone-100"
              role="progressbar"
              aria-valuenow={Math.round(dim.score)}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label={`${dim.label} score`}
            >
              <div
                className={`h-full rounded-full transition-all duration-700 ${
                  SUB_BAR_COLORS[dim.key] || 'bg-stone-700'
                }`}
                style={{ width: `${Math.max(4, Math.min(100, dim.score))}%` }}
              />
            </div>
            <p className="mt-2 text-xs leading-relaxed text-stone-600">{dim.why}</p>
          </div>
        ))}
      </div>

      {/* Judge Notes (Praise & Actionable Tweaks) */}
      <div className="mt-5 rounded-2xl border border-stone-200/80 bg-white p-4">
        <div className="flex items-center gap-2 text-sm font-semibold text-stone-900">
          <Sparkles className="h-4 w-4 text-amber-600" aria-hidden="true" />
          <h3>Studio Critique</h3>
        </div>
        <ul className="mt-2.5 space-y-2">
          {result.notes.map((note, idx) => (
            <li key={idx} className="flex items-start gap-2 text-sm leading-relaxed text-stone-700">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
              <span>{note}</span>
            </li>
          ))}
        </ul>
      </div>

      {/* Transparent Studio League Standings */}
      <div className="mt-5 rounded-2xl border border-stone-200/80 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-stone-900">
            <Trophy className="h-4 w-4 text-amber-600" aria-hidden="true" />
            <h3>Studio League Standings</h3>
          </div>
          <span className="inline-flex items-center gap-1 text-xs text-stone-500">
            <Info className="h-3.5 w-3.5" aria-hidden="true" />
            {result.league?.methodology}
          </span>
        </div>

        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-stone-200 text-stone-500">
                <th className="py-2 pr-2 font-medium">#</th>
                <th className="py-2 pr-3 font-medium">Designer</th>
                <th className="py-2 px-1.5 text-right font-medium">Layout</th>
                <th className="py-2 px-1.5 text-right font-medium">Palette</th>
                <th className="py-2 px-1.5 text-right font-medium">Light</th>
                <th className="py-2 px-1.5 text-right font-medium">Brief</th>
                <th className="py-2 pl-2 text-right font-semibold text-stone-800">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {(result.league?.rows || []).map((row) => {
                const subMap = Object.fromEntries((row.subScores || []).map((s) => [s.key, s.score]));
                return (
                  <tr
                    key={row.id}
                    className={
                      row.isCurrent
                        ? 'bg-amber-50/90 font-semibold text-stone-900'
                        : row.isPreviousBest
                        ? 'bg-stone-50/80 text-stone-700'
                        : 'text-stone-700'
                    }
                  >
                    <td className="py-2.5 pr-2 tabular-nums text-stone-500">{row.rank}</td>
                    <td className="py-2.5 pr-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span>{row.name}</span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                            row.isCurrent
                              ? 'bg-amber-200/80 text-amber-950'
                              : row.isPlayer
                              ? 'bg-stone-200 text-stone-700'
                              : 'bg-stone-100 text-stone-600'
                          }`}
                        >
                          {row.isPlayer ? row.tier : `AI · ${row.tier}`}
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-1.5 text-right tabular-nums">
                      {(subMap.layout ?? 0).toFixed(0)}
                    </td>
                    <td className="py-2.5 px-1.5 text-right tabular-nums">
                      {(subMap.palette ?? 0).toFixed(0)}
                    </td>
                    <td className="py-2.5 px-1.5 text-right tabular-nums">
                      {(subMap.lighting ?? 0).toFixed(0)}
                    </td>
                    <td className="py-2.5 px-1.5 text-right tabular-nums">
                      {(subMap.brief ?? 0).toFixed(0)}
                    </td>
                    <td className="py-2.5 pl-2 text-right text-sm font-bold tabular-nums text-stone-900">
                      {row.total.toFixed(1)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="mt-5 flex flex-wrap items-center justify-end gap-3">
        <button
          type="button"
          onClick={onTryAgain}
          className="inline-flex items-center gap-2 rounded-full border border-stone-300 bg-white px-5 py-2.5 text-sm font-semibold text-stone-800 shadow-sm transition-colors hover:bg-stone-50"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          <span>Keep Editing</span>
        </button>

        <button
          type="button"
          onClick={onNextChallenge}
          className="inline-flex items-center gap-2 rounded-full bg-stone-900 px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-stone-800"
        >
          <span>{hasNextChallenge ? 'Next Challenge' : 'Back to First Challenge'}</span>
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
