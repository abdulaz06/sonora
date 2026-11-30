/** Echo's moves (scripts/echo/segment-moves.mjs, D108): vibe, energy (mean joint speed, m/s) and its 0..1 rank, source. */
export type Vibe = 'contemporary' | 'ballet' | 'grooves' | 'latin';
export interface MoveMeta { name: string; vibe: Vibe; trial: string; t0: number; t1: number; beats: number; energy: number; range: number; level: number }
export const MOVE_META: MoveMeta[] = [
 {
  "name": "contemporary-05_02-a",
  "vibe": "contemporary",
  "trial": "05_02",
  "t0": 0.38,
  "t1": 8.88,
  "beats": 16,
  "energy": 0.522,
  "range": 0.237,
  "level": 0.688
 },
 {
  "name": "contemporary-05_04-a",
  "vibe": "contemporary",
  "trial": "05_04",
  "t0": 0.25,
  "t1": 9.88,
  "beats": 16,
  "energy": 0.573,
  "range": 0.343,
  "level": 0.75
 },
 {
  "name": "ballet-05_09-a",
  "vibe": "ballet",
  "trial": "05_09",
  "t0": 0.02,
  "t1": 5.72,
  "beats": 8,
  "energy": 0.275,
  "range": 0.211,
  "level": 0.5
 },
 {
  "name": "contemporary-05_11-a",
  "vibe": "contemporary",
  "trial": "05_11",
  "t0": 0.35,
  "t1": 4.85,
  "beats": 8,
  "energy": 1.191,
  "range": 0.321,
  "level": 0.938
 },
 {
  "name": "ballet-05_12-a",
  "vibe": "ballet",
  "trial": "05_12",
  "t0": 0.12,
  "t1": 10.62,
  "beats": 20,
  "energy": 0.196,
  "range": 0.16,
  "level": 0.438
 },
 {
  "name": "ballet-05_13-a",
  "vibe": "ballet",
  "trial": "05_13",
  "t0": 4.45,
  "t1": 8.95,
  "beats": 8,
  "energy": 1.101,
  "range": 0.327,
  "level": 0.875
 },
 {
  "name": "grooves-141_12-a",
  "vibe": "grooves",
  "trial": "141_12",
  "t0": 0.23,
  "t1": 4.57,
  "beats": 12,
  "energy": 1.206,
  "range": 0.157,
  "level": 1
 },
 {
  "name": "contemporary-49_10-a",
  "vibe": "contemporary",
  "trial": "49_10",
  "t0": 0.23,
  "t1": 10.43,
  "beats": 8,
  "energy": 0.088,
  "range": 0.181,
  "level": 0.063
 },
 {
  "name": "contemporary-49_11-a",
  "vibe": "contemporary",
  "trial": "49_11",
  "t0": 0.2,
  "t1": 9.87,
  "beats": 28,
  "energy": 0.114,
  "range": 0.22,
  "level": 0.25
 },
 {
  "name": "contemporary-49_12-a",
  "vibe": "contemporary",
  "trial": "49_12",
  "t0": 0.18,
  "t1": 8.68,
  "beats": 16,
  "energy": 0.113,
  "range": 0.23,
  "level": 0.188
 },
 {
  "name": "contemporary-49_14-a",
  "vibe": "contemporary",
  "trial": "49_14",
  "t0": 0.15,
  "t1": 4.65,
  "beats": 8,
  "energy": 0.156,
  "range": 0.216,
  "level": 0.313
 },
 {
  "name": "contemporary-49_16-a",
  "vibe": "contemporary",
  "trial": "49_16",
  "t0": 0.15,
  "t1": 9.32,
  "beats": 24,
  "energy": 0.108,
  "range": 0.192,
  "level": 0.125
 },
 {
  "name": "contemporary-49_17-a",
  "vibe": "contemporary",
  "trial": "49_17",
  "t0": 0.15,
  "t1": 4.65,
  "beats": 8,
  "energy": 0.172,
  "range": 0.238,
  "level": 0.375
 },
 {
  "name": "contemporary-49_22-a",
  "vibe": "contemporary",
  "trial": "49_22",
  "t0": 0.2,
  "t1": 10,
  "beats": 20,
  "energy": 0.087,
  "range": 0.211,
  "level": 0
 },
 {
  "name": "contemporary-55_01-a",
  "vibe": "contemporary",
  "trial": "55_01",
  "t0": 0.22,
  "t1": 14.72,
  "beats": 28,
  "energy": 0.794,
  "range": 0.361,
  "level": 0.813
 },
 {
  "name": "latin-55_02-a",
  "vibe": "latin",
  "trial": "55_02",
  "t0": 0.6,
  "t1": 17.4,
  "beats": 20,
  "energy": 0.298,
  "range": 0.08,
  "level": 0.563
 },
 {
  "name": "latin-61_10-a",
  "vibe": "latin",
  "trial": "61_10",
  "t0": 0.22,
  "t1": 6.72,
  "beats": 12,
  "energy": 0.376,
  "range": 0.106,
  "level": 0.625
 }
];
