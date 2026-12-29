// The room's code and model, fetched when someone is about to go there (pointer over
// the Room button), so it is usually ready by the time they click.
export const loadRoom = () => import('../components/Bedroom')
export const preloadRoom = () => void loadRoom().catch(() => {})
