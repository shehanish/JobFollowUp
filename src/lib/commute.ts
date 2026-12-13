import { HOME_ADDRESS } from "./constants";

export type CommuteResult = {
  commuteText: string;
  commuteMinutes: number | null;
  resolvedAddress: string | null;
};

function shortHomeLabel(homeAddress: string) {
  const first = homeAddress.split(",")[0]?.trim();
  return first || "home";
}

type GeoPoint = { lat: number; lon: number; displayName: string };

async function geocode(query: string): Promise<GeoPoint | null> {
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("q", query);
  url.searchParams.set("format", "json");
  url.searchParams.set("limit", "1");

  const res = await fetch(url.toString(), {
    headers: {
      "User-Agent": process.env.NOMINATIM_USER_AGENT || "Followup/1.0 (+https://followup.app)",
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(8_000),
    next: { revalidate: 86400 },
  });

  if (!res.ok) return null;
  const data = (await res.json()) as Array<{
    lat: string;
    lon: string;
    display_name: string;
  }>;
  if (!data.length) return null;
  return {
    lat: Number(data[0].lat),
    lon: Number(data[0].lon),
    displayName: data[0].display_name,
  };
}

async function routeMinutes(from: GeoPoint, to: GeoPoint): Promise<number | null> {
  const url = `https://router.project-osrm.org/route/v1/driving/${from.lon},${from.lat};${to.lon},${to.lat}?overview=false`;
  const res = await fetch(url, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(8_000),
    next: { revalidate: 86400 },
  });
  if (!res.ok) return null;
  const data = (await res.json()) as {
    routes?: Array<{ duration: number; distance: number }>;
  };
  const route = data.routes?.[0];
  if (!route) return null;
  return Math.round(route.duration / 60);
}

function haversineKm(a: GeoPoint, b: GeoPoint): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
}

export async function calculateCommute(
  destination: string | null | undefined,
  homeAddress: string | null | undefined = HOME_ADDRESS
): Promise<CommuteResult> {
  if (!destination?.trim()) {
    return { commuteText: "No location set", commuteMinutes: null, resolvedAddress: null };
  }

  const origin = homeAddress?.trim() || HOME_ADDRESS;
  if (!origin) {
    return {
      commuteText: "Set home address in Settings",
      commuteMinutes: null,
      resolvedAddress: null,
    };
  }

  try {
    const home = await geocode(origin);
    const dest = await geocode(destination);

    if (!home || !dest) {
      return {
        commuteText: "Could not resolve address",
        commuteMinutes: null,
        resolvedAddress: dest?.displayName ?? null,
      };
    }

    const minutes = await routeMinutes(home, dest);
    const km = haversineKm(home, dest);
    const label = shortHomeLabel(origin);

    if (minutes == null) {
      return {
        commuteText: `~${km.toFixed(1)} km from ${label}`,
        commuteMinutes: Math.round(km * 3),
        resolvedAddress: dest.displayName,
      };
    }

    return {
      commuteText: `${minutes} min drive · ${km.toFixed(1)} km from ${label}`,
      commuteMinutes: minutes,
      resolvedAddress: dest.displayName,
    };
  } catch {
    return {
      commuteText: "Commute unavailable",
      commuteMinutes: null,
      resolvedAddress: null,
    };
  }
}
