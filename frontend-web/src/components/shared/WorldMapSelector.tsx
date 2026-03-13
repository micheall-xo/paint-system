import * as React from 'react';
import {
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Paper,
  Stack,
  Typography,
} from '@mui/material';
import { OpenInFull as OpenInFullIcon, Place as PlaceIcon } from '@mui/icons-material';
import { FacilityConfig } from '../../services/logistics';

type Coordinates = {
  lat: number;
  lng: number;
};

type WorldMapSelectorProps = {
  value: Coordinates | null;
  onChange: (coords: Coordinates) => void;
  onClear?: () => void;
  facility?: FacilityConfig | null;
  title?: string;
  subtitle?: string;
};

type MapSurfaceProps = {
  facility: Coordinates | null;
  value: Coordinates | null;
  title: string;
  subtitle: string;
  height: number;
  zoom: number;
  interactive: boolean;
  onMapClick?: (coords: Coordinates) => void;
  onActivate?: () => void;
  actionLabel?: string;
};

type Bounds = {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
};

type Viewport = {
  top: number;
  bottom: number;
  left: number;
  right: number;
  width: number;
  height: number;
  aspectRatio: number;
  tiles: Array<{ key: string; src: string; left: string; top: string; width: string; height: string }>;
};

const TILE_SIZE = 256;
const MAX_LAT = 85.05112878;
const RWANDA_BOUNDS: Bounds = {
  minLat: -2.95,
  maxLat: -1.0,
  minLng: 28.82,
  maxLng: 30.95,
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const normalizeFacility = (facility?: FacilityConfig | null): Coordinates | null =>
  facility && facility.lat !== null && facility.lng !== null ? { lat: facility.lat, lng: facility.lng } : null;

const isWithinBounds = (coords: Coordinates | null, bounds: Bounds) =>
  Boolean(
    coords &&
      coords.lat >= bounds.minLat &&
      coords.lat <= bounds.maxLat &&
      coords.lng >= bounds.minLng &&
      coords.lng <= bounds.maxLng
  );

const formatCoordinates = (coords: Coordinates | null) =>
  coords ? `${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}` : 'No pin selected';

const latLngToWorld = (coords: Coordinates, zoom: number) => {
  const scale = TILE_SIZE * 2 ** zoom;
  const safeLat = clamp(coords.lat, -MAX_LAT, MAX_LAT);
  const sin = Math.sin((safeLat * Math.PI) / 180);

  return {
    x: ((coords.lng + 180) / 360) * scale,
    y: (0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI)) * scale,
  };
};

const worldXToLongitude = (x: number, zoom: number) => {
  const scale = TILE_SIZE * 2 ** zoom;
  return (x / scale) * 360 - 180;
};

const worldYToLatitude = (y: number, zoom: number) => {
  const scale = TILE_SIZE * 2 ** zoom;
  const normalized = clamp(y / scale, 0, 1);
  return (180 / Math.PI) * Math.atan(Math.sinh(Math.PI * (1 - 2 * normalized)));
};

const buildViewport = (bounds: Bounds, zoom: number): Viewport => {
  const topLeft = latLngToWorld({ lat: bounds.maxLat, lng: bounds.minLng }, zoom);
  const bottomRight = latLngToWorld({ lat: bounds.minLat, lng: bounds.maxLng }, zoom);
  const left = topLeft.x;
  const top = topLeft.y;
  const right = bottomRight.x;
  const bottom = bottomRight.y;
  const width = Math.max(right - left, 1);
  const height = Math.max(bottom - top, 1);
  const startTileX = Math.floor(left / TILE_SIZE);
  const endTileX = Math.floor((right - 1) / TILE_SIZE);
  const startTileY = Math.floor(top / TILE_SIZE);
  const endTileY = Math.floor((bottom - 1) / TILE_SIZE);
  const tileLimit = 2 ** zoom;
  const tiles: Viewport['tiles'] = [];

  for (let tileX = startTileX; tileX <= endTileX; tileX += 1) {
    for (let tileY = startTileY; tileY <= endTileY; tileY += 1) {
      if (tileY < 0 || tileY >= tileLimit) {
        continue;
      }

      const wrappedTileX = ((tileX % tileLimit) + tileLimit) % tileLimit;
      tiles.push({
        key: `${zoom}-${wrappedTileX}-${tileY}-${tileX}`,
        src: `https://tile.openstreetmap.org/${zoom}/${wrappedTileX}/${tileY}.png`,
        left: `${((tileX * TILE_SIZE - left) / width) * 100}%`,
        top: `${((tileY * TILE_SIZE - top) / height) * 100}%`,
        width: `${(TILE_SIZE / width) * 100}%`,
        height: `${(TILE_SIZE / height) * 100}%`,
      });
    }
  }

  return {
    top,
    bottom,
    left,
    right,
    width,
    height,
    aspectRatio: width / height,
    tiles,
  };
};

