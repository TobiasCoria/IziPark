import MapView, {
  Marker,
  Polyline,
  PROVIDER_GOOGLE,
  type Camera,
  type LatLng,
  type PoiClickEvent,
  type Region,
} from "react-native-maps";
import type { MapsRouteRequest, MapsRouteResponse } from "@izipark/contracts";
import Constants from "expo-constants";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Platform, Pressable, StyleSheet, View } from "react-native";

import { AppIcon, AppText, useReducedMotion } from "../components";
import type { Destination, ParkingOption } from "./fixtures";
import { colors, radii, spacing } from "../theme";
import { darkColors } from "../theme/tokens";
import { useAppExperience } from "../navigation/AppExperience";

const FIT_PADDING = { top: 52, right: 64, bottom: 54, left: 36 };

interface ParkingResultsMapProps {
  destination?: Destination;
  destinationIsCurrentLocation?: boolean;
  voiceCommand?: { id: number; action: "recenter" | "zoom_in" | "zoom_out" } | null;
  options: readonly ParkingOption[];
  focusOptionId?: string | null;
  onOpenOption: (optionId: string, option?: ParkingOption) => void;
  userLocation?: { latitude: number; longitude: number } | null;
  height?: number;
  fullBleed?: boolean;
  controlTopInset?: number;
  selectedCardBottomInset?: number;
  onSelectPoint?: (optionId: string | null) => void;
  onSelectGooglePlace?: (place: {
    placeId: string;
    name: string;
    location: LatLng;
  }) => void;
  onOpenResults?: () => void;
  resultsCount?: number;
  onOpenMenu?: () => void;
  onRouteInfoChange?: (info: MapRouteInfo | null) => void;
  navigationActive?: boolean;
  onNavigationActiveChange?: (active: boolean) => void;
}

interface SelectedPoint {
  title: string;
  category: string;
  address: string;
  note: string;
  distanceMeters?: number;
  distanceLabel?: string;
  ratingSummary?: { average?: number; count: number };
  showRating?: boolean;
  optionId?: string;
  locationAction?: { label: string; onPress: () => void };
}

type Coordinate = [longitude: number, latitude: number];
type RouteStatus = "idle" | "loading" | "ready" | "unavailable";
export interface MapRouteInfo {
  status: RouteStatus;
  summary: string | null;
  error: string | null;
  destinationId?: string;
  destinationName?: string;
  searchDestinationName?: string;
  searchIsCurrentLocation?: boolean;
  distanceMeters?: number | null;
  remainingDistanceMeters?: number | null;
  remainingDurationSeconds?: number | null;
  isNavigating?: boolean;
  arrived?: boolean;
  staticDurationSeconds?: number | null;
  trafficDelaySeconds?: number | null;
}

const apiUrl = process.env.EXPO_PUBLIC_IZIPARK_API_URL?.trim().replace(
  /\/$/,
  "",
);
const googleMapsConfigured = Boolean(
  Constants.expoConfig?.extra?.googleMapsConfigured,
);

