// Dessine la Terre en hologramme : aucune photo, seulement des formes.
import { ArcType, Cartesian3, Color, GeoJsonDataSource, ImageryLayer, SingleTileImageryProvider } from "cesium";
import { feature, mesh } from "topojson-client";
import world from "world-atlas/countries-50m.json";

const OCEAN = "#041a2b";
const LAND = "#0b4a66";
const LAND_DOTS = "#2fa9cf";
const BORDERS = Color.fromCssColorString("#46c8ea");
const GRID = Color.fromCssColorString("#0f4058");
const GRID_STEP = 15; // degrés

/** Trace un contour. Les longitudes sont déroulées pour ne pas couper à 180°. */
function traceRing(ctx, ring, shift) {
  const { width, height } = ctx.canvas;
  const toX = (lon) => ((lon + shift + 180) / 360) * width;
  let previous = ring[0][0];
  ring.forEach(([rawLon, lat], i) => {
    const lon = rawLon + 360 * Math.round((previous - rawLon) / 360);
    previous = lon;
    ctx[i === 0 ? "moveTo" : "lineTo"](toX(lon), ((90 - lat) / 180) * height);
  });
  // L'Antarctique fait le tour du globe : on ferme son contour par le pôle Sud.
  if (Math.abs(previous - ring[0][0]) > 180) {
    ctx.lineTo(toX(previous), height);
    ctx.lineTo(toX(ring[0][0]), height);
  }
}

/** Peint les continents sur une carte plate, au-dessus d'un fond donné. */
function paintContinents(fill, background) {
  const canvas = document.createElement("canvas");
  canvas.width = 4096;
  canvas.height = 2048;
  const ctx = canvas.getContext("2d");
  if (background) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.fillStyle = fill(ctx);
  for (const polygon of feature(world, world.objects.land).features.flatMap((f) => f.geometry.coordinates)) {
    for (const shift of [-360, 0, 360]) {
      ctx.beginPath();
      polygon.forEach((ring) => traceRing(ctx, ring, shift));
      ctx.fill("evenodd");
    }
  }
  return SingleTileImageryProvider.fromUrl(canvas.toDataURL());
}

function dotPattern(ctx) {
  const tile = document.createElement("canvas");
  tile.width = tile.height = 10;
  const dot = tile.getContext("2d");
  dot.fillStyle = LAND_DOTS;
  dot.arc(5, 5, 2.4, 0, 2 * Math.PI);
  dot.fill();
  return ctx.createPattern(tile, "repeat");
}

export function landLayer() {
  return ImageryLayer.fromProviderAsync(paintContinents(() => LAND, OCEAN));
}

export function dotsLayer() {
  return ImageryLayer.fromProviderAsync(paintContinents(dotPattern), { alpha: 0.5 });
}

/** Côtes et frontières : chaque ligne n'est tracée qu'une fois, même entre deux pays. */
export async function borderLines() {
  const source = await GeoJsonDataSource.load(mesh(world, world.objects.countries));
  for (const { polyline } of source.entities.values) {
    polyline.material = BORDERS;
    polyline.width = 1.2;
    polyline.arcType = ArcType.NONE;
  }
  return source;
}

export function gridLines() {
  const lines = [];
  for (let lon = -180; lon < 180; lon += GRID_STEP) lines.push([lon, -85, lon, 0, lon, 85]);
  for (let lat = -75; lat <= 75; lat += GRID_STEP) {
    lines.push([-180, -90, 0, 90, 180].flatMap((lon) => [lon, lat]));
  }
  return lines.map((degrees) => ({
    polyline: {
      positions: Cartesian3.fromDegreesArray(degrees), width: 1, material: GRID, arcType: ArcType.RHUMB,
    },
  }));
}
