import type { Context, Config } from "@netlify/functions";

const ISS_API_BASE = "https://api.wheretheiss.at/v1";
const ISS_ID = "25544";

interface ISSPosition {
  name: string;
  id: number;
  latitude: number;
  longitude: number;
  altitude: number;
  velocity: number;
  visibility: string;
  footprint: number;
  timestamp: number;
  daynum: number;
  solar_lat: number;
  solar_lon: number;
  units: string;
}

interface TLEData {
  id: number;
  name: string;
  header: string;
  line1: string;
  line2: string;
  requested_timestamp: number;
  tle_timestamp: number;
}

interface Satellite {
  id: number;
  name: string;
}

interface CoordinateInfo {
  latitude: number;
  longitude: number;
  timezone_id: string;
  offset: number;
  country_code: string;
  map_url: string;
}

async function fetchFromISS<T>(endpoint: string): Promise<T> {
  const response = await fetch(`${ISS_API_BASE}${endpoint}`);
  if (!response.ok) {
    throw new Error(`ISS API error: ${response.status} ${response.statusText}`);
  }
  return response.json() as Promise<T>;
}

export default async (req: Request, context: Context) => {
  const url = new URL(req.url);
  const action = url.searchParams.get("action") || "position";
  const units = url.searchParams.get("units") || "kilometers";

  try {
    let data: unknown;

    switch (action) {
      case "satellites":
        // List all satellites tracked by the API
        data = await fetchFromISS<Satellite[]>("/satellites");
        break;

      case "position":
        // Get current ISS position
        const timestamp = url.searchParams.get("timestamp");
        let positionEndpoint = `/satellites/${ISS_ID}?units=${units}`;
        if (timestamp) {
          positionEndpoint += `&timestamp=${timestamp}`;
        }
        data = await fetchFromISS<ISSPosition>(positionEndpoint);
        break;

      case "positions":
        // Get multiple positions for specified timestamps
        const timestamps = url.searchParams.get("timestamps");
        if (!timestamps) {
          return new Response(
            JSON.stringify({
              error: "Missing required parameter: timestamps (comma-separated Unix timestamps, max 10)",
            }),
            {
              status: 400,
              headers: { "Content-Type": "application/json" },
            }
          );
        }
        data = await fetchFromISS<ISSPosition[]>(
          `/satellites/${ISS_ID}/positions?timestamps=${timestamps}&units=${units}`
        );
        break;

      case "tle":
        // Get TLE (Two-Line Element) data for ISS
        const format = url.searchParams.get("format") || "json";
        data = await fetchFromISS<TLEData>(`/satellites/${ISS_ID}/tles?format=${format}`);
        break;

      case "coordinates":
        // Get information about specific coordinates
        const lat = url.searchParams.get("lat");
        const lon = url.searchParams.get("lon");
        if (!lat || !lon) {
          return new Response(
            JSON.stringify({
              error: "Missing required parameters: lat and lon",
            }),
            {
              status: 400,
              headers: { "Content-Type": "application/json" },
            }
          );
        }
        data = await fetchFromISS<CoordinateInfo>(`/coordinates/${lat},${lon}`);
        break;

      default:
        return new Response(
          JSON.stringify({
            error: `Unknown action: ${action}`,
            available_actions: ["satellites", "position", "positions", "tle", "coordinates"],
          }),
          {
            status: 400,
            headers: { "Content-Type": "application/json" },
          }
        );
    }

    return new Response(JSON.stringify(data, null, 2), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error occurred";
    return new Response(
      JSON.stringify({ error: message }),
      {
        status: 500,
        headers: { "Content-Type": "application/json" },
      }
    );
  }
};

export const config: Config = {
  path: "/api/iss",
};
