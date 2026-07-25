import { achievementRouter } from "./achievement-router";
import { authRouter } from "./auth-router";
import { ballRouter } from "./ball-router";
import { battleRouter } from "./battle-router";
import { bingoRouter } from "./bingo-router";
import { eventRouter } from "./event-router";
import { communityRouter } from "./community-router";
import { diariesRouter } from "./diaries-router";
import { friendsRouter } from "./friends-router";
import { photosRouter } from "./photos-router";
import { prefsRouter } from "./prefs-router";
import { profileRouter } from "./profile-router";
import { trackRouter } from "./track-router";
import { createRouter, publicQuery } from "./middleware";

export const appRouter = createRouter({
  ping: publicQuery.query(() => ({ ok: true, ts: Date.now() })),
  auth: authRouter,
  photos: photosRouter,
  diaries: diariesRouter,
  track: trackRouter,
  community: communityRouter,
  bingo: bingoRouter,
  friends: friendsRouter,
  prefs: prefsRouter,
  profile: profileRouter,
  battle: battleRouter,
  ball: ballRouter,
  event: eventRouter,
  achievement: achievementRouter,
});

export type AppRouter = typeof appRouter;
