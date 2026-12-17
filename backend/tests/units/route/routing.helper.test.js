import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  calculateDrivingDistanceKm: vi.fn(),
  getNearestActiveWarehouse: vi.fn(),
  getWarehouseById: vi.fn(),
  getActiveByWarehousePair: vi.fn(),
  getRouteById: vi.fn(),
}));

vi.mock("../../../src/utils/distance.util.js", async () => {
  const actual = await vi.importActual("../../../src/utils/distance.util.js");
  return {
    ...actual,
    calculateDrivingDistanceKm: mocks.calculateDrivingDistanceKm,
  };
});

vi.mock("../../../src/modules/warehouse/warehouse.service.js", () => ({
  default: {
    getNearestActiveWarehouse: mocks.getNearestActiveWarehouse,
    getById: mocks.getWarehouseById,
  },
}));

vi.mock("../../../src/modules/route/route.service.js", () => ({
  default: {
    getActiveByWarehousePair: mocks.getActiveByWarehousePair,
    getById: mocks.getRouteById,
  },
}));

import { SHIPPING_MODES } from "../../../src/constants/pricing/shippingModes.js";
import routingHelper from "../../../src/modules/route/routing.helper.js";

const PICKUP = { latitude: 10.7769, longitude: 106.7009 };
const DELIVERY = { latitude: 21.0285, longitude: 105.8542 };
const ORIGIN_WH = {
  _id: "wh-hcm",
  latitude: 10.8185,
  longitude: 106.6519,
};
const DEST_WH = {
  _id: "wh-hn",
  latitude: 21.005,
  longitude: 105.843,
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe("routingHelper.resolveOrderRouting", () => {
  it("computes direct FTL driving distance from pickup to delivery", async () => {
    mocks.calculateDrivingDistanceKm.mockResolvedValue(14.567);

    const result = await routingHelper.resolveOrderRouting({
      shippingMode: SHIPPING_MODES.DIRECT,
      pickupLocation: PICKUP,
      deliveryLocation: DELIVERY,
    });

    expect(mocks.calculateDrivingDistanceKm).toHaveBeenCalledWith(
      PICKUP,
      DELIVERY,
    );
    expect(result).toEqual({
      shippingMode: SHIPPING_MODES.DIRECT,
      warehouseId: null,
      destinationWarehouseId: null,
      routeId: null,
      pickupDistanceKm: 0,
      deliveryDistanceKm: 0,
      routeDistanceKm: 0,
      totalDistanceKm: 14.57,
    });
  });

  it("computes 3-stage consolidated driving distances with destWarehouse -> delivery direction", async () => {
    mocks.getNearestActiveWarehouse
      .mockResolvedValueOnce({ warehouse: ORIGIN_WH, distanceKm: 5.1 })
      .mockResolvedValueOnce({ warehouse: DEST_WH, distanceKm: 3.2 });
    mocks.calculateDrivingDistanceKm
      .mockResolvedValueOnce(7.42)
      .mockResolvedValueOnce(4.85);
    mocks.getActiveByWarehousePair.mockResolvedValue({
      _id: "route-hcm-hn",
      distance: 1650.5,
    });

    const result = await routingHelper.resolveOrderRouting({
      shippingMode: SHIPPING_MODES.CONSOLIDATED,
      pickupLocation: PICKUP,
      deliveryLocation: DELIVERY,
    });

    expect(mocks.calculateDrivingDistanceKm).toHaveBeenNthCalledWith(
      1,
      PICKUP,
      ORIGIN_WH,
    );
    expect(mocks.calculateDrivingDistanceKm).toHaveBeenNthCalledWith(
      2,
      DEST_WH,
      DELIVERY,
    );
    expect(result).toEqual({
      shippingMode: SHIPPING_MODES.CONSOLIDATED,
      warehouseId: "wh-hcm",
      destinationWarehouseId: "wh-hn",
      routeId: "route-hcm-hn",
      pickupDistanceKm: 7.42,
      deliveryDistanceKm: 4.85,
      routeDistanceKm: 1650.5,
      totalDistanceKm: 1662.77,
    });
  });

  it("computes intra-zone consolidated driving distances without route lookup", async () => {
    mocks.getNearestActiveWarehouse
      .mockResolvedValueOnce({ warehouse: ORIGIN_WH, distanceKm: 3.1 })
      .mockResolvedValueOnce({ warehouse: ORIGIN_WH, distanceKm: 4.2 });
    mocks.calculateDrivingDistanceKm
      .mockResolvedValueOnce(4.5)
      .mockResolvedValueOnce(6.25);

    const result = await routingHelper.resolveOrderRouting({
      shippingMode: SHIPPING_MODES.CONSOLIDATED,
      pickupLocation: PICKUP,
      deliveryLocation: { latitude: 10.8, longitude: 106.72 },
    });

    expect(mocks.getActiveByWarehousePair).not.toHaveBeenCalled();
    expect(result).toEqual({
      shippingMode: SHIPPING_MODES.CONSOLIDATED,
      warehouseId: "wh-hcm",
      destinationWarehouseId: "wh-hcm",
      routeId: null,
      pickupDistanceKm: 4.5,
      deliveryDistanceKm: 6.25,
      routeDistanceKm: 0,
      totalDistanceKm: 10.75,
    });
  });

  it("uses destWarehouse -> delivery direction in manual routeId flow", async () => {
    mocks.getRouteById.mockResolvedValue({
      _id: "route-hcm-hn",
      originWarehouseId: ORIGIN_WH._id,
      destinationWarehouseId: DEST_WH._id,
      distance: 1650,
    });
    mocks.getWarehouseById
      .mockResolvedValueOnce(ORIGIN_WH)
      .mockResolvedValueOnce(DEST_WH);
    mocks.calculateDrivingDistanceKm
      .mockResolvedValueOnce(6.5)
      .mockResolvedValueOnce(4.2);

    const result = await routingHelper.resolveOrderRouting({
      shippingMode: SHIPPING_MODES.CONSOLIDATED,
      pickupLocation: PICKUP,
      deliveryLocation: DELIVERY,
      warehouseId: ORIGIN_WH._id,
      routeId: "route-hcm-hn",
    });

    expect(mocks.calculateDrivingDistanceKm).toHaveBeenNthCalledWith(
      1,
      PICKUP,
      ORIGIN_WH,
    );
    expect(mocks.calculateDrivingDistanceKm).toHaveBeenNthCalledWith(
      2,
      DEST_WH,
      DELIVERY,
    );
    expect(result.totalDistanceKm).toBe(1660.7);
  });

  it("fails fast without calling driving distance API when no active inter-warehouse route exists", async () => {
    mocks.getNearestActiveWarehouse
      .mockResolvedValueOnce({ warehouse: ORIGIN_WH, distanceKm: 5.1 })
      .mockResolvedValueOnce({ warehouse: DEST_WH, distanceKm: 3.2 });
    mocks.getActiveByWarehousePair.mockResolvedValue(null);

    await expect(
      routingHelper.resolveOrderRouting({
        shippingMode: SHIPPING_MODES.CONSOLIDATED,
        pickupLocation: PICKUP,
        deliveryLocation: DELIVERY,
      }),
    ).rejects.toMatchObject({ statusCode: 400 });

    expect(mocks.calculateDrivingDistanceKm).not.toHaveBeenCalled();
  });
});