export const ParkingResultsMap = memo(function ParkingResultsMap({
  destination,
  destinationIsCurrentLocation = false,
  voiceCommand = null,
  options,
  focusOptionId = null,
  onOpenOption,
  userLocation = null,
  height = 320,
  fullBleed = false,
  controlTopInset = 72,
  selectedCardBottomInset = 300,
  onSelectPoint,
  onSelectGooglePlace,
  onOpenResults,
  resultsCount = 0,
  onOpenMenu,
  onRouteInfoChange,
  navigationActive = false,
  onNavigationActiveChange,
}: ParkingResultsMapProps) {
  const { darkMode, deviceLocationMessage, requestDeviceLocation } =
    useAppExperience();
  const reduceMotion = useReducedMotion();
  const mappedOptions = options.filter((option) => !option.locationApproximate);
  const points = [
    ...(destination ? [destination] : []),
    ...mappedOptions,
    ...(userLocation ? [userLocation] : []),
  ];
  const initialCenter = destination ??
    userLocation ?? {
      latitude: -32.9478125,
      longitude: -60.6303125,
    };
  const initialZoom = destination
    ? getZoom(points)
    : userLocation
      ? 15
      : mappedOptions.length > 1
        ? getZoom(mappedOptions)
        : 13;
  const mapRef = useRef<MapView>(null);
  const latestUserLocationRef = useRef(userLocation);
  latestUserLocationRef.current = userLocation;
  const mapReadyRef = useRef(false);
  const [mapReady, setMapReady] = useState(false);
  const initialLocationCenteredRef = useRef(false);
  const previousDestinationRef = useRef<string | null>(null);
  const optionsRef = useRef(mappedOptions);
  optionsRef.current = mappedOptions;
  const [mapZoom, setMapZoom] = useState(initialZoom);
  const [selectedPoint, setSelectedPoint] = useState<SelectedPoint | null>(
    null,
  );
  const [routeStatus, setRouteStatus] = useState<RouteStatus>("idle");
  const [routeRefreshVersion, setRouteRefreshVersion] = useState(0);
  const [recenterWhenLocated, setRecenterWhenLocated] = useState(false);
  const [routeCoordinates, setRouteCoordinates] = useState<Coordinate[] | null>(
    null,
  );
  const [walkRouteCoordinates, setWalkRouteCoordinates] = useState<
    Coordinate[] | null
  >(null);
  const [routeSummary, setRouteSummary] = useState<string | null>(null);
  const [routeDistanceMeters, setRouteDistanceMeters] = useState<number | null>(null);
  const [routeDurationSeconds, setRouteDurationSeconds] = useState<number | null>(null);
  const [routeErrorMessage, setRouteErrorMessage] = useState<string | null>(
    null,
  );
  const [routeStaticDurationSeconds, setRouteStaticDurationSeconds] = useState<
    number | null
  >(null);
  const [routeTrafficDelaySeconds, setRouteTrafficDelaySeconds] = useState<
    number | null
  >(null);
  const [navigationCameraActive, setNavigationCameraActive] = useState(false);
  const arrivedTargetRef = useRef<string | null>(null);
  const arrivalSamplesRef = useRef(0);
  const arrivalResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const routeDismissedRef = useRef(false);
  const previousNavigationActiveRef = useRef(navigationActive);
  const lastFollowCameraAtRef = useRef(0);
  const lastRerouteAtRef = useRef(0);
  const activeFocusOptionId = focusOptionId ?? selectedPoint?.optionId ?? null;
  const activeFocusOption = mappedOptions.find(
    ({ id }) => id === activeFocusOptionId,
  );
  const routeTarget = activeFocusOption ?? destination;
  const routeHasArrived = Boolean(
    routeTarget && arrivedTargetRef.current === routeTarget.id,
  );
  const routeProgress = useMemo(() => {
    if (!navigationActive || !routeCoordinates?.length || !userLocation) return null;
    const progress = getRouteProgressMeters(userLocation, routeCoordinates);
    if (!progress || routeDistanceMeters == null) return progress;
    return {
      ...progress,
      remainingDistanceMeters:
        routeDistanceMeters * progress.remainingFraction,
    };
  }, [
    routeCoordinates,
    routeDistanceMeters,
    navigationActive,
    userLocation?.latitude,
    userLocation?.longitude,
  ]);

  const clearRouteFromMap = useCallback(
    (center: { latitude: number; longitude: number } | null) => {
      routeDismissedRef.current = true;
      if (arrivalResetTimerRef.current) {
        clearTimeout(arrivalResetTimerRef.current);
        arrivalResetTimerRef.current = null;
      }
      setNavigationCameraActive(false);
      setRouteCoordinates(null);
      setWalkRouteCoordinates(null);
      setRouteSummary(null);
      setRouteDistanceMeters(null);
      setRouteDurationSeconds(null);
      setRouteStaticDurationSeconds(null);
      setRouteTrafficDelaySeconds(null);
      setRouteErrorMessage(null);
      setRouteStatus("idle");
      setSelectedPoint(null);
      onSelectPoint?.(null);
      onRouteInfoChange?.(null);
      if (center) {
        mapRef.current?.animateCamera(
          { center: toLatLng(center), zoom: 15.5, pitch: 0, heading: 0 },
          { duration: reduceMotion ? 0 : 420 },
        );
      }
    },
    [onRouteInfoChange, onSelectPoint, reduceMotion],
  );

  useEffect(
    () => () => {
      if (arrivalResetTimerRef.current)
        clearTimeout(arrivalResetTimerRef.current);
    },
    [],
  );

  useEffect(() => {
    if (routeDismissedRef.current) {
      onRouteInfoChange?.(null);
      return;
    }
    const arrived = Boolean(
      routeTarget && arrivedTargetRef.current === routeTarget.id,
    );
    onRouteInfoChange?.(
      routeTarget
        ? {
            status: routeStatus,
            summary: routeSummary,
            error: routeErrorMessage,
            destinationId: routeTarget.id,
            destinationName:
              "title" in routeTarget ? routeTarget.title : routeTarget.name,
            searchDestinationName: destination?.name,
            searchIsCurrentLocation: destinationIsCurrentLocation,
            distanceMeters: routeDistanceMeters,
            remainingDistanceMeters:
              routeStatus === "ready"
                ? (routeProgress?.remainingDistanceMeters ?? routeDistanceMeters)
                : null,
            remainingDurationSeconds:
              routeStatus === "ready" &&
              routeProgress?.remainingDistanceMeters != null &&
              routeDistanceMeters
                ? Math.round(
                    (routeDurationSeconds ?? 0) *
                      Math.min(1, routeProgress.remainingDistanceMeters / routeDistanceMeters),
                  )
                : routeDurationSeconds,
            isNavigating: navigationActive && !arrived,
            arrived,
            staticDurationSeconds: routeStaticDurationSeconds,
            trafficDelaySeconds: routeTrafficDelaySeconds,
          }
        : null,
    );
  }, [
    onRouteInfoChange,
    routeErrorMessage,
    routeDistanceMeters,
    routeDurationSeconds,
    routeProgress,
    routeStaticDurationSeconds,
    routeStatus,
    routeSummary,
    routeTarget,
    routeTrafficDelaySeconds,
    navigationActive,
    destination?.name,
    destinationIsCurrentLocation,
  ]);

  useEffect(() => {
    arrivedTargetRef.current = null;
    arrivalSamplesRef.current = 0;
    if (arrivalResetTimerRef.current) {
      clearTimeout(arrivalResetTimerRef.current);
      arrivalResetTimerRef.current = null;
    }
  }, [routeTarget?.id]);

  useEffect(() => {
    if (
      !navigationActive ||
      routeStatus !== "ready" ||
      !routeTarget ||
      !userLocation ||
      !routeProgress
    ) {
      arrivalSamplesRef.current = 0;
      return;
    }
    const distanceToDestination = distanceBetween(userLocation, routeTarget);
    if (
      routeProgress.remainingDistanceMeters <= 40 &&
      distanceToDestination <= 45
    ) {
      arrivalSamplesRef.current += 1;
      if (
        arrivalSamplesRef.current >= 2 &&
        arrivedTargetRef.current !== routeTarget.id
      ) {
        arrivedTargetRef.current = routeTarget.id;
        onNavigationActiveChange?.(false);
        setNavigationCameraActive(false);
        arrivalResetTimerRef.current = setTimeout(() => {
          arrivalResetTimerRef.current = null;
          clearRouteFromMap(routeTarget);
        }, 4000);
      }
    } else {
      arrivalSamplesRef.current = 0;
    }
  }, [
    navigationActive,
    onNavigationActiveChange,
    routeProgress,
    routeStatus,
    routeTarget,
    userLocation,
    clearRouteFromMap,
  ]);

  useEffect(() => {
    const wasNavigating = previousNavigationActiveRef.current;
    previousNavigationActiveRef.current = navigationActive;
    if (
      wasNavigating &&
      !navigationActive &&
      (!routeTarget || arrivedTargetRef.current !== routeTarget.id)
    ) {
      clearRouteFromMap(latestUserLocationRef.current ?? routeTarget ?? null);
      return;
    }
    if (!navigationCameraActive || !navigationActive || !userLocation) return;
    const now = Date.now();
    if (now - lastFollowCameraAtRef.current < 4_500) return;
    lastFollowCameraAtRef.current = now;
    const heading =
      routeProgress && routeCoordinates?.length
        ? getRouteHeadingAtProgress(routeCoordinates, routeProgress.progressMeters)
        : routeTarget
          ? getBearing(userLocation, routeTarget)
          : 0;
    const cameraCenter = getPointAhead(userLocation, heading, 90);
    mapRef.current?.animateCamera(
      {
        center: cameraCenter,
        zoom: Math.max(17, mapZoom),
        pitch: 55,
        heading,
      },
      { duration: reduceMotion ? 0 : 420 },
    );
  }, [
    clearRouteFromMap,
    mapZoom,
    navigationActive,
    navigationCameraActive,
    reduceMotion,
    routeCoordinates,
    routeProgress,
    routeTarget,
    userLocation?.latitude,
    userLocation?.longitude,
  ]);

  useEffect(() => {
    const nextKey = destination
      ? `${destination.latitude.toFixed(6)}:${destination.longitude.toFixed(6)}`
      : null;
    if (previousDestinationRef.current === nextKey) return;
    previousDestinationRef.current = nextKey;
    routeDismissedRef.current = false;
    setSelectedPoint(null);
    if (destination) {
      mapRef.current?.animateCamera(
        { center: toLatLng(destination), zoom: 15.5 },
        { duration: 420 },
      );
    }
  }, [destination?.latitude, destination?.longitude]);

  useEffect(() => {
    if (!focusOptionId) return;
    const option = optionsRef.current.find(
      (candidate) => candidate.id === focusOptionId,
    );
    if (!option || option.locationApproximate) return;
    const category =
      option.kind === "street_recommendation"
        ? "Referencia"
        : option.osmElement
          ? "Referencia"
          : option.dataSource === "host"
            ? "Anfitrión · demo"
            : option.dataSource === "catalog"
              ? "Catálogo Izipark"
              : option.dataSource === "google_places"
                ? "Google Maps"
                : option.dataSource === "verified_catalog"
                  ? "Izipark · anfitrión"
                  : "Dato ficticio";
    setSelectedPoint({
      title: option.title,
      category,
      address: option.address,
      note: option.osmElement
        ? "Disponibilidad sin confirmar"
        : option.availabilityReport
          ? option.availabilityReport.fresh
            ? "Reporte reciente · sin verificar"
            : "Reporte vencido"
          : option.dataSource === "host"
            ? "Plazas sin verificar"
            : option.dataSource === "catalog"
              ? "Referencia informativa"
              : option.dataSource === "google_places"
                ? "Disponibilidad sin confirmar"
                : option.dataSource === "verified_catalog"
                  ? "Plazas sin verificar"
                  : "Ejemplo · no reservable",
      distanceMeters: destination
        ? option.destinationDistanceMeters
        : userLocation
          ? distanceBetween(userLocation, option)
          : undefined,
      distanceLabel:
        option.distanceSource === "walking_route" ? "a pie" : "en línea recta",
      ratingSummary: option.ratingSummary,
      showRating: option.kind !== "street_recommendation",
      optionId: option.id,
    });
    const nearbyOptions = optionsRef.current.filter(
      (candidate) => distanceBetween(option, candidate) <= 1200,
    );
    const zoom = nearbyOptions.length > 1 ? 16 : 16.5;
    mapRef.current?.animateCamera(
      {
        center: toLatLng(option),
        zoom,
      },
      { duration: 520 },
    );
  }, [
    activeFocusOption?.latitude,
    activeFocusOption?.longitude,
    destination?.latitude,
    destination?.longitude,
    focusOptionId,
  ]);

  useEffect(() => {
    if (!selectedPoint?.optionId || destination || !userLocation) return;
    const option = optionsRef.current.find(
      (candidate) => candidate.id === selectedPoint.optionId,
    );
    if (!option) return;
    const distanceMeters = distanceBetween(userLocation, option);
    setSelectedPoint((current) =>
      current?.optionId === option.id &&
      (current.distanceMeters == null ||
        Math.abs(current.distanceMeters - distanceMeters) >= 25)
        ? {
            ...current,
            distanceMeters,
            distanceLabel:
              option.distanceSource === "walking_route"
                ? "a pie"
                : "en línea recta",
          }
        : current,
    );
  }, [
    destination,
    selectedPoint?.optionId,
    userLocation?.latitude,
    userLocation?.longitude,
  ]);

  useEffect(() => {
    if (!recenterWhenLocated || !userLocation) return;
    mapRef.current?.animateCamera(
      { center: toLatLng(userLocation), zoom: 15.5 },
      { duration: reduceMotion ? 0 : 320 },
    );
    setRecenterWhenLocated(false);
  }, [recenterWhenLocated, reduceMotion, userLocation]);

  useEffect(() => {
    if (
      !mapReadyRef.current ||
      !userLocation ||
      destination ||
      focusOptionId ||
      initialLocationCenteredRef.current
    ) {
      return;
    }
    mapRef.current?.animateCamera(
      { center: toLatLng(userLocation), zoom: 15.5 },
      { duration: reduceMotion ? 0 : 420 },
    );
    initialLocationCenteredRef.current = true;
  }, [destination, focusOptionId, reduceMotion, userLocation]);

  useEffect(() => {
    if (routeDismissedRef.current) return;
    const routeOrigin = latestUserLocationRef.current;
    if (!routeTarget || !routeOrigin) {
      setRouteCoordinates(null);
      setWalkRouteCoordinates(null);
      setRouteSummary(null);
      setRouteDistanceMeters(null);
      setRouteDurationSeconds(null);
      setRouteErrorMessage(null);
      setRouteStaticDurationSeconds(null);
      setRouteTrafficDelaySeconds(null);
      setRouteStatus("idle");
      return;
    }

    const controller = new AbortController();
    const origin = toLatLng(routeOrigin);
    const target = toLatLng(routeTarget);
    setRouteCoordinates(null);
    setWalkRouteCoordinates(null);
    setRouteSummary(null);
    setRouteDistanceMeters(null);
    setRouteDurationSeconds(null);
    setRouteErrorMessage(null);
    setRouteStaticDurationSeconds(null);
    setRouteTrafficDelaySeconds(null);
    setRouteStatus("loading");

    void Promise.all([
      fetchGoogleRoute(origin, target, "DRIVE", controller.signal),
      activeFocusOption && destination && !destinationIsCurrentLocation
        ? fetchGoogleRoute(
            toLatLng(activeFocusOption),
            toLatLng(destination),
            "WALK",
            controller.signal,
          ).catch(() => null)
        : Promise.resolve(null),
    ])
      .then(([driving, walking]) => {
        if (controller.signal.aborted || routeDismissedRef.current) return;
        setRouteCoordinates(driving.coordinates.map(toCoordinate));
        setWalkRouteCoordinates(walking?.coordinates.map(toCoordinate) ?? null);
        setRouteDistanceMeters(driving.distanceMeters);
        setRouteDurationSeconds(driving.durationSeconds);
        const drivingLabel = driving.trafficAware
          ? "En auto · tránsito actual"
          : "En auto";
        setRouteSummary(
          walking
            ? `${drivingLabel} ${formatDistance(driving.distanceMeters)} · ${formatDuration(driving.durationSeconds)} / a pie ${formatDistance(walking.distanceMeters)} · ${formatDuration(walking.durationSeconds)}`
            : `${drivingLabel} ${formatDistance(driving.distanceMeters)} · ${formatDuration(driving.durationSeconds)}${activeFocusOption && destination && !destinationIsCurrentLocation ? " / tramo a pie sin ruta" : ""}`,
        );
        setRouteStaticDurationSeconds(driving.staticDurationSeconds ?? null);
        setRouteTrafficDelaySeconds(driving.trafficDelaySeconds ?? null);
        setRouteStatus("ready");
        setRouteErrorMessage(null);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted || routeDismissedRef.current) return;
        setRouteCoordinates(null);
        setRouteStaticDurationSeconds(null);
        setRouteTrafficDelaySeconds(null);
        setRouteErrorMessage(
          error instanceof Error
            ? error.message
              : "Google Maps no pudo devolver el recorrido. Volvé a tocar Ir para intentar de nuevo.",
        );
        setRouteStatus("unavailable");
      });

    return () => controller.abort();
  }, [
    activeFocusOption?.latitude,
    activeFocusOption?.longitude,
    destination?.latitude,
    destination?.longitude,
    destinationIsCurrentLocation,
    routeRefreshVersion,
    routeTarget?.latitude,
    routeTarget?.longitude,
    Boolean(userLocation),
  ]);

  useEffect(() => {
    if (
      !mapReady ||
      navigationActive ||
      routeStatus !== "ready" ||
      !routeTarget ||
      !routeCoordinates?.length
    ) {
      return;
    }

    const edgePadding = fullBleed
      ? {
          top: Math.max(FIT_PADDING.top, controlTopInset + 24),
          right: FIT_PADDING.right,
          bottom: Math.max(FIT_PADDING.bottom, selectedCardBottomInset + 48),
          left: FIT_PADDING.left,
        }
      : FIT_PADDING;

    mapRef.current?.fitToCoordinates(
      routeCoordinates.map(coordinateToLatLng),
      {
        edgePadding,
        animated: !reduceMotion,
      },
    );
  }, [
    controlTopInset,
    fullBleed,
    mapReady,
    navigationActive,
    reduceMotion,
    routeCoordinates,
    routeStatus,
    routeTarget?.latitude,
    routeTarget?.longitude,
    selectedCardBottomInset,
  ]);

  useEffect(() => {
    if (
      !navigationActive ||
      !userLocation ||
      !routeCoordinates?.length ||
      !routeTarget
    ) {
      return;
    }
    const offRouteMeters = getDistanceToRouteMeters(userLocation, routeCoordinates);
    if (offRouteMeters < 90) return;
    const now = Date.now();
    if (now - lastRerouteAtRef.current < 20_000) return;
    lastRerouteAtRef.current = now;
    setRouteRefreshVersion((version) => version + 1);
  }, [
    navigationActive,
    routeCoordinates,
    routeTarget?.id,
    userLocation?.latitude,
    userLocation?.longitude,
  ]);

  const zoomBy = (amount: number) => {
    void mapRef.current?.getCamera().then((camera: Camera) => {
      const nextZoom = Math.min(
        20,
        Math.max(3, (camera.zoom ?? mapZoom) + amount),
      );
      setMapZoom(nextZoom);
      mapRef.current?.animateCamera({ zoom: nextZoom }, { duration: 220 });
    });
  };

  const startNavigation = () => {
    routeDismissedRef.current = false;
    arrivedTargetRef.current = null;
    arrivalSamplesRef.current = 0;
    setNavigationCameraActive(false);
    onNavigationActiveChange?.(true);
    if (userLocation) {
      setRouteRefreshVersion((version) => version + 1);
      void requestDeviceLocation();
      return;
    }
    void requestDeviceLocation().then((location) => {
      if (!location) {
        onNavigationActiveChange?.(false);
        return;
      }
      setRouteRefreshVersion((version) => version + 1);
    });
  };

  const centerNavigationView = async () => {
    const location = userLocation ?? (await requestDeviceLocation());
    if (!location) return;
    routeDismissedRef.current = false;
    lastFollowCameraAtRef.current = 0;
    setNavigationCameraActive(true);
  };

  const recenterOnUser = async () => {
    if (userLocation) {
      mapRef.current?.animateCamera(
        { center: toLatLng(userLocation), zoom: 15.5 },
        { duration: reduceMotion ? 0 : 320 },
      );
    }
    setRecenterWhenLocated(true);
    const located = await requestDeviceLocation();
    if (!located) setRecenterWhenLocated(false);
  };

  useEffect(() => {
    if (!voiceCommand) return;
    if (voiceCommand.action === "recenter") void recenterOnUser();
    else zoomBy(voiceCommand.action === "zoom_in" ? 1 : -1);
    // The command id lets the same action be issued more than once.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voiceCommand?.id]);

  const selectPoint = (
    point: SelectedPoint,
    longitude: number,
    latitude: number,
  ) => {
    routeDismissedRef.current = false;
    setSelectedPoint(point);
    onSelectPoint?.(point.optionId ?? null);
    mapRef.current?.animateCamera(
      { center: { latitude, longitude }, zoom: point.optionId ? 16 : 15.5 },
      { duration: 420 },
    );
  };

  return (
    <View style={[styles.container, fullBleed && styles.fullBleedContainer]}>
      <View
        collapsable={false}
        style={[
          styles.mapFrame,
          fullBleed ? styles.fullBleedFrame : { height },
        ]}
      >
        <MapView
          ref={mapRef}
          provider={
            Platform.OS === "android" ||
            Constants.expoConfig?.extra?.googleMapsIosConfigured
              ? PROVIDER_GOOGLE
              : undefined
          }
          initialRegion={makeRegion(initialCenter, initialZoom)}
          onRegionChangeComplete={(region: Region) =>
            setMapZoom(zoomFromRegion(region))
          }
          onPoiClick={(event: PoiClickEvent) => {
            const { placeId, name, coordinate } = event.nativeEvent;
            if (!placeId || !name) return;
            mapRef.current?.animateCamera(
              { center: coordinate, zoom: 15.5 },
              { duration: 320 },
            );
            onSelectGooglePlace?.({ placeId, name, location: coordinate });
          }}
          onMapReady={() => {
            mapReadyRef.current = true;
            setMapReady(true);
            if (destination && points.length > 1) {
              mapRef.current?.fitToCoordinates(points.map(toLatLng), {
                edgePadding: FIT_PADDING,
                animated: false,
              });
            } else if (userLocation && !initialLocationCenteredRef.current) {
              mapRef.current?.animateCamera(
                { center: toLatLng(userLocation), zoom: 15.5 },
                { duration: 0 },
              );
              initialLocationCenteredRef.current = true;
            }
          }}
          showsCompass
          toolbarEnabled={false}
          minZoomLevel={10}
          maxZoomLevel={20}
          style={[styles.map, fullBleed && styles.fullBleedMap]}
        >
          {routeStatus === "ready" && routeCoordinates?.length ? (
            <Polyline
              coordinates={routeCoordinates.map(coordinateToLatLng)}
              strokeColor={darkMode ? darkColors.mapRoute : colors.mapRoute}
              strokeWidth={6}
              lineCap="round"
              lineJoin="round"
            />
          ) : null}
          {walkRouteCoordinates?.length ? (
            <Polyline
              coordinates={walkRouteCoordinates.map(coordinateToLatLng)}
              strokeColor={darkMode ? darkColors.mapRouteSecondary : colors.mapRouteSecondary}
              strokeWidth={4}
              lineDashPattern={[8, 6]}
              lineCap="round"
              lineJoin="round"
            />
          ) : null}
          {destination && !destinationIsCurrentLocation ? (
            <Marker
              coordinate={toLatLng(destination)}
              identifier="destination"
              anchor={{ x: 0.5, y: 1 }}
              onPress={() =>
                selectPoint(
                  {
                    title: destination.name,
                    category: "Destino de búsqueda",
                    address: destination.area,
                    note: "Punto de referencia para ubicar los estacionamientos.",
                  },
                  destination.longitude,
                  destination.latitude,
                )
              }
            >
              <View style={styles.destinationMarkerWrap}>
                <View style={styles.destinationLabel}>
                  <AppText
                    color="onPrimary"
                    variant="caption"
                    style={styles.destinationLabelText}
                  >
                    DESTINO
                  </AppText>
                </View>
                <View
                  style={[
                    styles.destinationMarkerHalo,
                    selectedPoint?.category === "Destino de búsqueda" &&
                      styles.selectedDestinationMarker,
                  ]}
                >
                  <View style={styles.destinationMarkerCore} />
                </View>
              </View>
            </Marker>
          ) : null}
          {userLocation ? (
            <Marker
              identifier="user-location"
              coordinate={toLatLng(userLocation)}
              anchor={{ x: 0.5, y: 0.5 }}
              zIndex={20}
              onPress={() =>
                selectPoint(
                  {
                    title: "Tu ubicación actual",
                    category: "Punto de partida",
                    address: "Ubicación del dispositivo en el mapa",
                    note: "Desde acá se mide la distancia y se calcula la ruta al destino que elijas.",
                  },
                  userLocation.longitude,
                  userLocation.latitude,
                )
              }
            >
              <View style={styles.userMarkerHalo}>
                <View style={styles.userMarkerCore}>
                  <AppIcon name="locate" size={15} color={colors.onPrimary} />
                </View>
              </View>
            </Marker>
          ) : null}
          {mappedOptions.map((option) => {
            const highlightNearby = Boolean(
              activeFocusOption &&
              activeFocusOption.id !== option.id &&
              option.kind !== "street_recommendation" &&
              distanceBetween(activeFocusOption, option) <= 1200,
            );
            return (
              <Marker
                key={option.id}
                identifier={option.id}
                coordinate={toLatLng(option)}
                anchor={{ x: 0.5, y: 1 }}
                onPress={() =>
                  selectPoint(
                    {
                      title: option.title,
                      category:
                        option.kind === "street_recommendation"
                          ? "Referencia"
                          : option.osmElement
                            ? "Referencia"
                            : option.dataSource === "host"
                              ? "Anfitrión · demo"
                              : option.dataSource === "catalog"
                                ? "Catálogo Izipark"
                                : option.dataSource === "google_places"
                                  ? "Google Maps"
                                  : option.dataSource === "verified_catalog"
                                    ? "Izipark · anfitrión"
                                    : "Dato ficticio",
                      address: option.address,
                      note: option.osmElement
                        ? "Disponibilidad sin confirmar"
                        : option.availabilityReport
                          ? option.availabilityReport.fresh
                            ? "Reporte reciente · sin verificar"
                            : "Reporte vencido"
                          : option.dataSource === "host"
                            ? "Plazas sin verificar"
                            : option.dataSource === "catalog"
                              ? "Referencia informativa"
                              : option.dataSource === "google_places"
                                ? "Disponibilidad sin confirmar"
                                : option.dataSource === "verified_catalog"
                                  ? "Plazas sin verificar"
                                  : "Ejemplo · no reservable",
                      distanceMeters: destination
                        ? option.destinationDistanceMeters
                        : userLocation
                          ? distanceBetween(userLocation, option)
                          : undefined,
                      distanceLabel:
                        option.distanceSource === "walking_route"
                          ? "a pie"
                          : "en línea recta",
                      ratingSummary: option.ratingSummary,
                      showRating: option.kind !== "street_recommendation",
                      optionId: option.id,
                    },
                    option.longitude,
                    option.latitude,
                  )
                }
              >
                <View
                  style={
                    highlightNearby ? styles.nearbyMarkerEmphasis : undefined
                  }
                >
                  <View
                    style={[
                      option.kind === "street_recommendation"
                        ? styles.referenceMarker
                        : option.osmElement
                          ? styles.osmParkingMarker
                          : styles.parkingMarker,
                      selectedPoint?.optionId === option.id &&
                        styles.selectedParkingMarker,
                    ]}
                  >
                    {option.kind === "street_recommendation" ? (
                      <AppIcon name="pin" size={16} color={colors.text} />
                    ) : (
                      <AppText
                        color="onPrimary"
                        variant="caption"
                        style={
                          option.osmElement
                            ? styles.osmParkingLetter
                            : styles.iziParkingLetter
                        }
                      >
                        {option.osmElement ? "E" : "IZI"}
                      </AppText>
                    )}
                    {!option.osmElement &&
                    option.kind !== "street_recommendation" ? (
                      <View style={styles.parkingMarkerTail} />
                    ) : null}
                  </View>
                </View>
              </Marker>
            );
          })}
        </MapView>

        <View
          pointerEvents="box-none"
          style={[
            styles.controlLayer,
            fullBleed && styles.fullBleedControlLayer,
            fullBleed && { paddingTop: controlTopInset },
          ]}
        >
          {!googleMapsConfigured ? (
            <View
              style={[
                styles.mapSetupNotice,
                darkMode && styles.mapSetupNoticeDark,
              ]}
            >
              <AppIcon
                name="info"
                size={14}
                color={darkMode ? darkColors.primary : colors.primary}
              />
              <AppText
                color="default"
                variant="caption"
                style={styles.mapSetupNoticeText}
              >
                Falta configurar la clave de Google Maps para cargar el mapa.
              </AppText>
            </View>
          ) : null}
          {!userLocation && deviceLocationMessage ? (
            <View
              style={[
                styles.locationNotice,
                darkMode && styles.locationNoticeDark,
              ]}
            >
              <AppIcon
                name="locate"
                size={15}
                color={darkMode ? darkColors.primary : colors.primary}
              />
              <AppText
                color="default"
                variant="caption"
                numberOfLines={2}
                style={styles.locationNoticeText}
              >
                {deviceLocationMessage}
              </AppText>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Volver a intentar obtener la ubicación"
                onPress={() => void requestDeviceLocation()}
                style={({ pressed }) => [
                  styles.locationRetry,
                  pressed && styles.actionPressed,
                ]}
              >
                <AppText color="primary" variant="caption">
                  Reintentar
                </AppText>
              </Pressable>
            </View>
          ) : null}
          <View style={[styles.zoomControls, darkMode && styles.zoomControlsDark]}>
            <MapControl
              label="Acercar el mapa"
              icon="zoom-in"
              darkMode={darkMode}
              onPress={() => zoomBy(1)}
            />
            <View style={[styles.controlDivider, darkMode && styles.controlDividerDark]} />
            <MapControl
              label="Alejar el mapa"
              icon="zoom-out"
              darkMode={darkMode}
              onPress={() => zoomBy(-1)}
            />
            <View style={[styles.controlDivider, darkMode && styles.controlDividerDark]} />
            <MapControl
              label="Volver a centrar el mapa"
              icon="locate"
              darkMode={darkMode}
              onPress={() => {
                void recenterOnUser();
              }}
            />
            {onOpenResults ? (
              <>
                <View style={[styles.controlDivider, darkMode && styles.controlDividerDark]} />
                <MapControl
                  label={`Ver ${resultsCount} cocheras cercanas`}
                  icon="garage"
                  count={resultsCount}
                  darkMode={darkMode}
                  onPress={onOpenResults}
                />
              </>
            ) : null}
            {onOpenMenu ? (
              <>
                <View style={[styles.controlDivider, darkMode && styles.controlDividerDark]} />
                <MapControl
                  label="Abrir menú principal"
                  icon="menu"
                  darkMode={darkMode}
                  onPress={onOpenMenu}
                />
              </>
            ) : null}
          </View>

          {selectedPoint ? (
            <View
              style={[
                styles.selectedCard,
                darkMode && styles.selectedCardDark,
                fullBleed && styles.fullBleedSelectedCard,
                fullBleed && { bottom: selectedCardBottomInset },
              ]}
            >
              <View style={styles.selectedHeader}>
                <View style={styles.selectedCopy}>
                  <View
                    style={[
                      styles.categoryBadge,
                      darkMode && styles.categoryBadgeDark,
                    ]}
                  >
                    <AppText
                      color="primary"
                      variant="caption"
                      numberOfLines={1}
                      style={styles.categoryLabel}
                    >
                      {selectedPoint.category}
                    </AppText>
                  </View>
                  <AppText
                    color="default"
                    variant="label"
                    numberOfLines={2}
                    style={styles.selectedTitle}
                  >
                    {selectedPoint.title}
                  </AppText>
                  <View style={styles.selectedMetaRow}>
                    <AppIcon
                      name="pin"
                      size={14}
                      color={darkMode ? darkColors.primary : colors.primary}
                    />
                    <AppText
                      color="default"
                      variant="caption"
                      numberOfLines={2}
                      style={[
                        styles.selectedAddress,
                        darkMode && styles.selectedAddressDark,
                      ]}
                    >
                      {selectedPoint.address}
                    </AppText>
                    {selectedPoint.distanceMeters !== undefined ? (
                      <View
                        style={[
                          styles.distanceBadge,
                          darkMode && styles.distanceBadgeDark,
                        ]}
                      >
                        <AppText
                          color="primary"
                          variant="caption"
                          style={styles.distanceLabel}
                        >
                          {formatDistance(selectedPoint.distanceMeters)}{" "}
                          {selectedPoint.distanceLabel ?? "aprox."}
                        </AppText>
                      </View>
                    ) : null}
                  </View>
                  {selectedPoint.showRating && selectedPoint.ratingSummary?.count ? (
                    <View style={styles.selectedFactsRow}>
                      <View
                        style={[
                          styles.selectedFact,
                          darkMode && styles.selectedFactDark,
                        ]}
                      >
                        <View style={styles.ratingFactContent}>
                          <AppIcon
                            name="star"
                            size={13}
                            color={darkMode ? darkColors.accent : colors.accentStrong}
                            filled
                          />
                          <AppText color="default" variant="caption" style={styles.selectedFactText}>
                            {selectedPoint.ratingSummary.average?.toFixed(1) ?? "—"} · {selectedPoint.ratingSummary.count}
                          </AppText>
                        </View>
                      </View>
                    </View>
                  ) : null}
                  <View
                    style={[
                      styles.selectedNoteBox,
                      darkMode && styles.selectedNoteBoxDark,
                    ]}
                  >
                    <AppIcon
                      name="info"
                      size={13}
                      color={darkMode ? darkColors.primary : colors.primary}
                    />
                    <AppText
                      color="default"
                      variant="caption"
                      numberOfLines={1}
                      style={[
                        styles.selectedNote,
                        darkMode && styles.selectedNoteDark,
                      ]}
                    >
                      {selectedPoint.note}
                    </AppText>
                  </View>
                </View>
                <Pressable
                  accessibilityLabel="Cerrar información del marcador"
                  accessibilityRole="button"
                  onPress={() => {
                    setSelectedPoint(null);
                    onSelectPoint?.(null);
                  }}
                  hitSlop={8}
                  style={[
                    styles.closeButton,
                    darkMode && styles.closeButtonDark,
                  ]}
                >
                  <AppIcon
                    name="close"
                    size={17}
                    color={darkMode ? darkColors.primary : colors.primary}
                  />
                </Pressable>
              </View>
              {(selectedPoint.optionId || selectedPoint.locationAction) &&
              !routeHasArrived ? (
                <View style={styles.selectedActions}>
                  {selectedPoint.optionId ? (
                    <Pressable
                      accessibilityLabel={
                        navigationActive
                          ? `Centrar navegación hacia ${selectedPoint.title}`
                          : `Ir a ${selectedPoint.title}`
                      }
                      accessibilityRole="button"
                      onPress={() => {
                        if (navigationActive) void centerNavigationView();
                        else startNavigation();
                      }}
                      style={({ pressed }) => [
                        styles.selectedAction,
                        styles.goThereAction,
                        darkMode && styles.goThereActionDark,
                        pressed && styles.actionPressed,
                      ]}
                    >
                      <AppIcon name="locate" size={16} color={darkMode ? "#111925" : colors.onPrimary} />
                      <AppText
                        color="onPrimary"
                        variant="caption"
                        style={[styles.goThereText, darkMode && styles.goThereTextDark]}
                      >
                        {navigationActive ? "Centrar" : "Ir"}
                      </AppText>
                    </Pressable>
                  ) : null}
                  {selectedPoint.optionId ? (
                    <Pressable
                      accessibilityLabel={`Ver ficha completa de ${selectedPoint.title}`}
                      accessibilityRole="button"
                      onPress={() =>
                        onOpenOption(
                          selectedPoint.optionId!,
                          optionsRef.current.find(
                            ({ id }) => id === selectedPoint.optionId,
                          ),
                        )
                      }
                      style={({ pressed }) => [
                        styles.selectedAction,
                        styles.detailsAction,
                        darkMode && styles.detailsActionDark,
                        pressed && styles.actionPressed,
                      ]}
                    >
                      <AppIcon
                        name="info"
                        size={15}
                        color={darkMode ? darkColors.primary : colors.primary}
                      />
                      <AppText color="primary" variant="caption">
                        Ver ficha
                      </AppText>
                    </Pressable>
                  ) : null}
                  {selectedPoint.locationAction ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={selectedPoint.locationAction.label}
                      onPress={selectedPoint.locationAction.onPress}
                      style={({ pressed }) => [
                        styles.selectedAction,
                        styles.detailsAction,
                        darkMode && styles.detailsActionDark,
                        pressed && styles.actionPressed,
                      ]}
                    >
                      <AppIcon
                        name="locate"
                        size={15}
                        color={darkMode ? darkColors.primary : colors.primary}
                      />
                      <AppText color="primary" variant="caption">
                        {selectedPoint.locationAction.label}
                      </AppText>
                    </Pressable>
                  ) : null}
                </View>
              ) : null}
            </View>
          ) : null}
        </View>
      </View>

      {!fullBleed ? (
        <View style={styles.legend}>
          <AppText variant="label">Google Maps</AppText>
          <AppText color="muted" variant="caption">
            Los datos de estacionamientos y su disponibilidad pueden requerir
            verificación. La ruta peatonal es orientativa y puede omitir veredas
            o cruces.
          </AppText>
        </View>
      ) : null}
    </View>
  );
});

