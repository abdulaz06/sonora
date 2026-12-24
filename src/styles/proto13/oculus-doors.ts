/**
 * When Oculus, on Auto, goes on to another room (D130). A room is left as a loud part ends and at no other time: never in a build,
 * never soon after a drop. The change has to be over before what comes next, which nobody can know, so it goes by how music is made:
 * breaks last two bars, four, eight, sixteen. The camera sets off as soon as the drums are gone and is through the door some eleven
 * seconds after the last of them: a break of four bars is over before that (and it turns round and stays), and eight bars are
 * enough to be in the next room when the drop comes. From too far away it doesn't set off at all.
 */
export interface DoorMusic {
  dt: number;
  /** No drums now (heard about HEARD seconds after the last of them). */
  quiet: boolean;
  build: boolean; drop: boolean;
  /** Another song has begun. */
  change: boolean;
  /** The way to the door from here (m), when asked. */
  reach(): number;
}
/** The least time in a room (s), after a drop, after another song has begun, and after it was called back. */
const STAY = 45, DROP = 20, NEW = 12, AGAIN = 30;
/** After the last drum (s): when it is known to be the last, and when the camera should be through the door. The fastest it may go there (m/s), and how fast when nothing presses. */
const HEARD = 1.9, DOOR = 11.2, FAST = 6.2, EASY = 4.5;
/** This much of loud music (s) makes a loud part; a song without any is left after this long in a room. */
const LOUD = 8, ALL_QUIET = 90;

export class Doors {
  private held = 0; private loud = 0; private quiet = 0; private back = 0; private drop = 99; private change = 99;
  /** How long the way to the door should take (s), when it says go. */
  secs = 8;
  /** In a new room. */
  entered(): void { this.held = 0; }
  /** A change of room is due (the camera does well to stay near the door). */
  get due(): boolean { return this.held > STAY - 8; }
  /** Time to go? (While it is going: may it go on?) */
  update(m: DoorMusic, going: boolean): boolean {
    this.held += m.dt; this.drop = m.drop ? 0 : this.drop + m.dt; this.change = m.change ? 0 : this.change + m.dt;
    if (m.quiet) { this.quiet += m.dt; this.back = 0; } else { this.back += m.dt; if (this.back > 0.7) { if (this.quiet > 2) this.loud = 0; this.quiet = 0; } this.loud += m.dt; }
    // (Called back, it doesn't try again at once.)
    if (m.build || m.drop || (going && this.back >= 0.7)) { if (going) this.held = Math.min(this.held, STAY - AGAIN); return false; }
    if (going) return true;
    const easy = (): boolean => { this.secs = Math.max(5, m.reach() / EASY); return true; };
    if (this.change < NEW && this.held > NEW && m.quiet) return easy();
    if (this.held < STAY || this.drop < DROP) return false;
    if (this.quiet > ALL_QUIET && this.held > ALL_QUIET) return easy();
    const left = DOOR - HEARD - this.quiet; if (!(this.loud > LOUD && this.quiet > 0.3 && left > 4 && m.reach() < left * FAST)) return false;
    this.secs = left; return true;
  }
}
