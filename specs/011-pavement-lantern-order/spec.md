# Pavement lantern draw order

Keep pavement lanterns and overlapping pavement tiles in the same depth-sorted map pass, whether nearby ground bitmaps are warming, evicted or ready. Use the same four-neighbor sprite resolution for both paths. Keep distant flat pavement eligible for caching. Verify asset classification and overlapping tile bounds, and verify both rendering paths use the shared policy. Frontend only; no assets, saves or game rules change.