interface MapControlProps {
  label: string;
  icon: "zoom-in" | "zoom-out" | "locate" | "garage" | "menu";
  darkMode: boolean;
  count?: number;
  onPress: () => void;
}

function MapControl({ label, icon, count, darkMode, onPress }: MapControlProps) {
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.controlButton,
        darkMode && styles.controlButtonDark,
        pressed && (darkMode ? styles.controlButtonPressedDark : styles.controlButtonPressed),
      ]}
    >
      <AppIcon
        name={icon}
        size={icon === "garage" ? 17 : 16}
        color={darkMode ? darkColors.primaryText : colors.onPrimary}
      />
      {count !== undefined ? (
        <View style={[styles.controlCount, darkMode && styles.controlCountDark]}>
          <AppText style={[styles.controlCountText, darkMode && styles.controlCountTextDark]}>{count}</AppText>
        </View>
      ) : null}
    </Pressable>
  );
}

function getZoom(
  points: readonly Pick<Destination, "latitude" | "longitude">[],
): number {
  const latitudes = points.map((point) => point.latitude);
  const longitudes = points.map((point) => point.longitude);
  const latitudeSpanKm =
    (Math.max(...latitudes) - Math.min(...latitudes)) * 111;
  const longitudeSpanKm =
    (Math.max(...longitudes) - Math.min(...longitudes)) * 93;
  const largestSpanKm = Math.max(latitudeSpanKm, longitudeSpanKm);

  if (largestSpanKm > 3) return 12;
  if (largestSpanKm > 1.5) return 13;
  return 14;
}

