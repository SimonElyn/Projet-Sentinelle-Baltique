// Dessine la Terre en hologramme, sans photo. Comme une carte en ligne, la Terre
// est découpée en tuiles, redessinées à chaque niveau de zoom : tout reste net.
import { Event, GeographicTilingScheme } from "cesium";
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
const DETAILED_FROM_LEVEL = 4; // côtes précises à partir de ce zoom
const MAX_LEVEL = 11;

/** Prépare un tracé en degrés (x = longitude, y = -latitude) et son cadre. */
function toShape(lines, isLand) {
  const path = new Path2D();
  const box = { west: Infinity, east: -Infinity, north: Infinity, south: -Infinity };
  for (const line of lines) {
    let previous = line[0][0];
    line.forEach(([rawLon, lat], i) => {
      // Longitudes déroulées : un pays à cheval sur 180° n'est pas coupé en deux.
      const lon = rawLon + 360 * Math.round((previous - rawLon) / 360);
      previous = lon;
      path[i === 0 ? "moveTo" : "lineTo"](lon, -lat);
      box.west = Math.min(box.west, lon);
      box.east = Math.max(box.east, lon);
      box.north = Math.min(box.north, -lat);
      box.south = Math.max(box.south, -lat);
    });
    // L'Antarctique fait le tour du globe : on ferme son contour par le pôle Sud.
    if (isLand && Math.abs(previous - line[0][0]) > 180) {
      path.lineTo(previous, 90);
      path.lineTo(line[0][0], 90);
      box.south = 90;
    }
  }
  return { path, box };
}

function toMap(topology) {
  const polygons = feature(topology, topology.objects.land).features.flatMap((f) => f.geometry.coordinates);
  // Côtes et frontières : chaque ligne n'existe qu'une fois, même entre deux pays.
  const lines = mesh(topology, topology.objects.countries).coordinates;
  return {
    land: polygons.map((rings) => toShape(rings, true)),
    borders: lines.map((line) => toShape([line], false)),
  };
}

const simpleMap = toMap(world);
let detailedMap; // chargée au premier zoom, car elle pèse 3,6 Mo
function loadDetailedMap() {
  detailedMap ??= import("world-atlas/countries-10m.json").then((module) => toMap(module.default));
  return detailedMap;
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

function drawTile(map, x, y, level) {
  const size = 180 / 2 ** level; // largeur de la tuile en degrés
  const west = x * size - 180;
  const north = y * size - 90;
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
    ctx.fillRect(0, (deg - north) * scale - 0.75, TILE, 1.5);
  }

  ctx.lineJoin = "round";
  for (const [color, width] of [[BORDERS_GLOW, 9], [BORDERS, 2.4]]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = width / scale;
    drawShapes(map.borders, (path) => ctx.stroke(path));
  }
  return canvas;
}

/** Fournit les tuiles à Cesium, à la place d'un serveur d'images. */
export function hologramProvider() {
  const tilingScheme = new GeographicTilingScheme();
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
    requestImage: async (x, y, level) =>
      drawTile(level < DETAILED_FROM_LEVEL ? simpleMap : await loadDetailedMap(), x, y, level),
  };
}
