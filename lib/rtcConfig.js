const BASE_STUN_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.relay.metered.ca:80' },
];

export function getStaticRtcConfig() {
  const iceServers = [...BASE_STUN_SERVERS];

  const username = process.env.NEXT_PUBLIC_TURN_USERNAME || '';
  const credential = process.env.NEXT_PUBLIC_TURN_CREDENTIAL || '';

  if (username && credential) {
    const turnUdp = process.env.NEXT_PUBLIC_TURN_URL || 'turn:global.relay.metered.ca:80';
    const turnTcp =
      process.env.NEXT_PUBLIC_TURN_TCP_URL || 'turn:global.relay.metered.ca:80?transport=tcp';
    const turnTls =
      process.env.NEXT_PUBLIC_TURNS_URL || 'turns:global.relay.metered.ca:443?transport=tcp';

    iceServers.push(
      { urls: turnUdp, username, credential },
      { urls: turnTcp, username, credential },
      { urls: 'turn:global.relay.metered.ca:443', username, credential },
      { urls: turnTls, username, credential }
    );
  }

  return {
    iceServers,
    iceCandidatePoolSize: 10,
  };
}

export async function getRtcConfig() {
  const fallback = getStaticRtcConfig();
  const apiUrl = process.env.NEXT_PUBLIC_METERED_TURN_API_URL || '';
  if (!apiUrl) return fallback;

  try {
    const res = await fetch(apiUrl, { cache: 'no-store' });
    if (!res.ok) return fallback;
    const fetchedServers = await res.json();
    if (Array.isArray(fetchedServers) && fetchedServers.length > 0) {
      return {
        iceServers: [...BASE_STUN_SERVERS, ...fetchedServers],
        iceCandidatePoolSize: 10,
      };
    }
  } catch {
    // Fall back to static STUN/TURN config
  }

  return fallback;
}
