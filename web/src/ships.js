// Dessine les navires en alerte : un point rouge de loin, un symbole OTAN de près.
import { Cartesian3, Color, CustomDataSource, DistanceDisplayCondition } from "cesium";
import ms from "milsymbol";

const RED = "#f0443e";
// Code de la norme APP-6 : navire marchand (XM) en surface, d'identité inconnue (U).
// Surtout pas « hostile » : une alerte est une question, pas une accusation.
const MERCHANT_SHIP = "SUSPXM---------";
const SYMBOL_BELOW_METERS = 150_000;
// De près, le sol ne coupe pas le point en deux ; de loin, la Terre le cache bien.
export const ALWAYS_ON_TOP_METERS = 4e6;

export function shipSymbol(size) {
  return new ms.Symbol(MERCHANT_SHIP, { size, monoColor: RED, fill: false, strokeWidth: 6 });
}

/** Viseur posé sur le navire choisi. */
export function targetIcon() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 80; // affiché plus petit pour rester net
  const ctx = canvas.getContext("2d");
  ctx.translate(40, 40);
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 3;
  for (let corner = 0; corner < 4; corner += 1) {
    ctx.rotate(Math.PI / 2);
    ctx.beginPath();
    ctx.moveTo(38, 24);
    ctx.lineTo(38, 38);
    ctx.lineTo(24, 38);
    ctx.stroke();
  }
  return canvas;
}

export function shipsLayer(alerts) {
  const source = new CustomDataSource("navires");
  const symbol = shipSymbol(40).asCanvas(); // affiché deux fois plus petit pour rester net
  for (const alert of alerts.features) {
    const [lon, lat] = alert.geometry.coordinates;
    source.entities.add({
      id: String(alert.properties.id),
      position: Cartesian3.fromDegrees(lon, lat),
      point: {
        pixelSize: 5,
        color: Color.fromCssColorString(RED),
        outlineColor: Color.BLACK, // sépare les points voisins
        outlineWidth: 1,
        distanceDisplayCondition: new DistanceDisplayCondition(SYMBOL_BELOW_METERS, Infinity),
        disableDepthTestDistance: ALWAYS_ON_TOP_METERS,
      },
      billboard: {
        image: symbol,
        scale: 0.5,
        distanceDisplayCondition: new DistanceDisplayCondition(0, SYMBOL_BELOW_METERS),
        disableDepthTestDistance: ALWAYS_ON_TOP_METERS,
      },
    });
  }
  return source;
}
