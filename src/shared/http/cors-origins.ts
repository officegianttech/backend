function originFromUrl(value: string) {
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
}

function withLoopbackTwin(origin: string) {
  const origins = [origin];
  try {
    const url = new URL(origin);
    if (url.hostname === "localhost") {
      url.hostname = "127.0.0.1";
      origins.push(url.origin);
    } else if (url.hostname === "127.0.0.1") {
      url.hostname = "localhost";
      origins.push(url.origin);
    }
  } catch {
    return origins;
  }
  return origins;
}

function withWwwTwin(origin: string) {
  try {
    const url = new URL(origin);
    if (
      url.hostname === "localhost" ||
      url.hostname === "127.0.0.1" ||
      url.hostname === "[::1]" ||
      isPrivateLanHost(url.hostname)
    ) {
      return [origin];
    }
    if (url.hostname.startsWith("www.")) {
      url.hostname = url.hostname.slice(4);
    } else {
      url.hostname = `www.${url.hostname}`;
    }
    return url.origin === origin ? [origin] : [origin, url.origin];
  } catch {
    return [origin];
  }
}

function withOriginTwins(origin: string) {
  return withLoopbackTwin(origin).flatMap(withWwwTwin);
}

function isPrivateLanHost(hostname: string) {
  const parts = hostname.split(".");
  if (parts.length !== 4) return false;
  const octets = parts.map((part) => Number(part));
  if (octets.some((octet) => !Number.isInteger(octet) || octet < 0 || octet > 255)) {
    return false;
  }
  const [a, b] = octets;
  if (a === 10) return true;
  if (a === 192 && b === 168) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  return false;
}

export function isLocalDevOrigin(origin: string) {
  try {
    const url = new URL(origin);
    if (url.protocol !== "http:" && url.protocol !== "https:") return false;
    if (
      url.hostname === "localhost" ||
      url.hostname === "127.0.0.1" ||
      url.hostname === "[::1]"
    ) {
      return true;
    }
    return isPrivateLanHost(url.hostname);
  } catch {
    return false;
  }
}

export function buildCorsOrigins(input: {
  corsOrigins: string;
  appUrls: string[];
}) {
  const fromList = input.corsOrigins
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  const fromApps = input.appUrls
    .map(originFromUrl)
    .filter((value): value is string => Boolean(value));

  return [...new Set([...fromList, ...fromApps].flatMap(withOriginTwins))];
}

export function isAllowedCorsOrigin(
  requestOrigin: string | undefined,
  allowedOrigins: string[],
  options?: { allowLocalDev?: boolean },
) {
  if (!requestOrigin) return true;
  if (allowedOrigins.includes(requestOrigin)) return true;
  if (options?.allowLocalDev && isLocalDevOrigin(requestOrigin)) return true;
  return false;
}