function formatDistance(distanceMeters: number): string {
  if (distanceMeters < 1_000) {
    return `≈ ${distanceMeters} m`;
  }

  return `≈ ${(distanceMeters / 1_000).toFixed(1)} km`;
}

function formatDuration(seconds: number): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  return remainingMinutes ? `${hours} h ${remainingMinutes} min` : `${hours} h`;
}

function toLatLng(point: { latitude: number; longitude: number }): LatLng {
  return { latitude: point.latitude, longitude: point.longitude };
}

function toCoordinate(point: LatLng): Coordinate {
  return [point.longitude, point.latitude];
}

function coordinateToLatLng([longitude, latitude]: Coordinate): LatLng {
  return { latitude, longitude };
}

function makeRegion(
  center: { latitude: number; longitude: number },
  zoom: number,
): Region {
  const latitudeDelta = Math.max(0.004, 360 / 2 ** zoom);
  return {
    latitude: center.latitude,
    longitude: center.longitude,
    latitudeDelta,
    longitudeDelta: latitudeDelta,
  };
}

function zoomFromRegion(region: Region): number {
  return Math.log2(360 / Math.max(region.latitudeDelta, 0.0001));
}

function distanceBetween(
  from: { latitude: number; longitude: number },
  to: { latitude: number; longitude: number },
): number {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const latitudeDelta = radians(to.latitude - from.latitude);
  const longitudeDelta = radians(to.longitude - from.longitude);
  const value =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(radians(from.latitude)) *
      Math.cos(radians(to.latitude)) *
      Math.sin(longitudeDelta / 2) ** 2;
  return 6_371_000 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
}

