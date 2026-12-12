import { locationPCM, reportPCM } from "./sound-design.js";

// Build the sound bank while the scene is loading. Transfer ownership of
// the samples so there is no second bank retained on the worker thread.
self.onmessage = ({ data: { key, site, kind, space, take } }) => {
  const channels = site
    ? [locationPCM(site, 1000 + Math.floor(Math.random() * 65535))]
    : [0, 1].map((side) => reportPCM(kind, 22050, take, side, space));
  self.postMessage(
    { key, channels },
    channels.map((c) => c.buffer),
  );
};
