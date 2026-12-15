import React, { useCallback, useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { LocateFixed } from 'lucide-react';
import { groupOverlapping, pinSetSignature, stackOffset, tintMatrix, type PlaceMapPin } from '../../utils/placesMap';

/**
 * Leaflet map of saved places. Loaded lazily (only when the Map view opens) so the
 * list view doesn't pay for the map library.
 *
 * Basemap: CARTO's low-detail Positron images (Dark Matter in dark mode), tinted to the
 * Appearance palette with an SVG color filter. Needs VITE_CARTO_BASEMAP_KEY (free for
 * personal use: https://carto.com/basemaps/apikey). Without a key, or if CARTO can't load,
 * it falls back to OpenStreetMap's standard images.
 */

const CARTO_KEY = (import.meta.env.VITE_CARTO_BASEMAP_KEY as string | undefined)?.trim() ?? '';
const CARTO_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors, &copy; <a href="https://carto.com/attribution/" target="_blank" rel="noopener noreferrer">CARTO</a>';
const TINT_FILTER_ID = 'places-map-tint';
const OSM_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors';
const FALLBACK_CENTER: L.LatLngExpression = [31.74, -106.45];
const FALLBACK_ZOOM = 11;
const PIN_WIDTH = 30;
const PIN_HEIGHT = 40;
const PIN_ANCHOR_X = 15;
const PIN_ANCHOR_Y = 38;
// Room for the pin's height above its point and for the zoom buttons on the left.
const FIT_PADDING_TOP_LEFT: L.PointTuple = [64, 64];
const FIT_PADDING_BOTTOM_RIGHT: L.PointTuple = [40, 44];

type MapTheme = 'light' | 'dark';
type Provider = 'carto' | 'osm';

function currentTheme(): MapTheme {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

/** Resolves a CSS color variable (any format) to 0–1 RGB channels. */
function readColor(varName: string): [number, number, number] | null {
  const probe = document.createElement('span');
  probe.style.color = `var(${varName})`;
  probe.style.display = 'none';
  document.body.appendChild(probe);
  const rgb = getComputedStyle(probe).color;
  probe.remove();
  const match = rgb.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/);
  return match ? [Number(match[1]) / 255, Number(match[2]) / 255, Number(match[3]) / 255] : null;
}

function pinLabel(pin: PlaceMapPin): string {
  return `${pin.name}${pin.areaLabel ? `, ${pin.areaLabel}` : ''}${pin.wantToTry ? ', want to try' : ', visited'}`;
}

function pinIcon(pin: PlaceMapPin, selected: boolean): L.DivIcon {
  const classes = ['place-map-pin'];
  if (pin.wantToTry) classes.push('is-want');
  if (selected) classes.push('is-selected');
  return L.divIcon({
    className: 'place-map-pin-wrap',
    html: `<span class="place-map-pin-shadow" aria-hidden="true"></span><span class="${classes.join(' ')}" aria-hidden="true"></span>`,
    iconSize: [PIN_WIDTH, PIN_HEIGHT],
    iconAnchor: [PIN_ANCHOR_X, PIN_ANCHOR_Y],
    tooltipAnchor: [0, -34],
  });
}

interface PlacesMapProps {
  pins: PlaceMapPin[];
  selectedKey: string | null;
  onSelectPin: (pin: PlaceMapPin, trigger: HTMLElement | null) => void;
  onBackgroundClick: () => void;
}

const PlacesMap: React.FC<PlacesMapProps> = ({ pins, selectedKey, onSelectPin, onBackgroundClick }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const baseLayerRef = useRef<L.TileLayer | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const markersRef = useRef(new Map<string, L.Marker>());
  const fittedSignatureRef = useRef<string | null>(null);
  const pinsRef = useRef(pins);
  pinsRef.current = pins;
  const handlersRef = useRef({ onSelectPin, onBackgroundClick });
  handlersRef.current = { onSelectPin, onBackgroundClick };
  const [theme, setTheme] = useState<MapTheme>(currentTheme);
  const [provider, setProvider] = useState<Provider>(CARTO_KEY ? 'carto' : 'osm');
  const [paletteTick, setPaletteTick] = useState(0);

  const fitToPins = useCallback((animate: boolean) => {
    const map = mapRef.current;
    const current = pinsRef.current;
    if (!map || current.length === 0) return;
    if (current.length === 1) {
      map.setView([current[0].lat, current[0].lng], 15, { animate });
    } else {
      map.fitBounds(L.latLngBounds(current.map((p) => [p.lat, p.lng] as L.LatLngTuple)), {
        paddingTopLeft: FIT_PADDING_TOP_LEFT,
        paddingBottomRight: FIT_PADDING_BOTTOM_RIGHT,
        maxZoom: 15,
        animate,
      });
    }
  }, []);

  /**
   * Pins that overlap on screen (two branches in one mall, or nearby places when zoomed out)
   * are fanned out on a small circle so each stays tappable. Recomputed after every zoom.
   */
  const declutter = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    const entries = [...markersRef.current.values()];
    const points = entries.map((marker) => map.latLngToLayerPoint(marker.getLatLng()));
    for (const group of groupOverlapping(points)) {
      group.forEach((markerIndex, i) => {
        const el = entries[markerIndex].getElement();
        if (!el) return;
        const [dx, dy] = stackOffset(i, group.length);
        el.style.marginLeft = `${dx - PIN_ANCHOR_X}px`;
        el.style.marginTop = `${dy - PIN_ANCHOR_Y}px`;
      });
    }
  }, []);

  // Create the map once.
  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const map = L.map(container, {
      center: FALLBACK_CENTER,
      zoom: FALLBACK_ZOOM,
      zoomControl: false,
      worldCopyJump: true,
    });
    L.control.zoom({ position: 'topleft', zoomInTitle: 'Zoom in', zoomOutTitle: 'Zoom out' }).addTo(map);
    map.attributionControl.setPrefix(false);
    map.on('click', () => handlersRef.current.onBackgroundClick());
    map.on('zoomend', declutter);
    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    const resizeObserver = new ResizeObserver(() => map.invalidateSize());
    resizeObserver.observe(container);
    // Follow light/dark and palette changes from the Appearance settings.
    const themeObserver = new MutationObserver(() => {
      setTheme(currentTheme());
      setPaletteTick((n) => n + 1);
    });
    themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme', 'data-palette'],
    });
    const markers = markersRef.current;

    return () => {
      resizeObserver.disconnect();
      themeObserver.disconnect();
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
      baseLayerRef.current = null;
      markers.clear();
      fittedSignatureRef.current = null;
    };
  }, [declutter]);

  // Basemap: low-detail CARTO images that follow light/dark; OSM images as the fallback.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    baseLayerRef.current?.remove();

    let raster: L.TileLayer;
    if (provider === 'carto') {
      const style = theme === 'dark' ? 'dark_all' : 'light_all';
      raster = L.tileLayer(
        `https://basemaps.cartocdn.com/rastertiles/${style}/{z}/{x}/{y}{r}.png?key=${encodeURIComponent(CARTO_KEY)}`,
        { attribution: CARTO_ATTRIBUTION, maxNativeZoom: 18, maxZoom: 20 }
      );
      // A bad or missing key makes every image fail; switch to OSM after a few failures.
      let failures = 0;
      raster.on('tileerror', () => {
        failures += 1;
        if (failures === 4) setProvider('osm');
      });
      raster.on('tileload', () => {
        failures = 0;
      });
    } else {
      raster = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: OSM_ATTRIBUTION,
        maxZoom: 19,
      });
    }
    raster.addTo(map);
    raster.bringToBack();
    baseLayerRef.current = raster;
  }, [theme, provider]);

  // Palette tint for the CARTO images, recomputed when light/dark or the palette changes.
  const [tintValues, setTintValues] = useState<string | null>(null);
  useEffect(() => {
    const color = readColor('--color-bg');
    setTintValues(color ? tintMatrix(theme, color) : null);
  }, [theme, paletteTick]);

  // Sync markers with pins; re-fit the view only when the set of pins changes.
  useEffect(() => {
    const layer = layerRef.current;
    if (!layer) return;

    layer.clearLayers();
    markersRef.current.clear();
    for (const pin of pins) {
      const marker = L.marker([pin.lat, pin.lng], {
        icon: pinIcon(pin, pin.key === selectedKey),
        keyboard: true,
        riseOnHover: true,
      });
      marker.bindTooltip(pin.areaLabel ? `${pin.name} · ${pin.areaLabel}` : pin.name, {
        direction: 'top',
        className: 'place-map-tooltip',
        opacity: 1,
      });
      marker.on('click', (event) => {
        L.DomEvent.stopPropagation(event);
        handlersRef.current.onSelectPin(pin, marker.getElement() ?? null);
      });
      marker.addTo(layer);
      const el = marker.getElement();
      if (el) {
        // Leaflet only handles Enter for popups, so make pins work like buttons.
        el.addEventListener('keydown', (event) => {
          if (event.key !== 'Enter' && event.key !== ' ') return;
          event.preventDefault();
          event.stopPropagation();
          handlersRef.current.onSelectPin(pin, el);
        });
        el.addEventListener('focus', () => marker.openTooltip());
        el.addEventListener('blur', () => marker.closeTooltip());
        el.setAttribute('aria-label', pinLabel(pin));
      }
      markersRef.current.set(pin.key, marker);
    }

    const signature = pinSetSignature(pins);
    if (signature !== fittedSignatureRef.current) {
      const firstFit = fittedSignatureRef.current === null;
      fittedSignatureRef.current = signature;
      fitToPins(!firstFit);
    }
    declutter();
    // selectedKey is handled by the effect below without rebuilding markers.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pins, fitToPins, declutter]);

  // Highlight the selected pin and keep it in view.
  useEffect(() => {
    const map = mapRef.current;
    // Toggle classes instead of swapping icons so a keyboard-focused pin keeps focus.
    for (const [key, marker] of markersRef.current) {
      const isSelected = key === selectedKey;
      marker.setZIndexOffset(isSelected ? 1000 : 0);
      const el = marker.getElement();
      el?.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
      el?.querySelector('.place-map-pin')?.classList.toggle('is-selected', isSelected);
    }
    const selected = selectedKey ? markersRef.current.get(selectedKey) : undefined;
    if (map && selected && !map.getBounds().pad(-0.15).contains(selected.getLatLng())) {
      map.panTo(selected.getLatLng());
    }
  }, [selectedKey, pins]);

  return (
    <div className={`places-map-shell is-${provider}`}>
      {provider === 'carto' && tintValues && (
        <svg className="places-map-tint-defs" aria-hidden="true" focusable="false">
          <filter id={TINT_FILTER_ID} colorInterpolationFilters="sRGB">
            <feColorMatrix type="matrix" values={tintValues} />
          </filter>
        </svg>
      )}
      <div ref={containerRef} className="places-map-canvas" role="region" aria-label="Map of saved places" />
      {pins.length > 0 && (
        <button
          type="button"
          className="places-map-fit"
          onClick={() => fitToPins(true)}
          aria-label="Show all pins"
          title="Show all pins"
        >
          <LocateFixed size={15} />
        </button>
      )}
      <div className="places-map-legend" aria-hidden="true">
        <span>
          <span className="places-map-legend-dot" />
          Visited
        </span>
        <span>
          <span className="places-map-legend-dot is-want" />
          Want to try
        </span>
      </div>
    </div>
  );
};

export default PlacesMap;
