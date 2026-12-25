// Noms écrits sur la carte, pour se repérer.
import { Cartesian3, Color, DistanceDisplayCondition } from "cesium";

const COUNTRIES = [
  ["SUÈDE", 14.8, 59.3], ["FINLANDE", 25.3, 61.4], ["ESTONIE", 25.8, 58.75], ["LETTONIE", 25.6, 56.8],
  ["LITUANIE", 23.8, 55.4], ["POLOGNE", 18.6, 53.4], ["ALLEMAGNE", 12.2, 53.4], ["DANEMARK", 9.25, 56.1],
  ["RUSSIE", 30, 58.6],
];
const SEAS = [["Mer Baltique", 19.6, 56.05], ["Golfe de Botnie", 19.4, 61.55], ["Kattegat", 11.3, 57.05]];
const FARTHEST_METERS = 4e6; // plus loin, les noms se chevauchent

function toLabel([text, lon, lat], font, color) {
  return {
    position: Cartesian3.fromDegrees(lon, lat),
    label: {
      text, font,
      fillColor: Color.fromCssColorString(color),
      distanceDisplayCondition: new DistanceDisplayCondition(0, FARTHEST_METERS),
    },
  };
}

export function placeLabels() {
  return [
    ...COUNTRIES.map((place) => toLabel(place, '12px "B612"', "#93a3a8")),
    ...SEAS.map((place) => toLabel(place, 'italic 13px "B612"', "#5f8493")),
  ];
}
