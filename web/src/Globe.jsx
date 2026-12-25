import {
  ArcType, BoundingSphere, Cartesian3, Color, DistanceDisplayCondition, GeoJsonDataSource,
  HeadingPitchRange, Math as CesiumMath, NearFarScalar, PolylineGlowMaterialProperty,
  ScreenSpaceEventType, Viewer,
} from "cesium";
import "cesium/Build/Cesium/Widgets/widgets.css";
import { useEffect, useRef } from "react";
import { borderLines, dotsLayer, gridLines, landLayer } from "./hologram.js";

const CABLE_COLORS = {
  telecom: Color.fromCssColorString("#ff7ae0"),
  power: Color.fromCssColorString("#ffe14d"),
  pipeline: Color.fromCssColorString("#ff9d3c"),
};
const ALERT_COLOR = Color.fromCssColorString("#ff2f45");

// Point visé, inclinaison de la caméra (-90 = vue du dessus) et distance en mètres.
const VIEWS = {
  planet: { lon: 15, lat: 38, pitch: -90, range: 13_500_000 },
  baltic: { lon: 20.5, lat: 59, pitch: -48, range: 2_400_000 },
};
const ALERT_VIEW = { pitch: -60, range: 260_000 };

// Mêmes limites que le filtre des positions dans sentinelle/ais.py.
const ZONE = [9, 53, 31, 53, 31, 66, 9, 66, 9, 53];

// Hauteur du faisceau d'une alerte à 100 % de risque.
const BEAM_METERS = 600_000;

// En dessous de cette altitude, la trame de points des continents serait floue.
const DOTS_MIN_ALTITUDE = 1_200_000;

function flyTo(viewer, { lon, lat, pitch, range }, duration) {
  viewer.camera.flyToBoundingSphere(new BoundingSphere(Cartesian3.fromDegrees(lon, lat)), {
    offset: new HeadingPitchRange(0, CesiumMath.toRadians(pitch), range),
    duration,
  });
}

function createViewer(container) {
  const viewer = new Viewer(container, {
    baseLayer: landLayer(),
    skyBox: false,
    // L'image n'est redessinée que si quelque chose change : économise la machine.
    requestRenderMode: true,
    animation: false, timeline: false, geocoder: false, homeButton: false, infoBox: false,
    baseLayerPicker: false, sceneModePicker: false, navigationHelpButton: false,
    fullscreenButton: false, selectionIndicator: false,
  });
  const dots = dotsLayer();
  viewer.imageryLayers.add(dots);
  viewer.camera.percentageChanged = 0.1;
  viewer.camera.changed.addEventListener(() => {
    dots.show = viewer.camera.positionCartographic.height > DOTS_MIN_ALTITUDE;
  });
  const { scene } = viewer;
  scene.backgroundColor = Color.fromCssColorString("#01060b");
  scene.globe.baseColor = Color.fromCssColorString("#041a2b");
  scene.globe.showGroundAtmosphere = false;
  scene.skyAtmosphere.atmosphereLightIntensity = 90; // halo plus lumineux
  // De loin, on devine les pays de l'autre côté ; de près, la sphère est opaque.
  scene.globe.translucency.enabled = true;
  scene.globe.translucency.frontFaceAlphaByDistance = new NearFarScalar(4e6, 1, 9e6, 0.82);
  scene.postProcessStages.fxaa.enabled = true; // bords lissés
  viewer.useBrowserRecommendedResolution = false; // net sur les écrans haute densité
  return viewer;
}

export default function Globe({ cables, alerts, selected, onSelect, view }) {
  const container = useRef(null);
  const viewerRef = useRef(null);

  useEffect(() => {
    const viewer = createViewer(container.current);
    viewerRef.current = viewer;
    flyTo(viewer, VIEWS.planet, 0);
    const show = (source) => !viewer.isDestroyed() && viewer.dataSources.add(source);

    borderLines().then(show);
    gridLines().forEach((line) => viewer.entities.add(line));
    viewer.entities.add({
      polyline: {
        positions: Cartesian3.fromDegreesArray(ZONE),
        arcType: ArcType.RHUMB, // suit les parallèles, comme le filtre
        width: 2,
        material: Color.WHITE,
      },
    });

    GeoJsonDataSource.load(cables).then((source) => {
      for (const entity of source.entities.values) {
        entity.polyline.width = 2.5;
        entity.polyline.material = CABLE_COLORS[entity.properties.kind.getValue()];
      }
      show(source);
    });

    for (const alert of alerts.features) {
      const [lon, lat] = alert.geometry.coordinates;
      const { id, score } = alert.properties;
      viewer.entities.add({
        id: `alert-${id}`,
        position: Cartesian3.fromDegrees(lon, lat),
        point: {
          pixelSize: 9, color: ALERT_COLOR, outlineColor: Color.WHITE, outlineWidth: 1.5,
          disableDepthTestDistance: 4e6, // de près, le sol ne coupe pas le point en deux
        },
        polyline: {
          positions: Cartesian3.fromDegreesArrayHeights([lon, lat, 0, lon, lat, score * BEAM_METERS]),
          arcType: ArcType.NONE,
          width: 9,
          distanceDisplayCondition: new DistanceDisplayCondition(1_000_000), // gênant de près
          material: new PolylineGlowMaterialProperty({ color: ALERT_COLOR, glowPower: 0.25, taperPower: 0.6 }),
        },
      });
    }
    viewer.screenSpaceEventHandler.setInputAction((click) => {
      const id = viewer.scene.pick(click.position)?.id?.id;
      const alert = alerts.features.find((a) => `alert-${a.properties.id}` === id);
      if (alert) onSelect(alert);
    }, ScreenSpaceEventType.LEFT_CLICK);

    return () => viewer.destroy();
  }, [cables, alerts, onSelect]);

  useEffect(() => {
    const [lon, lat] = selected?.geometry.coordinates ?? [];
    flyTo(viewerRef.current, selected ? { lon, lat, ...ALERT_VIEW } : VIEWS[view], 2);
  }, [selected, view]);

  return <div id="globe" ref={container} />;
}