const viewportPointToPosition = (coords: Coordinates, viewport: Viewport, zoom: number) => {
  const point = latLngToWorld(coords, zoom);
  return {
    left: `${((point.x - viewport.left) / viewport.width) * 100}%`,
    top: `${((point.y - viewport.top) / viewport.height) * 100}%`,
  };
};

const TILE_PREVIEW_ZOOM = 9;
const TILE_SELECTOR_ZOOM = 10;

const MapSurface: React.FC<MapSurfaceProps> = ({
  facility,
  value,
  title,
  subtitle,
  height,
  zoom,
  interactive,
  onMapClick,
  onActivate,
  actionLabel,
}) => {
  const [tileError, setTileError] = React.useState(false);
  const viewport = React.useMemo(() => buildViewport(RWANDA_BOUNDS, zoom), [zoom]);
  const mapMaxWidth = Math.round(height * viewport.aspectRatio);
  const facilityInBounds = isWithinBounds(facility, RWANDA_BOUNDS);
  const valueInBounds = isWithinBounds(value, RWANDA_BOUNDS);

  React.useEffect(() => {
    setTileError(false);
  }, [zoom]);

  const handleClick = React.useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      if (!interactive) {
        onActivate?.();
        return;
      }

      if (!onMapClick) {
        return;
      }

      const rect = event.currentTarget.getBoundingClientRect();
      const xRatio = clamp((event.clientX - rect.left) / rect.width, 0, 1);
      const yRatio = clamp((event.clientY - rect.top) / rect.height, 0, 1);
      const worldX = viewport.left + xRatio * viewport.width;
      const worldY = viewport.top + yRatio * viewport.height;

      onMapClick({
        lng: clamp(worldXToLongitude(worldX, zoom), RWANDA_BOUNDS.minLng, RWANDA_BOUNDS.maxLng),
        lat: clamp(worldYToLatitude(worldY, zoom), RWANDA_BOUNDS.minLat, RWANDA_BOUNDS.maxLat),
      });
    },
    [interactive, onActivate, onMapClick, viewport.height, viewport.left, viewport.top, viewport.width, zoom]
  );

  return (
    <Paper
      variant="outlined"
      sx={{
        overflow: 'hidden',
        borderRadius: 5,
        bgcolor: 'rgba(6, 15, 26, 0.96)',
        borderColor: 'divider',
      }}
    >
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        spacing={1.5}
        alignItems={{ xs: 'flex-start', sm: 'center' }}
        justifyContent="space-between"
        sx={{ px: 2.5, py: 2 }}
      >
        <Box>
          <Typography variant="h6">{title}</Typography>
          <Typography variant="body2" color="text.secondary">
            {subtitle}
          </Typography>
        </Box>
        {actionLabel ? (
          <Chip
            label={actionLabel}
            sx={{
              alignSelf: { xs: 'flex-start', sm: 'center' },
              bgcolor: 'rgba(255,255,255,0.1)',
              color: 'text.primary',
            }}
          />
        ) : null}
      </Stack>

      <Box sx={{ px: 2, pb: 2 }}>
        <Box
          onClick={handleClick}
          sx={{
            position: 'relative',
            mx: 'auto',
            width: '100%',
            maxWidth: `${mapMaxWidth}px`,
            height,
            borderRadius: 5,
            overflow: 'hidden',
            cursor: interactive ? 'crosshair' : 'pointer',
            bgcolor: '#09192b',
            userSelect: 'none',
          }}
        >
          <Box
            sx={{
              position: 'absolute',
              inset: 0,
              background:
                'linear-gradient(180deg, rgba(34,197,94,0.08), rgba(59,130,246,0.08)), linear-gradient(90deg, #9fd2ea, #b7d9ea)',
            }}
          />

          <Box
            sx={{
              position: 'absolute',
              inset: 0,
              opacity: tileError ? 0 : 1,
              transition: 'opacity 180ms ease',
            }}
          >
            {viewport.tiles.map((tile) => (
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
                  width: tile.width,
                  height: tile.height,
                  display: 'block',
                  objectFit: 'cover',
                  pointerEvents: 'none',
                }}
              />
            ))}
          </Box>

          <Box
            component="svg"
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
          >
            {Array.from({ length: 7 }, (_, index) => (
              <line
                key={`v-${index}`}
                x1={index * (100 / 6)}
                y1="0"
                x2={index * (100 / 6)}
                y2="100"
                stroke="rgba(255,255,255,0.12)"
                strokeWidth="0.22"
              />
            ))}
            {Array.from({ length: 7 }, (_, index) => (
              <line
                key={`h-${index}`}
                x1="0"
                y1={index * (100 / 6)}
                x2="100"
                y2={index * (100 / 6)}
                stroke="rgba(255,255,255,0.12)"
                strokeWidth="0.22"
              />
            ))}
          </Box>

          {facilityInBounds && facility ? (
            <Box
              sx={{
                position: 'absolute',
                ...viewportPointToPosition(facility, viewport, zoom),
                width: 24,
                height: 24,
                transform: 'translate(-50%, -50%)',
                borderRadius: '50%',
                bgcolor: 'rgba(15,23,42,0.78)',
                border: '4px solid #5eead4',
                boxShadow: '0 0 0 10px rgba(94,234,212,0.22)',
                pointerEvents: 'none',
              }}
            />
          ) : null}

          {valueInBounds && value ? (
            <Box
              sx={{
                position: 'absolute',
                ...viewportPointToPosition(value, viewport, zoom),
                transform: 'translate(-50%, -100%)',
                pointerEvents: 'none',
              }}
            >
              <PlaceIcon
                sx={{
                  fontSize: 34,
                  color: '#fb923c',
                  filter: 'drop-shadow(0 8px 16px rgba(15,23,42,0.55))',
                }}
              />
            </Box>
          ) : null}

          {!interactive ? (
            <Box
              sx={{
                position: 'absolute',
                inset: 0,
                bgcolor: 'rgba(2, 6, 23, 0.08)',
                transition: 'background-color 160ms ease',
                '&:hover': {
                  bgcolor: 'rgba(2, 6, 23, 0.02)',
                },
              }}
            />
          ) : null}

          <Stack
            direction="row"
            spacing={1}
            flexWrap="wrap"
            useFlexGap
            sx={{ position: 'absolute', top: 16, left: 16, right: 16, pointerEvents: 'none' }}
          >
            <Chip
              size="small"
              label={tileError ? 'Rwanda fallback map' : `Rwanda map zoom ${zoom}`}
              sx={{ bgcolor: 'rgba(15,23,42,0.78)', color: 'common.white' }}
            />
            <Chip size="small" label="Rwanda only" sx={{ bgcolor: 'rgba(8,145,178,0.78)', color: 'common.white' }} />
            {facility && !facilityInBounds ? (
              <Chip size="small" label="Facility pin is outside Rwanda" sx={{ bgcolor: 'rgba(153,27,27,0.82)', color: 'common.white' }} />
            ) : null}
            {value && !valueInBounds ? (
              <Chip size="small" label="Selected pin is outside Rwanda" sx={{ bgcolor: 'rgba(153,27,27,0.82)', color: 'common.white' }} />
            ) : null}
          </Stack>

          {tileError ? (
            <Typography
              variant="body2"
              sx={{
                position: 'absolute',
                left: 16,
                right: 16,
                bottom: 72,
                color: '#ffe4d6',
                textShadow: '0 1px 2px rgba(0,0,0,0.35)',
                pointerEvents: 'none',
              }}
            >
              OpenStreetMap tiles could not be loaded. The Rwanda selector is still active in this area.
            </Typography>
          ) : null}

          {!interactive ? (
            <Box
              sx={{
                position: 'absolute',
                top: 16,
                right: 16,
                px: 2,
                py: 1,
                borderRadius: 999,
                bgcolor: 'rgba(15,23,42,0.7)',
                color: 'common.white',
                fontWeight: 700,
                pointerEvents: 'none',
              }}
            >
              Click to open larger Rwanda map
            </Box>
          ) : null}

          <Stack
            direction={{ xs: 'column', md: 'row' }}
            spacing={1.5}
            sx={{
              position: 'absolute',
              left: 16,
              right: 16,
              bottom: 16,
              pointerEvents: 'none',
            }}
          >
            <Paper
              sx={{
                px: 1.5,
                py: 1,
                bgcolor: 'rgba(6,15,26,0.86)',
                color: 'common.white',
                minWidth: 0,
                flex: 1,
              }}
            >
              <Typography variant="caption" color="text.secondary">
                Facility
              </Typography>
              <Typography variant="body1">{formatCoordinates(facilityInBounds ? facility : null)}</Typography>
            </Paper>
            <Paper
              sx={{
                px: 1.5,
                py: 1,
                bgcolor: 'rgba(6,15,26,0.86)',
                color: 'common.white',
                minWidth: 0,
                flex: 1,
              }}
            >
              <Typography variant="caption" color="text.secondary">
                Selected pin
              </Typography>
              <Typography variant="body1">{formatCoordinates(valueInBounds ? value : null)}</Typography>
            </Paper>
          </Stack>
        </Box>
      </Box>
    </Paper>
  );
};

