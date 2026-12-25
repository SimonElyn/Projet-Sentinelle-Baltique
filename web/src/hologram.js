// Dessine la Terre en hologramme, sans photo. Comme une carte en ligne, la Terre
// est découpée en tuiles, redessinées à chaque niveau de zoom : tout reste net.
import { Event, GeographicTilingScheme, WebMercatorTilingScheme } from "cesium";
import { feature, mesh } from "topojson-client";
import world from "world-atlas/countries-50m.json";

const OCEAN = "#041a2b";
const LAND = "#0b3a52";
const LAND_DOTS = "#1f7d9e";
const GRID = "#0d3347";
const BORDERS = "#46c8ea";
const BORDERS_GLOW = "rgb(70 200 234 / 22%)";

const TILE = 512; // pixels
const DOT_STEP = 16; // divise TILE : la trame se raccorde d'une tuile à l'autre
const GRID_STEP = 15; // degrés
const DETAILED_BELOW = 12; // côtes précises quand une tuile fait moins de 12 degrés
const MAX_LEVEL = 11;

// La carte plate utilise la projection de Mercator, comme les cartes en ligne :
// les pays gardent leur forme. Le globe veut de simples degrés.
const MERCATOR_MAX_LAT = 85.05;
function mercatorY(lat) {
  const phi = (Math.max(-MERCATOR_MAX_LAT, Math.min(MERCATOR_MAX_LAT, lat)) * Math.PI) / 180;
  return (-Math.log(Math.tan(Math.PI / 4 + phi / 2)) * 180) / Math.PI;
}
const FLAT = { scheme: WebMercatorTilingScheme, toY: mercatorY, topSize: 360, stroke: 0.6 };
const GLOBE = { scheme: GeographicTilingScheme, toY: (lat) => -lat, topSize: 180, stroke: 1 };

/** Prépare un tracé (x = longitude, y vers le bas) et son cadre. */
function toShape(lines, isLand, toY) {
  const path = new Path2D();
  const box = { west: Infinity, east: -Infinity, north: Infinity, south: -Infinity };
  for (const line of lines) {
    let previous = line[0][0];
    line.forEach(([rawLon, lat], i) => {
      const y = toY(lat);
      // Longitudes déroulées : un pays à cheval sur 180° n'est pas coupé en deux.
      const lon = rawLon + 360 * Math.round((previous - rawLon) / 360);
      previous = lon;
      path[i === 0 ? "moveTo" : "lineTo"](lon, y);
      box.west = Math.min(box.west, lon);
      box.east = Math.max(box.east, lon);
      box.north = Math.min(box.north, y);
      box.south = Math.max(box.south, y);
    });
    // L'Antarctique fait le tour du globe : on ferme son contour par le pôle Sud.
    if (isLand && Math.abs(previous - line[0][0]) > 180) {
      box.south = toY(-90);
      path.lineTo(previous, box.south);
      path.lineTo(line[0][0], box.south);
    }
  }
  return { path, box };
}

function toMap(topology, toY) {
  const polygons = feature(topology, topology.objects.land).features.flatMap((f) => f.geometry.coordinates);
  // Côtes et frontières : chaque ligne n'existe qu'une fois, même entre deux pays.
  const lines = mesh(topology, topology.objects.countries).coordinates;
  return {
    land: polygons.map((rings) => toShape(rings, true, toY)),
    borders: lines.map((line) => toShape([line], false, toY)),
  };
}

function dotPattern(ctx) {
  const tile = document.createElement("canvas");
  tile.width = tile.height = DOT_STEP;
  const dot = tile.getContext("2d");
  dot.fillStyle = LAND;
  dot.fillRect(0, 0, DOT_STEP, DOT_STEP);
  dot.fillStyle = LAND_DOTS;
  dot.arc(DOT_STEP / 2, DOT_STEP / 2, 2.2, 0, 2 * Math.PI);
  dot.fill();
  return ctx.createPattern(tile, "repeat");
}

function drawTile(map, { toY, topSize, stroke }, x, y, size) {
  const west = x * size - 180;
  const north = y * size - topSize / 2;
  const scale = TILE / size; // pixels par degré
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = TILE;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = OCEAN;
  ctx.fillRect(0, 0, TILE, TILE);

  const margin = 6 / scale; // le halo d'une ligne voisine peut déborder ici
  function drawShapes(shapes, draw) {
    for (const { path, box } of shapes) {
      for (const shift of [-360, 0, 360]) {
        const visible = box.west + shift < west + size + margin && box.east + shift > west - margin
          && box.north < north + size + margin && box.south > north - margin;
        if (!visible) continue;
        ctx.setTransform(scale, 0, 0, scale, (shift - west) * scale, -north * scale);
        draw(path);
      }
    }
  }

  const dots = dotPattern(ctx);
  drawShapes(map.land, (path) => {
    // La trame suit les pixels de la tuile, pas les degrés.
    dots.setTransform(ctx.getTransform().inverse());
    ctx.fillStyle = dots;
    ctx.fill(path, "evenodd");
  });

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = GRID;
  for (let deg = -180; deg <= 180; deg += GRID_STEP) {
    ctx.fillRect((deg - west) * scale - 0.75, 0, 1.5, TILE);
    ctx.fillRect(0, (toY(deg) - north) * scale - 0.75, TILE, 1.5);
  }

  ctx.lineJoin = "round";
  for (const [color, width] of [[BORDERS_GLOW, 9], [BORDERS, 2.4]]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = (width * stroke) / scale;
    drawShapes(map.borders, (path) => ctx.stroke(path));
  }
  return canvas;
}

/** Fournit les tuiles à Cesium, à la place d'un serveur d'images. */
export function hologramProvider(flat) {
  const projection = flat ? FLAT : GLOBE;
  const tilingScheme = new projection.scheme();
  const simpleMap = toMap(world, projection.toY);
  let detailedMap; // chargée au premier zoom, car elle pèse 3,6 Mo
  function loadDetailedMap() {
    detailedMap ??= import("world-atlas/countries-10m.json")
      .then((module) => toMap(module.default, projection.toY));
    return detailedMap;
  }
  return {
    tilingScheme,
    rectangle: tilingScheme.rectangle,
    // On annonce des tuiles deux fois plus petites : Cesium les affiche plus serrées,
    // donc deux fois plus nettes.
    tileWidth: TILE / 2,
    tileHeight: TILE / 2,
    minimumLevel: 0,
    maximumLevel: MAX_LEVEL,
    hasAlphaChannel: false,
    errorEvent: new Event(),
    getTileCredits: () => [],
    pickFeatures: () => undefined,
    requestImage: async (x, y, level) => {
      const size = projection.topSize / 2 ** level; // largeur de la tuile en degrés
      return drawTile(size > DETAILED_BELOW ? simpleMap : await loadDetailedMap(), projection, x, y, size);
    },
  };
}
