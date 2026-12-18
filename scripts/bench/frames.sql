-- Timeline (Skia) frame pacing: intervals between swaps on the app's main thread during the drag.
WITH swaps AS (
  SELECT s.ts FROM slice s JOIN thread_track tt ON s.track_id = tt.id JOIN thread t USING(utid) JOIN process p USING(upid)
  WHERE p.name GLOB 'com.vornway.trimo*' AND p.name NOT LIKE '%.benchmark%' AND t.tid = p.pid AND s.name = 'eglSwapBuffers'
), gaps AS (
  SELECT ts, (LEAD(ts) OVER (ORDER BY ts) - ts) / 1e6 AS gap_ms FROM swaps
)
SELECT COUNT(*) AS frames,
  ROUND((MAX(ts) - MIN(ts)) / 1e9, 2) AS span_s,
  ROUND(COUNT(*) / ((MAX(ts) - MIN(ts)) / 1e9), 1) AS fps,
  SUM(gap_ms > 25) AS gaps_over_1_5_vsync,
  SUM(CASE WHEN gap_ms > 25 THEN CAST(gap_ms / 16.67 AS INT) - 1 ELSE 0 END) AS dropped_frames,
  ROUND(MAX(gap_ms), 1) AS worst_gap_ms
FROM gaps WHERE gap_ms IS NOT NULL AND gap_ms < 500;
