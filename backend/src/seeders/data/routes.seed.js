import Route from "../../modules/route/route.js";

import { ROUTE_TYPES } from "../../constants/route/routeTypes.js";
import { ROUTE_STATUSES } from "../../constants/route/routeStatuses.js";

import {
  daysAgo,
  formatRoutePointKey,
  formatWarehouseKey,
} from "../utils/seedHelpers.js";

export const seedRoutes = async ({ warehouses, users }) => {
  const { hcm, dn, hn } = warehouses;

  const points = {
    hcmShtp: { latitude: 10.8551, longitude: 106.7854 },
    hcmTanBinh: { latitude: 10.8017, longitude: 106.6413 },
    hcmDistrict1: { latitude: 10.7745, longitude: 106.7034 },
    hcmDistrict7: { latitude: 10.7289, longitude: 106.7186 },
    hcmBinhDuong: { latitude: 10.9032, longitude: 106.7425 },
    dnHaiChau: { latitude: 16.0604, longitude: 108.2156 },
    dnHoaCam: { latitude: 16.0125, longitude: 108.1803 },
    dnSonTra: { latitude: 16.0793, longitude: 108.2345 },
    hnCauGiay: { latitude: 21.0308, longitude: 105.7834 },
    hnHaiBaTrung: { latitude: 21.0124, longitude: 105.8473 },
    hnHoangMai: { latitude: 20.9672, longitude: 105.8628 },
    hnDongAnh: { latitude: 21.1586, longitude: 105.8484 },
  };

  const makeTransferRoute = ({
    key,
    fromWh,
    toWh,
    distance,
    expectedDuration,
    status = ROUTE_STATUSES.ACTIVE,
  }) => ({
    key,
    originWarehouseId: fromWh._id,
    destinationWarehouseId: toWh._id,
    origin: { latitude: fromWh.latitude, longitude: fromWh.longitude },
    destination: { latitude: toWh.latitude, longitude: toWh.longitude },
    responsibleWarehouseId: fromWh._id,
    routeType: ROUTE_TYPES.WAREHOUSE_TO_WAREHOUSE,
    routeKey: `${formatWarehouseKey(fromWh._id)}|${formatWarehouseKey(toWh._id)}`,
    status,
    distance,
    expectedDuration,
    createdBy: users.admin._id,
    createdAt: daysAgo(90),
  });

  const makePickupRoute = ({
    key,
    origin,
    destWh,
    distance,
    expectedDuration,
    createdBy,
    status = ROUTE_STATUSES.ACTIVE,
  }) => ({
    key,
    originWarehouseId: null,
    destinationWarehouseId: destWh._id,
    origin,
    destination: { latitude: destWh.latitude, longitude: destWh.longitude },
    responsibleWarehouseId: destWh._id,
    routeType: ROUTE_TYPES.POINT_TO_WAREHOUSE,
    routeKey: `${formatRoutePointKey(origin)}|${formatWarehouseKey(destWh._id)}`,
    status,
    distance,
    expectedDuration,
    createdBy,
    createdAt: daysAgo(70),
  });

  const makeDeliveryRoute = ({
    key,
    originWh,
    destination,
    distance,
    expectedDuration,
    createdBy,
    status = ROUTE_STATUSES.ACTIVE,
  }) => ({
    key,
    originWarehouseId: originWh._id,
    destinationWarehouseId: null,
    origin: { latitude: originWh.latitude, longitude: originWh.longitude },
    destination,
    responsibleWarehouseId: originWh._id,
    routeType: ROUTE_TYPES.WAREHOUSE_TO_POINT,
    routeKey: `${formatWarehouseKey(originWh._id)}|${formatRoutePointKey(destination)}`,
    status,
    distance,
    expectedDuration,
    createdBy,
    createdAt: daysAgo(70),
  });

  const makeDirectRoute = ({
    key,
    origin,
    destination,
    responsibleWh,
    distance,
    expectedDuration,
    createdBy,
    status = ROUTE_STATUSES.ACTIVE,
  }) => ({
    key,
    originWarehouseId: null,
    destinationWarehouseId: null,
    origin,
    destination,
    responsibleWarehouseId: responsibleWh._id,
    routeType: ROUTE_TYPES.POINT_TO_POINT,
    routeKey: `${formatRoutePointKey(origin)}|${formatRoutePointKey(destination)}`,
    status,
    distance,
    expectedDuration,
    createdBy,
    createdAt: daysAgo(60),
  });

  const routeDefs = [
    // 6 Inter-warehouse trunk routes
    makeTransferRoute({
      key: "hcmToDn",
      fromWh: hcm,
      toWh: dn,
      distance: 845,
      expectedDuration: 960,
    }),
    makeTransferRoute({
      key: "dnToHcm",
      fromWh: dn,
      toWh: hcm,
      distance: 848,
      expectedDuration: 960,
    }),
    makeTransferRoute({
      key: "dnToHn",
      fromWh: dn,
      toWh: hn,
      distance: 765,
      expectedDuration: 870,
    }),
    makeTransferRoute({
      key: "hnToDn",
      fromWh: hn,
      toWh: dn,
      distance: 768,
      expectedDuration: 870,
    }),
    makeTransferRoute({
      key: "hcmToHn",
      fromWh: hcm,
      toWh: hn,
      distance: 1610,
      expectedDuration: 1860,
    }),
    makeTransferRoute({
      key: "hnToHcm",
      fromWh: hn,
      toWh: hcm,
      distance: 1615,
      expectedDuration: 1860,
    }),

    // Pickup routes (point -> warehouse)
    makePickupRoute({
      key: "pickupHcmShtp",
      origin: points.hcmShtp,
      destWh: hcm,
      distance: 14.5,
      expectedDuration: 40,
      createdBy: users.dispatcherHcm._id,
    }),
    makePickupRoute({
      key: "pickupHcmTanBinh",
      origin: points.hcmTanBinh,
      destWh: hcm,
      distance: 21.2,
      expectedDuration: 55,
      createdBy: users.dispatcherHcm._id,
    }),
    makePickupRoute({
      key: "pickupDnHaiChau",
      origin: points.dnHaiChau,
      destWh: dn,
      distance: 11.4,
      expectedDuration: 30,
      createdBy: users.dispatcherDn._id,
    }),
    makePickupRoute({
      key: "pickupDnHoaCam",
      origin: points.dnHoaCam,
      destWh: dn,
      distance: 13.8,
      expectedDuration: 35,
      createdBy: users.dispatcherDn._id,
    }),
    makePickupRoute({
      key: "pickupHnCauGiay",
      origin: points.hnCauGiay,
      destWh: hn,
      distance: 22.6,
      expectedDuration: 55,
      createdBy: users.dispatcherHn._id,
    }),
    makePickupRoute({
      key: "pickupHnHaiBaTrung",
      origin: points.hnHaiBaTrung,
      destWh: hn,
      distance: 17.5,
      expectedDuration: 45,
      createdBy: users.dispatcherHn._id,
    }),

    // Delivery routes (warehouse -> point)
    makeDeliveryRoute({
      key: "deliveryHcmD1",
      originWh: hcm,
      destination: points.hcmDistrict1,
      distance: 13.2,
      expectedDuration: 35,
      createdBy: users.dispatcherHcm._id,
    }),
    makeDeliveryRoute({
      key: "deliveryHcmD7",
      originWh: hcm,
      destination: points.hcmDistrict7,
      distance: 11.8,
      expectedDuration: 32,
      createdBy: users.dispatcherHcm._id,
    }),
    makeDeliveryRoute({
      key: "deliveryDnSonTra",
      originWh: dn,
      destination: points.dnSonTra,
      distance: 12.6,
      expectedDuration: 34,
      createdBy: users.dispatcherDn._id,
    }),
    makeDeliveryRoute({
      key: "deliveryHnHoangMai",
      originWh: hn,
      destination: points.hnHoangMai,
      distance: 18.4,
      expectedDuration: 48,
      createdBy: users.dispatcherHn._id,
    }),
    makeDeliveryRoute({
      key: "deliveryHnDongAnh",
      originWh: hn,
      destination: points.hnDongAnh,
      distance: 16.0,
      expectedDuration: 40,
      createdBy: users.dispatcherHn._id,
    }),

    // Direct point-to-point routes (including 1 inactive for filter coverage)
    makeDirectRoute({
      key: "directHcmBinhDuong",
      origin: points.hcmShtp,
      destination: points.hcmBinhDuong,
      responsibleWh: hcm,
      distance: 16.5,
      expectedDuration: 42,
      createdBy: users.dispatcherHcm._id,
    }),
    makeDirectRoute({
      key: "directHnExpress",
      origin: points.hnCauGiay,
      destination: points.hnHoangMai,
      responsibleWh: hn,
      distance: 14.2,
      expectedDuration: 38,
      createdBy: users.dispatcherHn._id,
    }),
    makeDirectRoute({
      key: "directDnInactive",
      origin: points.dnHoaCam,
      destination: points.dnSonTra,
      responsibleWh: dn,
      distance: 15.1,
      expectedDuration: 40,
      createdBy: users.dispatcherDn._id,
      status: ROUTE_STATUSES.INACTIVE,
    }),
  ];

  const insertedRoutes = await Route.insertMany(
    routeDefs.map(({ key: _key, ...doc }) => doc),
  );

  const routes = {};
  routeDefs.forEach((def, idx) => {
    routes[def.key] = insertedRoutes[idx];
  });
  routes.all = insertedRoutes;

  return { routes, points };
};
