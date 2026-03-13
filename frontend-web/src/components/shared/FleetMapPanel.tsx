import * as React from 'react';
import { Box, Chip, Paper, Stack, Typography } from '@mui/material';
import { FacilityConfig, TripLocationPoint } from '../../services/logistics';

type FleetMapPanelProps = {
  title: string;
  subtitle: string;
  facility: FacilityConfig | null;
  destination: { label: string; lat: number | null; lng: number | null } | null;
  vehicle: { label: string; lat: number | null; lng: number | null; status?: string | null } | null;
  path?: TripLocationPoint[];
  hint?: string;
  height?: number;
};

type LatLng = {
  lat: number;
  lng: number;
};

type Marker = {
  key: string;
  label: string;
  lat: number | null;
  lng: number | null;
  color: string;
};

const TILE_SIZE = 256;
const MIN_ZOOM = 1;
const MAX_ZOOM = 18;
const DEFAULT_LOCAL_ZOOM = 13;
const FIT_PADDING = 64;
const MAX_LAT = 85.05112878;
const worldMapWidth = 1000;
const worldMapHeight = 520;
const continentShapes = [
  '70,130 110,95 180,82 238,108 260,145 250,182 220,215 192,228 160,220 134,194 104,176 82,154',
  '258,58 292,42 336,56 324,92 286,104 252,86',
  '226,244 250,274 262,324 252,374 232,432 202,456 190,420 200,372 210,324 214,278',
  '418,118 458,96 512,114 536,150 526,194 506,228 514,274 500,336 476,394 444,416 424,386 432,338 418,276 406,214 400,156',
  '506,112 566,92 648,92 734,116 808,146 854,188 864,230 834,256 790,262 744,240 710,214 680,232 642,252 616,232 594,204 564,178 530,156',
  '760,334 806,320 844,340 862,382 832,412 784,412 746,382',
  '522,354 536,372 530,402 514,418 504,394 510,368',
];
const regionLabels = [
  { label: 'North America', lat: 45, lng: -112 },
  { label: 'South America', lat: -18, lng: -60 },
  { label: 'Europe', lat: 52, lng: 18 },
  { label: 'Africa', lat: 7, lng: 22 },
  { label: 'Asia', lat: 36, lng: 86 },
  { label: 'Australia', lat: -28, lng: 135 },
];

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const clampLat = (lat: number) => clamp(lat, -MAX_LAT, MAX_LAT);

const parsePoint = (lat: number | null, lng: number | null) =>
  lat !== null && lng !== null ? { lat, lng } : null;

const selectorPointToLatLng = (point: string) => {
  const [xValue, yValue] = point.split(',').map(Number);
  return {
    lng: (xValue / worldMapWidth) * 360 - 180,
    lat: 90 - (yValue / worldMapHeight) * 180,
  };
};

const continentLatLngShapes = continentShapes.map((shape) =>
  shape.split(' ').map(selectorPointToLatLng)
);

const latLngToWorld = (point: LatLng, zoom: number) => {
  const scale = TILE_SIZE * 2 ** zoom;
  const safeLat = clampLat(point.lat);
  const sin = Math.sin((safeLat * Math.PI) / 180);

  return {
    x: ((point.lng + 180) / 360) * scale,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale,
  };
};

const normalizeWorldPoint = (point: { x: number; y: number }, zoom: number) => {
  const worldSize = TILE_SIZE * 2 ** zoom;
  const wrappedX = ((point.x % worldSize) + worldSize) % worldSize;

  return {
    x: wrappedX,
    y: clamp(point.y, 0, worldSize),
  };
};

const fitZoom = (points: LatLng[], width: number, height: number) => {
  if (points.length === 0) {
    return 2;
  }

  if (points.length === 1) {
    return DEFAULT_LOCAL_ZOOM;
  }

  const longitudes = points.map((point) => point.lng);
  const latitudes = points.map((point) => clampLat(point.lat));
  const minLng = Math.min(...longitudes);
  const maxLng = Math.max(...longitudes);
  const minLat = Math.min(...latitudes);
  const maxLat = Math.max(...latitudes);
  const lngSpan = Math.max(maxLng - minLng, 0.0005);
  const topLeft = latLngToWorld({ lat: maxLat, lng: minLng }, 0);
  const bottomRight = latLngToWorld({ lat: minLat, lng: maxLng }, 0);
  const heightSpan = Math.max(Math.abs(bottomRight.y - topLeft.y), 0.000001);
  const usableWidth = Math.max(width - FIT_PADDING * 2, 120);
  const usableHeight = Math.max(height - FIT_PADDING * 2, 120);
  const zoomX = Math.log2(usableWidth / (TILE_SIZE * (lngSpan / 360)));
  const zoomY = Math.log2(usableHeight / heightSpan);

  return clamp(Math.floor(Math.min(zoomX, zoomY)), MIN_ZOOM, MAX_ZOOM);
};