function getBearing(
  from: { latitude: number; longitude: number },
  to: { latitude: number; longitude: number },
): number {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const degrees = (radiansValue: number) => (radiansValue * 180) / Math.PI;
  const latitude1 = radians(from.latitude);
  const latitude2 = radians(to.latitude);
  const longitudeDelta = radians(to.longitude - from.longitude);
  const y = Math.sin(longitudeDelta) * Math.cos(latitude2);
  const x =
    Math.cos(latitude1) * Math.sin(latitude2) -
    Math.sin(latitude1) * Math.cos(latitude2) * Math.cos(longitudeDelta);
  return (degrees(Math.atan2(y, x)) + 360) % 360;
}

function getPointAhead(
  point: { latitude: number; longitude: number },
  bearingDegrees: number,
  distanceMeters: number,
): LatLng {
  const earthRadiusMeters = 6_371_000;
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const degrees = (radiansValue: number) => (radiansValue * 180) / Math.PI;
  const bearing = radians(bearingDegrees);
  const angularDistance = distanceMeters / earthRadiusMeters;
  const latitude1 = radians(point.latitude);
  const longitude1 = radians(point.longitude);
  const latitude2 = Math.asin(
    Math.sin(latitude1) * Math.cos(angularDistance) +
      Math.cos(latitude1) * Math.sin(angularDistance) * Math.cos(bearing),
  );
  const longitude2 =
    longitude1 +
    Math.atan2(
      Math.sin(bearing) * Math.sin(angularDistance) * Math.cos(latitude1),
      Math.cos(angularDistance) - Math.sin(latitude1) * Math.sin(latitude2),
    );
  return { latitude: degrees(latitude2), longitude: degrees(longitude2) };
}

