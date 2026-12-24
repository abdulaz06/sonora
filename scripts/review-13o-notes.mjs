// The words on the Oculus review page (scripts/review-13o.mjs): what was looked at in each room, what was wrong, what changed.
// "First version" is the style as first written, with a draft of the baked light.
// Round 2 (his notes on the first review): SUMMARY, SOUNDS and SIGNATURE. Round 1's critique stays below it.
export const SUMMARY = [
  'The rooms, cameras and light are the ones you approved. What is new is what the music does in them.',
  'Each sound has one job, so you can tell a kick from a snare from a melody by looking. The table below says which is which.',
  'The camera no longer moves on a kick. A drop still pushes forward, softer and without the tilt.',
  'The room no longer flashes as one: that swell is a third of what it was. A kick is now a wave on the water and a pulse of light that travels, so the picture still gets about as much brighter as before, but in one place after another.',
];
export const SOUNDS = [
  ['Kick', 'A wave spreads over the water, and a pulse of light sets off through the room.'],
  ['Snare', 'The slit in the wall is drawn in one stroke: up on one, down on the next.'],
  ['Hats', 'A patter of drops on the water.'],
  ['Bass', 'The water trembles in a standing pattern, and the slabs breathe.'],
  ['Melody, vocals', 'High notes turn the beam and send the ripple light up the walls; the stronger the tune, the wider the light.'],
  ['Soft notes, no drums', 'One drop falls through the beam and rings on the water, and a slow pulse of light answers.'],
  ['A big hit', 'The slabs jolt wider and settle back, heavily.'],
  ['Build', 'The openings close to a sliver, the slit fills from its foot, the water trembles harder. Then everything holds still for the last breath.'],
  ['Drop', 'The slabs open wide, a great wave crosses the pool, and rain falls inside the light, thinning over about eight seconds.'],
];
export const SIGNATURE = {
  oculus: 'Its own: a swell of light falls down the shaft on each kick, then the sixteen niches light one after another, both ways round.',
  cross: 'Its own: the four arms each follow a part of the music (bass, low mids, mids, highs), so the cross changes shape with the song.',
  baths: 'Its own: each blade of light follows a part of the music and has its own width.',
  atrium: 'Its own: the light runs along the roof cut, and the higher the melody goes, the higher the ripple light climbs the wall.',
  portals: 'Its own: the pulse runs from arch to arch into the distance, and a drop opens the arches one after another.',
  stair: 'Its own: the light climbs the steps on each kick, and after a drop water runs down them.',
};
const READ = 'Read in one second';
export const CRITIQUE = {
  oculus: [
    [READ, 'Yes, but the hero view cut off the top of the opening.', 'The opening, the beam and the pool are all in frame in every wide shot. "Under the light", the shot for drops, steps back and takes a wider lens so the whole circle shows.'],
    ['Contrast', 'Even grey in calm parts.', 'In calm and build most of the room is near black and the beam carries the picture; a drop triples the light in the frame.'],
    ['Haze', 'Only in the beam.', 'Unchanged: outside the beam nothing is added to the picture.'],
    ['Reflections', 'Exact, a little noisy at the lit patch.', 'The soft edge of the lit patch is drawn with four times the looks where it matters.'],
    ['Edges and materials', 'White specks in the concrete, from the draft light.', 'Full-quality light: no specks. Board marks and pores hold up at 1080p.'],
    ['Caustics', 'A bright scribble over the doorway.', 'Half as strong and softer the higher they land; reads as light off water.'],
    ['Drop', 'The opening never closed before it, so nothing was revealed.', 'It shuts to a sliver through the build and opens in half a second.'],
  ],
  cross: [
    [READ, 'Yes: the clearest of the six.', 'Unchanged.'],
    ['Contrast', 'Shadows dark grey, not black.', 'Better: about two thirds of the frame is near black in calm parts. The side walls stay a visible dark grey on a drop.'],
    ['Edges and materials', 'Blotches from the draft light on the piers.', 'Gone with the full-quality light.'],
    ['Camera', 'Moves between shots passed through the piers.', 'It walks where the way is clear and otherwise changes place in under a second of darkness. Never closer than 0.7 m to a wall.'],
    ['Kicks', '87% seen (the gate asks for 90%).', 'All of them. Bass between the kicks was holding the light up; a hit is now weighed against the strongest recent one.'],
  ],
  baths: [
    [READ, 'Yes, once the sparkle was gone.', 'Blocks, blades of light, black water.'],
    ['Contrast', 'The strongest of the six.', 'Unchanged; half the frame stays black even on a drop.'],
    ['Edges and materials', 'The stone sparkled all over: every pore on walls facing away from the light lit up.', 'A fault in how relief was lit by bounced light, fixed for every room. The stone is now still and readable close up.'],
    ['Caustics', 'Dotted patches on the ceiling.', 'Smoothed.'],
    ['Tall frame', '"Past the corner" was almost all black.', 'Its own tall framing, closer to a lit block.'],
  ],
  atrium: [
    [READ, 'A hall, yes; the light in it was weak.', 'The band of light the water throws on the sheer wall is the picture now.'],
    ['Contrast', 'The flattest room: everything mid grey.', 'Less haze and a harder dark end of the film curve. Calm parts are about three quarters near black. It is still the softest of the six: the sky comes in along the whole roof.'],
    ['Edges and materials', 'Thin bright lines where the roof beams and the terraces meet the ceiling.', 'Light was leaking in at the joints. Joints between blocks no longer count as worn corners, and light that only grazes a face is cut.'],
    ['Drop', 'The band on the wall appeared at once.', 'It climbs and widens as the roof opens.'],
  ],
  portals: [
    [READ, 'Yes: arches made into circles by the water.', 'Unchanged.'],
    ['Contrast', 'The last arch opened on a plain dark wall.', 'A second roof opening lights the end wall, so the eye has somewhere to go.'],
    ['Edges', 'Saw teeth along the edge of the light in calm parts.', 'The shadow map now lies along the opening\'s own edges, so a straight edge stays straight.'],
    ['Exposure', 'Close shots were too bright on a drop, above all in tall frames.', 'The sun is a quarter weaker here. Still the brightest room; nothing clips.'],
    ['Camera', '"Through the arches" was already the best move in the style.', 'Unchanged.'],
  ],
  stair: [
    [READ, 'Yes: steps, and a door of light.', 'Unchanged.'],
    ['Haze', 'On a drop "Climbing" went milky: the beam fills most of that view.', 'About a third less haze. The lit side is still soft, as you are standing in the beam.'],
    ['Edges and materials', 'Flicker where neighbouring steps overlapped.', 'The steps no longer overlap.'],
    ['Reflections', 'Little water in view.', 'By design: the strip at the foot is all there is, and it is the only room where water is not the floor.'],
  ],
};
export const OPEN = [
  'Rain, drips and the wave show best where light falls on water. Two Baths cameras ("Down the channel", "Past the corner") see little of either, so they stay the quietest views.',
  'Pace: a camera holds for 10 to 28 seconds, depending on the shot, before it walks on or changes place, and Auto stays in a room for 18 to 45 seconds, leaving at a drop or a breakdown when there is one. That suits the rooms, but it is slower than the other styles. Say if you want it quicker.',
  'Atrium is the softest of the six: light comes in along the whole roof, so its shadows stay dark grey on a drop.',
  'Stair has the least water: only the strip at its foot.',
  'Above 1080p, Medium draws a 1080p-sized picture and scales it up. High draws every pixel.',
  'Export has Oculus as one entry and lets it choose its rooms. Picking one room for a whole video needs a change to Export itself, and would help Cosmos too.',
  'Cosmos, Ferro and Meadow still have no pictures on their menu cards; that was not part of this job.',
];
