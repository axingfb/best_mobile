// Names use the local game catalogue; slugs follow Duel's public provider routes.
export const duelProviders = [
  ["Nolimit City", "nolimit-city"],
  ["Pragmatic Play", "pragmatic-play"],
  ["Hacksaw Gaming", "hacksaw-gaming"],
  ["Evolution", "evolution-gaming"],
  ["Backseat Gaming", "backseat-gaming"],
  ["Big Time Gaming", "big-time-gaming"],
  ["NetEnt", "netent"],
  ["Bullshark Games", "bullshark-games"],
  ["Red Tiger", "red-tiger"],
  ["PGSoft", "pgsoft"],
  ["Pragmatic Play Live", "pragmatic-play-live"],
  ["Relax Gaming", "relax-gaming"],
  ["Thunderkick", "thunderkick"],
  ["Print Studios", "print-studios"],
  ["NowNow Gaming", "nownow-gaming"],
  ["Peter & Sons", "peter-sons"],
  ["AvatarUX", "avatarux"],
  ["Penguin King", "penguin-king"],
  ["EXCO Game Studio", "exco-game-studio"],
  ["Evolution First Person", "evolution-first-person"],
  ["Jinx Gaming", "jinx-gaming"]
].map(([name, slug]) => Object.freeze({
  name, slug, label:name === 'Evolution' ? 'Evolution Gaming' : name,
  logo:`assets/providers/${slug}.svg`
}));
