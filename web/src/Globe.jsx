import {
  ArcType, BoundingSphere, Cartesian3, Cartographic, Color, EllipsoidTerrainProvider, GeoJsonDataSource, HeadingPitchRange, ImageryLayer,
  Math as CesiumMath, NearFarScalar, PolylineDashMaterialProperty, Rectangle,
  SceneMode, ScreenSpaceEventType, Viewer, WebMercatorProjection,
  WebMercatorTilingScheme,
} from "cesium";
import "cesium/Build/Cesium/Widgets/widgets.css";
import { useEffect, useRef } from "react";
import { basemapProvider } from "./basemap.js";
import { formatPosition } from "./format.js";
import { placeLabels } from "./places.js";
import { ALWAYS_ON_TOP_METERS, shipsLayer, targetIcon } from "./ships.js";

const CABLE_COLORS = {
  telecom: Color.fromCssColorString("#5fb0cc"),
  power: Color.fromCssColorString("#d8b648"),
  unknown: Color.fromCssColorString("#8b979b"),
  pipeline: Color.fromCssColorString("#cf7438"),
};

// Aucun câble plus au nord : la carte 2D s'arrête là.
const NORTH_LIMIT = 62;
// En 2D : le cadre à montrer (ouest, sud, est, nord).
const FLAT_VIEW = Rectangle.fromDegrees(9.3, 53.6, 29.2, NORTH_LIMIT);
const FLAT_FARTHEST_METERS = 3_000_000;
// En 3D : point visé, inclinaison (-90 = vue du dessus) et distance en mètres.
const GLOBE_VIEW = { lon: 20.5, lat: 57, pitch: -65, range: 5_000_000 };
const ALERT_PITCH = -60;
const ALERT_METERS = 60_000;
const CLICK_PIXELS = 14;
const MAX_PICKED = 10;
const NO_POSITION = "hors carte";

// Mêmes limites que le filtre des positions dans sentinelle/ais.py.
const ZONE = [9, 53, 31, 53, 31, NORTH_LIMIT, 9, NORTH_LIMIT, 9, 53];

function toDegrees(point) {
  const { longitude, latitude } = Cartographic.fromCartesian(point);
  return [CesiumMath.toDegrees(longitude), CesiumMath.toDegrees(latitude)];
}

function flyTo(viewer, { lon, lat, pitch, range }, duration) {
  viewer.camera.flyToBoundingSphere(new BoundingSphere(Cartesian3.fromDegrees(lon, lat)), {
    offset: new HeadingPitchRange(0, CesiumMath.toRadians(pitch), range),
    duration,
  });
}

function showAll(viewer) {
  if (viewer.scene.mode === SceneMode.SCENE2D) {
    const { camera, scene } = viewer;
    camera.setView({ destination: FLAT_VIEW });
    // Fenêtre étroite : la hauteur en trop montre le sud, pas le vide au nord.
    const north = scene.mapProjection.project(Cartographic.fromDegrees(0, NORTH_LIMIT)).y;
    camera.position.y = Math.min(camera.position.y, north - camera.frustum.top);
  } else {
    flyTo(viewer, GLOBE_VIEW, 0);
  }
}

function showShip(viewer, [lon, lat]) {
  if (viewer.scene.mode === SceneMode.SCENE2D) {
    viewer.camera.flyTo({ destination: Cartesian3.fromDegrees(lon, lat, ALERT_METERS), duration: 2 });
  } else {
    flyTo(viewer, { lon, lat, pitch: ALERT_PITCH, range: ALERT_METERS }, 2);
  }
}

