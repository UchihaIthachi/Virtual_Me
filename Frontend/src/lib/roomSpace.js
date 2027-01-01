// How the bedroom model sits in the world.
// The avatar never moves or changes size: it stands at the world's origin, as in
// the studio. The room is drawn LARGE around it, so the avatar looks like a small
// hologram on the desk projector. Flying the camera to the studio's own "full"
// view is then all it takes to step into the studio.

/** world units per model unit */
export const S = 1.3
/** the top of the projector, in the model's own coordinates: where the avatar's feet are */
export const FEET = [-2.72, 1.5, 0.42]
/** the room is turned so the avatar, who always faces +z, looks straight out from the desk
 *  toward the chair and the room, like a figure someone set down facing them */
export const TURN = -Math.PI / 2

const c = Math.cos(TURN)
const s = Math.sin(TURN)
/** model coordinates → world coordinates */
export function toWorld([x, y, z]) {
  const dx = (x - FEET[0]) * S
  const dy = (y - FEET[1]) * S
  const dz = (z - FEET[2]) * S
  return [dx * c + dz * s, dy, -dx * s + dz * c]
}

// the cut-away view of the whole room: camera and target, in model coordinates
const CAM = [15.5, 11.5, 16.5]
const AIM = [0, 1.3, 0]
const NEAR = 0.8 // the studio lens is wider than the one the room was framed with
export const ROOM_VIEW = (() => {
  const cam = toWorld(AIM.map((a, i) => a + (CAM[i] - a) * NEAR))
  return [...cam, ...toWorld(AIM)]
})()

/** the cut-away camera's angle around the room, for limiting how far the view can be nudged */
// (counted from 0 to 2π, the way the camera controls count it: as a negative angle the limits
//  lay a full turn away from the camera, and the first nudge threw the view to the nearest limit)
export const ROOM_AZIMUTH = (Math.atan2(ROOM_VIEW[0] - ROOM_VIEW[3], ROOM_VIEW[2] - ROOM_VIEW[5]) + Math.PI * 2) % (Math.PI * 2)

/** how far the world moves for one model unit toward the right of the picture: used to slide the
 *  room left on wide screens, clear of the control panel */
export const ROOM_RIGHT = (() => {
  const a = toWorld([0, 0, 0])
  const b = toWorld([Math.SQRT1_2, 0, -Math.SQRT1_2])
  return [b[0] - a[0], 0, b[2] - a[2]]
})()

/** the whiteboard on the window wall: centre and size in model units, and the close view for drawing on it */
export const BOARD = { at: [3.85, 4.05, -4.2], w: 2.1, h: 1.6 }
export const BOARD_VIEW = [...toWorld([BOARD.at[0], BOARD.at[1], BOARD.at[2] + 2.7]), ...toWorld(BOARD.at)]

/** the bookshelf on the window wall: the middle of the row of books, and the space to keep in view */
export const SHELF = { at: [-2.92, 4.62, -3.78], w: 2.7, h: 1.75 }
export const SHELF_VIEW = [...toWorld([SHELF.at[0], SHELF.at[1] + 0.1, SHELF.at[2] + 3]), ...toWorld(SHELF.at)]
/** the glass side of the PC */
export const PC = { at: [-3.195, 2.255, -2.86], w: 1.75, h: 1.75 }
export const PC_VIEW = [...toWorld([PC.at[0] + 0.25, PC.at[1] + 0.15, PC.at[2] + 3]), ...toWorld(PC.at)]

/** where the hologram stands, for the tour's last stop */
export const HOLO_AT = toWorld([FEET[0], 1.75, FEET[2]])

/** the three screens on the desk wall (they face +x in the model), and a close view of each */
export const SCREENS = { centre: [-3.775, 2.47, -1.13], portrait: [-4.05, 2.62, 0.62], wall: [-4.05, 3.95, -1.13] }
const facing = ([x, y, z], d) => [...toWorld([x + d, y, z]), ...toWorld([x, y, z])]
export const DESK_VIEWS = { centre: facing(SCREENS.centre, 2.5), portrait: facing(SCREENS.portrait, 2.6), wall: facing(SCREENS.wall, 2.3) }