function getRouteHeadingAtProgress(
  coordinates: readonly Coordinate[],
  progressMeters: number,
): number {
  if (coordinates.length < 2) return 0;
  let traversedMeters = 0;
  for (let index = 0; index < coordinates.length - 1; index += 1) {
    const start = coordinateToLatLng(coordinates[index]!);
    const end = coordinateToLatLng(coordinates[index + 1]!);
    const segmentMeters = distanceBetween(start, end);
    if (progressMeters <= traversedMeters + segmentMeters || index === coordinates.length - 2) {
      return getBearing(start, end);
    }
    traversedMeters += segmentMeters;
  }
  return 0;
}

function getRouteProgressMeters(
  location: { latitude: number; longitude: number },
  coordinates: readonly Coordinate[],
): {
  progressMeters: number;
  remainingDistanceMeters: number;
  remainingFraction: number;
  offRouteDistanceMeters: number;
} | null {
  if (coordinates.length < 2) return null;
  const metersPerDegreeLatitude = 111_320;
  const metersPerDegreeLongitude =
    metersPerDegreeLatitude * Math.cos((location.latitude * Math.PI) / 180);
  let traversedMeters = 0;
  let totalMeters = 0;
  let nearestDistance = Number.POSITIVE_INFINITY;
  let nearestProgress = 0;

  for (let index = 0; index < coordinates.length - 1; index += 1) {
    const start = coordinates[index]!;
    const end = coordinates[index + 1]!;
    const segmentMeters = distanceBetween(
      { latitude: start[1], longitude: start[0] },
      { latitude: end[1], longitude: end[0] },
    );
    const startX = (start[0] - location.longitude) * metersPerDegreeLongitude;
    const startY = (start[1] - location.latitude) * metersPerDegreeLatitude;
    const endX = (end[0] - location.longitude) * metersPerDegreeLongitude;
    const endY = (end[1] - location.latitude) * metersPerDegreeLatitude;
    const segmentX = endX - startX;
    const segmentY = endY - startY;
    const lengthSquared = segmentX * segmentX + segmentY * segmentY;
    const fraction =
      lengthSquared === 0
        ? 0
        : Math.max(
            0,
            Math.min(
              1,
              -(startX * segmentX + startY * segmentY) / lengthSquared,
            ),
          );
    const projectedX = startX + fraction * segmentX;
    const projectedY = startY + fraction * segmentY;
    const distanceToSegment = Math.hypot(projectedX, projectedY);

    if (distanceToSegment < nearestDistance) {
      nearestDistance = distanceToSegment;
      nearestProgress = traversedMeters + segmentMeters * fraction;
    }
    traversedMeters += segmentMeters;
    totalMeters += segmentMeters;
  }

  return {
    progressMeters: nearestProgress,
    remainingDistanceMeters: Math.max(0, totalMeters - nearestProgress),
    remainingFraction:
      totalMeters > 0
        ? Math.max(0, totalMeters - nearestProgress) / totalMeters
        : 0,
    offRouteDistanceMeters: nearestDistance,
  };
}

