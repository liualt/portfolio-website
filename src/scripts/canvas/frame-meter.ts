// A readout for /test?frames that says whether panning stutters because of the page or the device.
//
// While the sheet moves, it times the gap between frames. The screen's refresh is taken from the
// shortest gaps (6.9 ms on a 144 Hz screen, 16.7 ms on a 60 Hz one, never longer), and a frame that takes more
// than one and a half refreshes counts as late: the eye sees that as a stutter. Chromium also
// reports main-thread tasks over 50 ms, which point at script or layout rather than drawing.
// Compare a pan with and without ?off= switches, and against chrome://gpu or about:support.

import { FRAME_METER } from '../../config/canvas';

export function createFrameMeter() {
  const out = document.createElement('output');
  out.className = 'frame-meter';
  out.textContent = 'Pan to measure';
  document.body.append(out);

  let moving = 0;
  let gaps: number[] = [];
  let long = 0;
  let last = 0;
  let raf = 0;
  let idle = 0;

  try {
    new PerformanceObserver((list) => {
      if (raf) long += list.getEntries().length;
    }).observe({ type: 'longtask', buffered: false });
  } catch {
    // Firefox has no long-task timing. The frame gaps still tell the story.
  }

  const report = () => {
    raf = 0;
    // Too short a nudge to judge. Its frames are dropped, not added to the next pan's.
    if (gaps.length < FRAME_METER.minFrames) {
      gaps = [];
      long = 0;
      return;
    }
    const sorted = [...gaps].sort((a, b) => a - b);
    // No screen refreshes slower than 60 times a second while something moves, so a pan where
    // every frame was slow still counts its frames as late.
    const refresh = Math.min(sorted[Math.floor(sorted.length * 0.1)], 1000 / 60);
    const late = gaps.filter((g) => g > refresh * 1.5).length;
    const median = sorted[Math.floor(sorted.length / 2)];
    const worst = sorted[sorted.length - 1];
    const tasks = 'PerformanceObserver' in window && PerformanceObserver.supportedEntryTypes?.includes('longtask') ? `, ${long} long tasks` : '';
    out.textContent = `Last pan: ${gaps.length} frames, refresh ${refresh.toFixed(1)} ms, median ${median.toFixed(1)} ms, ${late} late (${Math.round((late / gaps.length) * 100)}%), worst ${worst.toFixed(0)} ms${tasks}`;
    gaps = [];
    long = 0;
  };

  const frame = (now: number) => {
    if (last) gaps.push(now - last);
    last = now;
    // Keep timing for a moment after the last move, so a glide's frames count too.
    if (now - moving > FRAME_METER.trail) {
      last = 0;
      clearTimeout(idle);
      idle = window.setTimeout(report, FRAME_METER.reportAfter);
      raf = 0;
      return;
    }
    raf = requestAnimationFrame(frame);
  };

  return {
    /** Call on every change of the sheet's position. */
    moved() {
      moving = performance.now();
      clearTimeout(idle);
      if (!raf) raf = requestAnimationFrame(frame);
    },
  };
}
