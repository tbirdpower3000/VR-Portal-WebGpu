# VR Portal and its WebGPU rebuild, side by side

Each row is one phone report from the owner, copied from the page's own report (Stop, then Copy report). All are
from the same phone, in Safari. A picture counts as late when it comes more than 25 ms after the one before.

The two do not yet do the same work: VR Portal's home also runs its windows, styles, scenes, tools and games, while
the rebuild has only what its steps so far have added. The comparison is fair only as far as the "Doing" column says.

| Date | Software | Version | Doing | Pictures a second | Late | Worst gap | Hand found | A hand look |
|---|---|---|---|---|---|---|---|---|
| 1 Dec 2026 | VR Portal home | engine 2.78.0 | the full home, games, two hands, 528 s | 50 | 29% | 311 ms | in 22% of looks | - |
| 5 Dec 2026 | VR Portal home | engine 2.99.4 | the full home and the Bird tracker, 720p, 392 s | 53 | 27% | 276 ms | - | 25 ms |
| 5 Dec 2026 | VR Portal home | engine 2.99.9 | the full home and the Bird tracker, 1080p | 49 | 27% | 272 ms | in 5% of looks (a hand in sight 6% of the time) | 33 ms |
| 5 Dec 2026 | VR Portal home | engine 2.99.9 | the full home, 720p, four games played | 47 | 30% | - | - | - |
| 5 Dec 2026 | Rebuild | 0.1.0 (step 1) | room, tiles and pointer; no hand finding | 54.2 | 0% | 27 ms | - | - |
| 5 Dec 2026 | Rebuild | 0.3.0 (step 2) | room, tiles, pointer, hand finding and pinch, 720p, 48 s, lens fitting off | 63.6 | 0% | 18 ms | in 82% of looks | 19.4 ms |
| 5 Dec 2026 | Rebuild | 0.4.0 (step 3) | as 0.3.0, with lens fitting on and 5 windows opened and closed, 52 s | 62.5 | 0% | 42 ms (1211 ms in the first two seconds) | in 28% of looks | 17.6 ms |
| 5 Dec 2026 | Rebuild | 0.4.2 | as 0.4.0, everything made before Start; 4 windows opened and closed, 61 s | 63.0 | 0% | 26 ms (19 ms in the first two seconds) | in 26% of looks | 16.9 ms |
| 5 Dec 2026 | Rebuild | 0.9.0 | tiles in the Paper style, Waves (Ember) round you, lens fitting on, the Webcam sending to a PC (allowed 3 times), 261 s | 63.3 | 0% | 29 ms (20 ms in the first two seconds) | in 16% of looks | 24.9 ms |

How to add a row: when a report comes back from either, add its date, version, what was in use, and the figures from
its Pictures and Hand lines. The worst gap is the one after the first two seconds where the report gives both.