function getDistanceToRouteMeters(
  location: { latitude: number; longitude: number },
  coordinates: readonly Coordinate[],
): number {
  return getRouteProgressMeters(location, coordinates)?.offRouteDistanceMeters ??
    Number.POSITIVE_INFINITY;
}

async function fetchGoogleRoute(
  origin: LatLng,
  destination: LatLng,
  travelMode: MapsRouteRequest["travelMode"],
  signal: AbortSignal,
): Promise<MapsRouteResponse> {
  if (!apiUrl) throw new Error("La API de Izipark no está configurada.");
  const response = await fetch(`${apiUrl}/v1/maps/route`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      origin,
      destination,
      travelMode,
      ...(travelMode === "DRIVE" ? { trafficAware: true } : {}),
    } satisfies MapsRouteRequest),
    signal,
  });
  const payload = (await response.json()) as
    MapsRouteResponse | { error?: { message?: string } };
  if (!response.ok || !("coordinates" in payload)) {
    throw new Error(
      ("error" in payload ? payload.error?.message : undefined) ??
        "No se pudo obtener una ruta de Google Maps.",
    );
  }
  return payload;
}

const styles = StyleSheet.create({
  container: {
    overflow: "hidden",
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.lg,
    backgroundColor: colors.surface,
  },
  fullBleedContainer: {
    flex: 1,
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    width: "100%",
    height: "100%",
    zIndex: 0,
    borderWidth: 0,
    borderRadius: 0,
  },
  mapFrame: {
    position: "relative",
    height: 320,
  },
  fullBleedFrame: {
    flex: 1,
    width: "100%",
    height: "100%",
  },
  map: {
    height: "100%",
    width: "100%",
  },
  fullBleedMap: {
    flex: 1,
    width: "100%",
    height: "100%",
  },
  userMarkerHalo: {
    width: 42,
    height: 42,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.96)",
    borderRadius: 21,
    backgroundColor: "rgba(53,111,168,0.24)",
    elevation: 8,
  },
  userMarkerCore: {
    width: 28,
    height: 28,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: colors.onPrimary,
    borderRadius: 14,
    backgroundColor: colors.mapDestination,
    elevation: 3,
  },
  mapSetupNotice: {
    alignSelf: "flex-start",
    maxWidth: "82%",
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    elevation: 3,
  },
  mapSetupNoticeDark: {
    borderColor: darkColors.border,
    backgroundColor: darkColors.surface,
  },
  mapSetupNoticeText: { flexShrink: 1, fontWeight: "700" },
  locationNotice: {
    maxWidth: "82%",
    minHeight: 42,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    elevation: 4,
  },
  locationNoticeDark: {
    borderColor: darkColors.border,
    backgroundColor: darkColors.surface,
  },
  locationNoticeText: { flex: 1, fontWeight: "600" },
  locationRetry: {
    minHeight: 34,
    justifyContent: "center",
    paddingHorizontal: spacing.xs,
    borderRadius: radii.full,
    backgroundColor: colors.primaryMuted,
  },
  destinationMarkerWrap: {
    alignItems: "center",
    gap: spacing.xs,
  },
  destinationLabel: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: radii.full,
    backgroundColor: "#087DE6",
    elevation: 3,
  },
  destinationLabelText: {
    fontSize: 10,
    lineHeight: 14,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  destinationMarkerHalo: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 3,
    borderColor: colors.surface,
    borderRadius: 18,
    backgroundColor: "rgba(22,139,255,0.22)",
    elevation: 4,
  },
  selectedDestinationMarker: {
    transform: [{ scale: 1.18 }],
    borderColor: "#168BFF",
    borderWidth: 4,
  },
  destinationMarkerCore: {
    width: 17,
    height: 17,
    borderWidth: 3,
    borderColor: colors.surface,
    borderRadius: 9,
    backgroundColor: "#168BFF",
  },
  parkingMarker: {
    minWidth: 32,
    height: 28,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 5,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: colors.surface,
    backgroundColor: colors.primary,
    elevation: 4,
  },
  nearbyMarkerEmphasis: {
    padding: 2,
    borderRadius: 11,
    backgroundColor: "rgba(23,107,67,0.18)",
  },
  iziParkingLetter: {
    color: colors.onPrimary,
    fontSize: 11,
    lineHeight: 13,
    fontWeight: "900",
    letterSpacing: -0.3,
  },
  parkingMarkerTail: {
    position: "absolute",
    bottom: -5,
    width: 9,
    height: 9,
    borderRightWidth: 2,
    borderBottomWidth: 2,
    borderColor: colors.surface,
    backgroundColor: colors.primary,
    transform: [{ rotate: "45deg" }],
  },
  selectedParkingMarker: {
    transform: [{ scale: 1.22 }],
    borderWidth: 3,
    borderColor: colors.accentStrong,
    zIndex: 2,
  },
  referenceMarker: {
    width: 31,
    height: 31,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: colors.surface,
    borderRadius: 16,
    backgroundColor: colors.accentStrong,
    elevation: 4,
  },
  osmParkingMarker: {
    width: 31,
    height: 31,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: colors.surface,
    borderRadius: 16,
    backgroundColor: colors.mapDestination,
    elevation: 4,
  },
  osmParkingLetter: {
    color: "#FFFFFF",
    fontSize: 19,
    lineHeight: 22,
    fontWeight: "900",
  },
  controlLayer: {
    ...StyleSheet.absoluteFill,
    justifyContent: "space-between",
    padding: spacing.sm,
  },
  fullBleedControlLayer: {
    justifyContent: "flex-start",
    gap: spacing.sm,
    paddingTop: 72,
    paddingRight: spacing.md,
    paddingBottom: 8,
    paddingLeft: spacing.md,
  },
  zoomControls: {
    alignSelf: "flex-end",
    overflow: "hidden",
    borderWidth: 1.5,
    borderColor: "rgba(194, 226, 205, 0.72)",
    borderRadius: radii.lg,
    backgroundColor: "rgba(17, 35, 26, 0.92)",
    elevation: 8,
  },
  zoomControlsDark: {
    borderColor: darkColors.border,
    backgroundColor: "rgba(10, 15, 24, 0.95)",
  },
  controlButton: {
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(24, 57, 40, 0.96)",
  },
  controlButtonDark: { backgroundColor: "rgba(20, 30, 46, 0.98)" },
  controlButtonPressed: {
    backgroundColor: "rgba(66, 145, 96, 0.9)",
  },
  controlButtonPressedDark: { backgroundColor: "#244B7D" },
  controlDivider: {
    height: 1,
    backgroundColor: "rgba(194, 226, 205, 0.24)",
  },
  controlDividerDark: { backgroundColor: "rgba(195, 206, 220, 0.2)" },
  controlCount: {
    position: "absolute",
    top: 3,
    right: 3,
    minWidth: 15,
    height: 15,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 3,
    borderRadius: 8,
    backgroundColor: "#B8E0C2",
  },
  controlCountText: {
    color: "#123822",
    fontSize: 9,
    lineHeight: 11,
    fontWeight: "900",
  },
  controlCountDark: { backgroundColor: darkColors.accentStrong },
  controlCountTextDark: { color: "#111925" },
  selectedCard: {
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.xl,
    backgroundColor: "rgba(255, 255, 255, 0.97)",
    shadowColor: "#10271C",
    shadowOpacity: 0.18,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 5 },
    elevation: 8,
  },
  selectedCardDark: {
    borderColor: darkColors.border,
    backgroundColor: "rgba(16, 20, 42, 0.98)",
  },
  fullBleedSelectedCard: {
    position: "absolute",
    right: 0,
    left: 0,
    alignSelf: "stretch",
  },
  selectedHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm,
  },
  selectedCopy: {
    flex: 1,
    gap: 3,
  },
  categoryBadge: {
    alignSelf: "flex-start",
    maxWidth: "100%",
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radii.full,
    backgroundColor: colors.surfaceMuted,
  },
  categoryBadgeDark: { backgroundColor: darkColors.surfaceMuted },
  categoryLabel: {
    fontSize: 9,
    lineHeight: 12,
    fontWeight: "800",
    letterSpacing: 0.45,
  },
  selectedTitle: {
    color: colors.text,
    fontSize: 15,
    lineHeight: 19,
    fontWeight: "800",
  },
  selectedMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    minHeight: 21,
  },
  selectedAddress: {
    flex: 1,
    color: colors.textMuted,
    fontSize: 12,
    lineHeight: 16,
  },
  selectedAddressDark: { color: darkColors.textMuted },
  distanceBadge: {
    flexShrink: 0,
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: radii.full,
    backgroundColor: colors.surfaceMuted,
  },
  distanceBadgeDark: { backgroundColor: darkColors.surfaceMuted },
  distanceLabel: {
    fontSize: 10,
    lineHeight: 13,
    fontWeight: "800",
  },
  selectedFactsRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  selectedFact: {
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radii.full,
    backgroundColor: colors.surfaceMuted,
  },
  selectedFactDark: { backgroundColor: darkColors.surfaceMuted },
  selectedFactText: { fontSize: 11, fontWeight: "700" },
  ratingFactContent: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
  },
  selectedNoteBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radii.sm,
    backgroundColor: colors.surfaceMuted,
  },
  selectedNoteBoxDark: { backgroundColor: darkColors.surfaceMuted },
  selectedNote: {
    flex: 1,
    color: colors.textMuted,
    fontSize: 11,
    lineHeight: 15,
  },
  selectedNoteDark: { color: darkColors.textMuted },
  selectedActions: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  selectedAction: {
    flex: 1,
    minHeight: 36,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    borderWidth: 1,
    borderRadius: 14,
  },
  detailsAction: {
    borderColor: colors.border,
    backgroundColor: colors.surfaceMuted,
  },
  detailsActionDark: {
    borderColor: darkColors.border,
    backgroundColor: darkColors.surfaceMuted,
  },
  goThereAction: { borderColor: colors.primaryPressed, backgroundColor: colors.primaryPressed },
  goThereActionDark: { borderColor: darkColors.accentStrong, backgroundColor: darkColors.accentStrong },
  goThereText: { color: colors.onPrimary, fontWeight: "800" },
  goThereTextDark: { color: "#111925" },
  mapAction: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryMuted,
  },
  mapActionDark: {
    borderColor: darkColors.border,
    backgroundColor: darkColors.primaryMuted,
  },
  actionPressed: { opacity: 0.78 },
  closeButton: {
    width: 34,
    height: 34,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radii.full,
    backgroundColor: colors.primaryMuted,
  },
  closeButtonDark: { backgroundColor: darkColors.primaryMuted },
  legend: {
    gap: spacing.xs,
    padding: spacing.md,
  },
});
