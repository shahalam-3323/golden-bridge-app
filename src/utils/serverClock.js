let serverClockOffsetMs = 0;

export function getServerNowMs(clientNowMs = Date.now()) {
  return clientNowMs + serverClockOffsetMs;
}

export function setServerClockOffset(offsetMs) {
  serverClockOffsetMs = offsetMs;
}

export function getServerClockOffset() {
  return serverClockOffsetMs;
}

export function resetServerClockOffset() {
  serverClockOffsetMs = 0;
}