const WorldMapSelector: React.FC<WorldMapSelectorProps> = ({
  value,
  onChange,
  onClear,
  facility,
  title = 'destination map',
  subtitle = 'Pin the location on the map.',
}) => {
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const facilityCoords = normalizeFacility(facility);

  return (
    <>
      <Stack spacing={1.5}>
        <MapSurface
          facility={facilityCoords}
          value={value}
          title={title}
          subtitle={subtitle}
          height={340}
          zoom={TILE_PREVIEW_ZOOM}
          interactive={false}
          onActivate={() => setDialogOpen(true)}
        />

        <Stack
          direction={{ xs: 'column', sm: 'row' }}
          spacing={1.5}
          justifyContent="space-between"
          alignItems={{ xs: 'stretch', sm: 'center' }}
        >
          <Typography variant="body2" color="text.secondary">
            {value && isWithinBounds(value, RWANDA_BOUNDS)
              ? `Pinned in Rwanda at ${formatCoordinates(value)}`
              : 'No Rwanda pin selected yet.'}
          </Typography>
          <Stack direction="row" spacing={1}>
            {onClear ? <Button onClick={onClear}>Clear pin</Button> : null}
            <Button variant="outlined" startIcon={<OpenInFullIcon />} onClick={() => setDialogOpen(true)}>
              Open Rwanda map
            </Button>
          </Stack>
        </Stack>
      </Stack>

      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} fullWidth maxWidth="lg">
        <DialogTitle>{title}</DialogTitle>
        <DialogContent sx={{ pt: 1 }}>
          <MapSurface
            facility={facilityCoords}
            value={value}
            title="Large map"
            subtitle="Click anywhere on the map to place or move the pin."
            height={620}
            zoom={TILE_SELECTOR_ZOOM}
            interactive
            onMapClick={onChange}
            actionLabel="Click  map to pin"
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          {onClear ? <Button onClick={onClear}>Clear pin</Button> : null}
          <Button variant="contained" onClick={() => setDialogOpen(false)}>
            Done
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
};

export default WorldMapSelector;
