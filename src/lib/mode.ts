/** Whether this build talks to the real server. A demo build pretends everything, and a live one nothing. */
export const isLive = import.meta.env.VITE_DATA_MODE === 'live'

/** Where the guided demo lives. A live build has real people in it, so it sends visitors there. */
export const demoSite = 'https://citypulse-ai.vercel.app/demo'