function createViewer(container, flat) {
  const viewer = new Viewer(container, {
    sceneMode: flat ? SceneMode.SCENE2D : SceneMode.SCENE3D,
    // Sans cette projection, les pays du nord seraient étirés en largeur.
    mapProjection: new WebMercatorProjection(),
    baseLayer: new ImageryLayer(basemapProvider(flat)),
    // Même découpage que l'image : sinon le trait des côtes change d'épaisseur du nord au sud.
    ...(flat && { terrainProvider: new EllipsoidTerrainProvider({ tilingScheme: new WebMercatorTilingScheme() }) }),
    skyBox: false,
    // L'image n'est redessinée que si quelque chose change : économise la machine.
    requestRenderMode: true,
    animation: false, timeline: false, geocoder: false, homeButton: false, infoBox: false,
    baseLayerPicker: false, sceneModePicker: false, navigationHelpButton: false,
    fullscreenButton: false, selectionIndicator: false,
  });
  const { scene } = viewer;
  scene.backgroundColor = Color.fromCssColorString("#080c0e");
  scene.globe.baseColor = Color.fromCssColorString("#0d1417");
  scene.globe.showGroundAtmosphere = false;
  if (flat) {
    scene.screenSpaceCameraController.maximumZoomDistance = FLAT_FARTHEST_METERS;
    scene.globe.cartographicLimitRectangle = Rectangle.fromDegrees(-180, -85, 180, NORTH_LIMIT);
  } else {
    scene.skyAtmosphere.atmosphereLightIntensity = 12;
    // De loin, on devine les pays de l'autre côté ; de près, la sphère est opaque.
    scene.globe.translucency.enabled = true;
    scene.globe.translucency.frontFaceAlphaByDistance = new NearFarScalar(4e6, 1, 9e6, 0.82);
  }
  scene.postProcessStages.fxaa.enabled = true; // bords lissés
  viewer.useBrowserRecommendedResolution = false; // net sur les écrans haute densité
  return viewer;
}

async function addCables(viewer, cables) {
  // Sur le globe, on les plaque au sol : sinon, de près, ils passent en partie dessous.
  const clampToGround = viewer.scene.mode === SceneMode.SCENE3D;
  const source = await GeoJsonDataSource.load(cables, { clampToGround });
  for (const entity of source.entities.values) {
    entity.polyline.width = 1.8;
    entity.polyline.material = CABLE_COLORS[entity.properties.kind.getValue()];
  }
  if (!viewer.isDestroyed()) viewer.dataSources.add(source);
}

export default function Globe({ cables, alerts, selected, onSelect, view }) {
  const container = useRef(null);
  const cursor = useRef(null);
  const viewerRef = useRef(null);

  useEffect(() => {
    const viewer = createViewer(container.current, view.name === "flat");
    viewerRef.current = viewer;

    viewer.entities.add({
      polyline: {
        positions: Cartesian3.fromDegreesArray(ZONE),
        arcType: ArcType.RHUMB, // suit les parallèles, comme le filtre
        clampToGround: true,
        width: 1.5,
        material: new PolylineDashMaterialProperty({ color: Color.WHITE.withAlpha(0.55), dashLength: 14 }),
      },
    });

    addCables(viewer, cables);

    placeLabels().forEach((label) => viewer.entities.add(label));
    viewer.dataSources.add(shipsLayer(alerts));
    viewer.screenSpaceEventHandler.setInputAction((click) => {
      // Zone de clic plus large que le point, sinon il serait difficile à viser.
      // On regarde aussi sous le premier objet : un câble peut cacher le navire.
      const ids = viewer.scene.drillPick(click.position, MAX_PICKED, CLICK_PIXELS, CLICK_PIXELS)
        .map((picked) => picked.id?.id);
      const alert = alerts.features.find((a) => ids.includes(String(a.properties.id)));
      if (alert) onSelect(alert);
    }, ScreenSpaceEventType.LEFT_CLICK);
    viewer.screenSpaceEventHandler.setInputAction(({ endPosition }) => {
      const point = viewer.camera.pickEllipsoid(endPosition);
      // Écrit directement dans la page : redessiner tout React à chaque mouvement serait lent.
      cursor.current.textContent = point ? formatPosition(toDegrees(point)) : NO_POSITION;
    }, ScreenSpaceEventType.MOUSE_MOVE);

    return () => viewer.destroy();
  }, [cables, alerts, onSelect, view.name]);

  useEffect(() => {
    const viewer = viewerRef.current;
    if (!selected) {
      showAll(viewer);
      return undefined;
    }
    const [lon, lat] = selected.geometry.coordinates;
    showShip(viewer, [lon, lat]);
    const target = viewer.entities.add({
      position: Cartesian3.fromDegrees(lon, lat),
      billboard: { image: targetIcon(), scale: 0.4, disableDepthTestDistance: ALWAYS_ON_TOP_METERS },
    });
    return () => !viewer.isDestroyed() && viewer.entities.remove(target);
  }, [selected, view]);

  return (
    <div id="map">
      <div id="globe" ref={container} />
      <p className="cursor">Curseur <output ref={cursor}>{NO_POSITION}</output></p>
    </div>
  );
}