const buildTileUrl = (zoom: number, x: number, y: number) =>
  `https://tile.openstreetmap.org/${zoom}/${x}/${y}.png`;

const FleetMapPanel: React.FC<FleetMapPanelProps> = ({
  title,
  subtitle,
  facility,
  destination,
  vehicle,
  path = [],
  hint,
  height = 360,
}) => {
  const containerRef = React.useRef<HTMLDivElement | null>(null);
  const [containerSize, setContainerSize] = React.useState({ width: 960, height });
  const [tileError, setTileError] = React.useState(false);

  React.useEffect(() => {
    if (!containerRef.current || typeof ResizeObserver === 'undefined') {
      return;
    }

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) {
        return;
      }

      const nextWidth = Math.max(Math.round(entry.contentRect.width), 320);
      const nextHeight = Math.max(Math.round(entry.contentRect.height), height);
      setContainerSize((current) =>
        current.width === nextWidth && current.height === nextHeight
          ? current
          : { width: nextWidth, height: nextHeight }
      );
    });

    observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, [height]);

  React.useEffect(() => {
    setTileError(false);
  }, [containerSize.height, containerSize.width, destination?.lat, destination?.lng, facility?.lat, facility?.lng, vehicle?.lat, vehicle?.lng]);

  const markers = React.useMemo<Marker[]>(
    () => [
      {
        key: 'facility',
        label: facility?.name || 'Facility',
        lat: facility?.lat ?? null,
        lng: facility?.lng ?? null,
        color: '#5eead4',
      },
      {
        key: 'destination',
        label: destination?.label || 'Destination',
        lat: destination?.lat ?? null,
        lng: destination?.lng ?? null,
        color: '#fb923c',
      },
      {
        key: 'vehicle',
        label: vehicle?.label || 'Truck',
        lat: vehicle?.lat ?? null,
        lng: vehicle?.lng ?? null,
        color: '#60a5fa',
      },
    ],
    [
      destination?.label,
      destination?.lat,
      destination?.lng,
      facility?.lat,
      facility?.lng,
      facility?.name,
      vehicle?.label,
      vehicle?.lat,
      vehicle?.lng,
    ]
  );

  const pathPoints = React.useMemo(
    () =>
      path
        .map((entry) => parsePoint(entry.latitude, entry.longitude))
        .filter((entry): entry is LatLng => Boolean(entry)),
    [path]
  );

  const geographicPoints = React.useMemo(
    () =>
      [
        parsePoint(facility?.lat ?? null, facility?.lng ?? null),
        parsePoint(destination?.lat ?? null, destination?.lng ?? null),
        parsePoint(vehicle?.lat ?? null, vehicle?.lng ?? null),
        ...pathPoints,
      ].filter((entry): entry is LatLng => Boolean(entry)),
    [destination?.lat, destination?.lng, facility?.lat, facility?.lng, pathPoints, vehicle?.lat, vehicle?.lng]
  );

  const zoom = React.useMemo(
    () => fitZoom(geographicPoints, containerSize.width, containerSize.height),
    [containerSize.height, containerSize.width, geographicPoints]
  );

  const center = React.useMemo<LatLng>(() => {
    if (geographicPoints.length === 0) {
      return { lat: 0, lng: 0 };
    }

    if (geographicPoints.length === 1) {
      return geographicPoints[0];
    }

    const latitudes = geographicPoints.map((point) => point.lat);
    const longitudes = geographicPoints.map((point) => point.lng);

    return {
      lat: (Math.min(...latitudes) + Math.max(...latitudes)) / 2,
      lng: (Math.min(...longitudes) + Math.max(...longitudes)) / 2,
    };
  }, [geographicPoints]);

  const worldCenter = React.useMemo(() => normalizeWorldPoint(latLngToWorld(center, zoom), zoom), [center, zoom]);

  const topLeftWorld = React.useMemo(
    () => ({
      x: worldCenter.x - containerSize.width / 2,
      y: worldCenter.y - containerSize.height / 2,
    }),
    [containerSize.height, containerSize.width, worldCenter.x, worldCenter.y]
  );

  const tileDescriptors = React.useMemo(() => {
    const tileCount = 2 ** zoom;
    const startTileX = Math.floor(topLeftWorld.x / TILE_SIZE);
    const endTileX = Math.floor((topLeftWorld.x + containerSize.width) / TILE_SIZE);
    const startTileY = Math.floor(topLeftWorld.y / TILE_SIZE);
    const endTileY = Math.floor((topLeftWorld.y + containerSize.height) / TILE_SIZE);
    const tiles: Array<{ key: string; src: string; left: number; top: number }> = [];

    for (let tileX = startTileX; tileX <= endTileX; tileX += 1) {
      for (let tileY = startTileY; tileY <= endTileY; tileY += 1) {
        if (tileY < 0 || tileY >= tileCount) {
          continue;
        }

        const wrappedTileX = ((tileX % tileCount) + tileCount) % tileCount;
        tiles.push({
          key: `${zoom}-${wrappedTileX}-${tileY}-${tileX}`,
          src: buildTileUrl(zoom, wrappedTileX, tileY),
          left: tileX * TILE_SIZE - topLeftWorld.x,
          top: tileY * TILE_SIZE - topLeftWorld.y,
        });
      }
    }

    return tiles;
  }, [containerSize.height, containerSize.width, topLeftWorld.x, topLeftWorld.y, zoom]);

  const fallbackTerrain = React.useMemo(
    () =>
      continentLatLngShapes
        .map((shape, index) => {
          const projected = shape
            .map((point) => normalizeWorldPoint(latLngToWorld(point, zoom), zoom))
            .map((worldPoint) => ({
              x: worldPoint.x - topLeftWorld.x,
              y: worldPoint.y - topLeftWorld.y,
            }))
            .filter(
              (point) =>
                Number.isFinite(point.x) &&
                Number.isFinite(point.y) &&
                point.x >= -256 &&
                point.x <= containerSize.width + 256 &&
                point.y >= -256 &&
                point.y <= containerSize.height + 256
            );

          if (projected.length < 3) {
            return null;
          }

          return {
            key: `terrain-${index}`,
            points: projected.map((point) => `${point.x},${point.y}`).join(' '),
          };
        })
        .filter((entry): entry is { key: string; points: string } => Boolean(entry)),
    [containerSize.height, containerSize.width, topLeftWorld.x, topLeftWorld.y, zoom]
  );

  const fallbackLabels = React.useMemo(
    () =>
      regionLabels
        .map((label) => {
          const worldPoint = normalizeWorldPoint(latLngToWorld({ lat: label.lat, lng: label.lng }, zoom), zoom);
          return {
            ...label,
            x: worldPoint.x - topLeftWorld.x,
            y: worldPoint.y - topLeftWorld.y,
          };
        })
        .filter(
          (label) =>
            label.x >= -80 &&
            label.x <= containerSize.width + 80 &&
            label.y >= -40 &&
            label.y <= containerSize.height + 40
        ),
    [containerSize.height, containerSize.width, topLeftWorld.x, topLeftWorld.y, zoom]
  );

  const markerPositions = React.useMemo(
    () =>
      Object.fromEntries(
        markers.map((marker) => {
          const point = parsePoint(marker.lat, marker.lng);
          if (!point) {
            return [marker.key, null];
          }

          const worldPoint = normalizeWorldPoint(latLngToWorld(point, zoom), zoom);
          return [
            marker.key,
            {
              left: worldPoint.x - topLeftWorld.x,
              top: worldPoint.y - topLeftWorld.y,
            },
          ];
        })
      ) as Record<string, { left: number; top: number } | null>,
    [markers, topLeftWorld.x, topLeftWorld.y, zoom]
  );

  const routePixels = React.useMemo(
    () =>
      pathPoints
        .map((point) => normalizeWorldPoint(latLngToWorld(point, zoom), zoom))
        .map((worldPoint) => ({
          x: worldPoint.x - topLeftWorld.x,
          y: worldPoint.y - topLeftWorld.y,
        }))
        .filter(
          (point) =>
            Number.isFinite(point.x) &&
            Number.isFinite(point.y) &&
            point.x >= -128 &&
            point.x <= containerSize.width + 128 &&
            point.y >= -128 &&
            point.y <= containerSize.height + 128
        ),
    [containerSize.height, containerSize.width, pathPoints, topLeftWorld.x, topLeftWorld.y, zoom]
  );

  const vehicleLat = vehicle?.lat ?? null;
  const vehicleLng = vehicle?.lng ?? null;
  const facilityLat = facility?.lat ?? null;
  const facilityLng = facility?.lng ?? null;
  const destinationLat = destination?.lat ?? null;
  const destinationLng = destination?.lng ?? null;
  const totalPoints = Math.max(path.length, vehicleLat !== null && vehicleLng !== null ? 1 : 0);

  return (
    <Paper sx={{ p: 2.5, height: '100%' }}>
      <Stack spacing={2} sx={{ height: '100%' }}>
        <Box>
          <Typography variant="h6">{title}</Typography>
          <Typography variant="body2" color="text.secondary">
            {subtitle}
          </Typography>
        </Box>

        <Box
          ref={containerRef}
          sx={{
            position: 'relative',
            minHeight: height,
            borderRadius: 4,
            overflow: 'hidden',
            border: '1px solid',
            borderColor: 'divider',
            bgcolor: 'rgba(7,15,26,0.98)',
          }}
        >
          <Box sx={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
            <Box
              component="svg"
              viewBox={`0 0 ${containerSize.width} ${containerSize.height}`}
              preserveAspectRatio="none"
              sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
            >
              <rect x="0" y="0" width={containerSize.width} height={containerSize.height} fill="rgba(6,17,28,0.98)" />

              {fallbackTerrain.map((shape) => (
                <polygon
                  key={shape.key}
                  points={shape.points}
                  fill="rgba(45,97,110,0.78)"
                  stroke="rgba(110,231,255,0.24)"
                  strokeWidth="2"
                />
              ))}

              {fallbackLabels.map((label) => (
                <text
                  key={label.label}
                  x={label.x}
                  y={label.y}
                  fill="rgba(226,232,240,0.72)"
                  fontSize="14"
                  fontFamily="Segoe UI, sans-serif"
                  textAnchor="middle"
                >
                  {label.label}
                </text>
              ))}
            </Box>

            {tileDescriptors.map((tile) => (
              <Box
                key={tile.key}
                component="img"
                src={tile.src}
                alt=""
                loading="lazy"
                draggable={false}
                onError={() => setTileError(true)}
                sx={{
                  position: 'absolute',
                  left: tile.left,
                  top: tile.top,
                  width: TILE_SIZE,
                  height: TILE_SIZE,
                  userSelect: 'none',
                }}
              />
            ))}

            <Box
              component="svg"
              viewBox={`0 0 ${containerSize.width} ${containerSize.height}`}
              preserveAspectRatio="none"
              sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
            >
              {routePixels.length > 1 && (
                <polyline
                  points={routePixels.map((point) => `${point.x},${point.y}`).join(' ')}
                  fill="none"
                  stroke="rgba(15,23,42,0.9)"
                  strokeWidth="8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
              {routePixels.length > 1 && (
                <polyline
                  points={routePixels.map((point) => `${point.x},${point.y}`).join(' ')}
                  fill="none"
                  stroke="rgba(94,234,212,0.95)"
                  strokeWidth="5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}
            </Box>

            <Box
              sx={{
                position: 'absolute',
                inset: 0,
                background:
                  'linear-gradient(180deg, rgba(2,6,23,0.08), rgba(2,6,23,0.12))',
                pointerEvents: 'none',
              }}
            />
          </Box>

          {markers.map((marker) => {
            const position = markerPositions[marker.key];
            if (!position) {
              return null;
            }

            const isVehicle = marker.key === 'vehicle';
            return (
              <Box
                key={marker.key}
                sx={{
                  position: 'absolute',
                  left: position.left,
                  top: position.top,
                  transform: 'translate(-50%, -50%)',
                  pointerEvents: 'none',
                }}
              >
                <Box
                  sx={{
                    width: isVehicle ? 34 : 28,
                    height: isVehicle ? 34 : 28,
                    borderRadius: '50%',
                    border: `4px solid ${marker.color}`,
                    bgcolor: 'rgba(15,23,42,0.72)',
                    boxShadow: `0 0 0 8px ${marker.color}33`,
                  }}
                />
              </Box>
            );
          })}

          <Stack spacing={1.25} sx={{ position: 'absolute', top: 16, left: 16, right: 16 }}>
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
              <Chip
                size="small"
                label={facility?.isConfigured ? facility.name : 'Facility coordinates pending'}
                sx={{ bgcolor: 'rgba(94,234,212,0.18)', color: '#d1fae5' }}
              />
              <Chip
                size="small"
                label={destination?.label || 'Destination'}
                sx={{ bgcolor: 'rgba(251,146,60,0.18)', color: '#ffedd5' }}
              />
              <Chip
                size="small"
                label={vehicle?.status ? `${vehicle.label} - ${vehicle.status}` : vehicle?.label || 'Truck'}
                sx={{ bgcolor: 'rgba(96,165,250,0.18)', color: '#dbeafe' }}
              />
              <Chip
                size="small"
                label={`OpenStreetMap zoom ${zoom} - ${totalPoints} point${totalPoints === 1 ? '' : 's'}`}
                sx={{ bgcolor: 'rgba(255,255,255,0.08)', color: '#f8fafc' }}
              />
            </Stack>
            {hint && (
              <Typography variant="caption" sx={{ color: 'rgba(226,232,240,0.92)', maxWidth: 620 }}>
                {hint}
              </Typography>
            )}
            {tileError && (
              <Typography variant="caption" sx={{ color: '#fecaca' }}>
                Base map tiles could not be loaded. The live markers still use the correct coordinates.
              </Typography>
            )}
          </Stack>

          <Stack spacing={1} sx={{ position: 'absolute', left: 16, bottom: 16, right: 16 }}>
            <Paper
              sx={{
                p: 1.2,
                bgcolor: 'rgba(9,16,26,0.82)',
                color: '#e2e8f0',
                backdropFilter: 'blur(6px)',
              }}
            >
              <Typography variant="caption" sx={{ color: 'rgba(148,163,184,0.9)' }}>
                Facility
              </Typography>
              <Typography variant="body2">
                {facilityLat !== null && facilityLng !== null
                  ? `${facilityLat.toFixed(5)}, ${facilityLng.toFixed(5)}`
                  : 'Waiting for facility coordinates'}
              </Typography>
            </Paper>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
              <Paper
                sx={{
                  flex: 1,
                  p: 1.2,
                  bgcolor: 'rgba(9,16,26,0.82)',
                  color: '#e2e8f0',
                  backdropFilter: 'blur(6px)',
                }}
              >
                <Typography variant="caption" sx={{ color: 'rgba(148,163,184,0.9)' }}>
                  Truck position
                </Typography>
                <Typography variant="body2">
                  {vehicleLat !== null && vehicleLng !== null
                    ? `${vehicleLat.toFixed(5)}, ${vehicleLng.toFixed(5)}`
                    : 'Waiting for live tracker data'}
                </Typography>
              </Paper>
              <Paper
                sx={{
                  flex: 1,
                  p: 1.2,
                  bgcolor: 'rgba(9,16,26,0.82)',
                  color: '#e2e8f0',
                  backdropFilter: 'blur(6px)',
                }}
              >
                <Typography variant="caption" sx={{ color: 'rgba(148,163,184,0.9)' }}>
                  Destination
                </Typography>
                <Typography variant="body2">
                  {destinationLat !== null && destinationLng !== null
                    ? `${destinationLat.toFixed(5)}, ${destinationLng.toFixed(5)}`
                    : 'Destination coordinates are optional'}
                </Typography>
              </Paper>
            </Stack>
            <Typography variant="caption" sx={{ color: 'rgba(226,232,240,0.72)' }}>
              Map data © OpenStreetMap contributors
            </Typography>
          </Stack>
        </Box>
      </Stack>
    </Paper>
  );
};

export default FleetMapPanel;
