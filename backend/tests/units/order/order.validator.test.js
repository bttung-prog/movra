import { describe, expect, it } from "vitest";

import Order from "../../../src/modules/order/order.js";
import orderValidator from "../../../src/modules/order/order.validator.js";

const validOrderPayload = {
  senderName: "Sender",
  senderPhone: "0123456789",
  senderAddress: "Sender address",
  pickupLocation: { latitude: 10.78, longitude: 106.69 },
  recipientName: "Recipient",
  recipientPhone: "0987654321",
  recipientAddress: "Recipient address",
  goodCategory: "507f1f77bcf86cd799439011",
  weight: 2,
  length: 30,
  width: 20,
  height: 10,
  quantity: 1,
};

describe("orderValidator.createOrderSchema", () => {
  it("accepts a valid order and applies defaults", () => {
    const { error, value } =
      orderValidator.createOrderSchema.validate(validOrderPayload);

    expect(error).toBeUndefined();
    expect(value.codAmount).toBe(0);
    expect(value.type).toBe("standard");
    expect(value.shippingMode).toBe("consolidated");
    expect(value.paymentTerms).toBeUndefined();
  });

  it.each([
    ["invalid sender phone", { senderPhone: "123" }],
    ["non-positive weight", { weight: 0 }],
    ["missing length", { length: undefined }],
    ["non-positive width", { width: 0 }],
    ["missing height", { height: undefined }],
    ["legacy volume field", { volume: 1 }],
    ["fractional quantity", { quantity: 1.5 }],
    ["missing category ID", { goodCategory: undefined }],
    ["malformed category ID", { goodCategory: "category-1" }],
    ["negative COD amount", { codAmount: -1 }],
    ["fractional COD amount", { codAmount: 1000.5 }],
    ["unsupported order type", { type: "overnight" }],
    ["unsupported shipping mode", { shippingMode: "air" }],
    ["client-supplied payment terms", { paymentTerms: "net_30" }],
    [
      "pickup latitude outside valid range",
      { pickupLocation: { latitude: 91, longitude: 0 } },
    ],
    [
      "delivery longitude outside valid range",
      { deliveryLocation: { latitude: 10, longitude: 181 } },
    ],
  ])("rejects %s", (_case, override) => {
    const result = orderValidator.createOrderSchema.validate({
      ...validOrderPayload,
      ...override,
    });

    expect(result.error).toBeDefined();
  });

  it("allows non-customer order payloads to omit pickup coordinates", () => {
    const result = orderValidator.createOrderSchema.validate({
      ...validOrderPayload,
      pickupLocation: undefined,
    });

    expect(result.error).toBeUndefined();
  });

  it.each(["standard", "express", "same_day"])(
    "accepts supported service type: %s",
    (type) => {
      const result = orderValidator.createOrderSchema.validate({
        ...validOrderPayload,
        type,
      });

      expect(result.error).toBeUndefined();
      expect(result.value.type).toBe(type);
    },
  );
});

describe("Order pickup location schema", () => {
  it("allows orders without pickup coordinates at the model layer", () => {
    const validationError = new Order({}).validateSync();

    expect(validationError?.errors["pickupLocation.latitude"]).toBeUndefined();
    expect(validationError?.errors["pickupLocation.longitude"]).toBeUndefined();
  });

  it("still enforces geographic bounds when pickup coordinates are provided", () => {
    const validationError = new Order({
      pickupLocation: { latitude: 91, longitude: 0 },
    }).validateSync();

    expect(validationError?.errors["pickupLocation.latitude"]).toBeDefined();
  });
});

describe("orderValidator.updateOrderSchema", () => {
  it("requires at least one update field", () => {
    const result = orderValidator.updateOrderSchema.validate({});

    expect(result.error).toBeDefined();
    expect(result.error.details[0].type).toBe("object.min");
  });

  it("accepts valid optional order updates", () => {
    const result = orderValidator.updateOrderSchema.validate({
      recipientAddress: "Updated address",
      notes: "",
    });

    expect(result.error).toBeUndefined();
  });
});

describe("orderValidator.queryOrderSchema", () => {
  it("applies pagination defaults", () => {
    const { error, value } = orderValidator.queryOrderSchema.validate({});

    expect(error).toBeUndefined();
    expect(value).toMatchObject({ page: 1, limit: 10 });
  });

  it("rejects invalid status and out-of-range page size", () => {
    expect(
      orderValidator.queryOrderSchema.validate({
        status: "in_transit",
      }).error,
    ).toBeDefined();
    expect(
      orderValidator.queryOrderSchema.validate({
        limit: 101,
      }).error,
    ).toBeDefined();
  });
});

describe("orderValidator.assignOrdersSchema", () => {
  it("requires a trip and at least one valid order ID", () => {
    const result = orderValidator.assignOrdersSchema.validate({
      tripId: "507f1f77bcf86cd799439011",
      orderIds: [],
    });

    expect(result.error).toBeDefined();
  });

  it("accepts valid trip and order IDs", () => {
    const result = orderValidator.assignOrdersSchema.validate({
      tripId: "507f1f77bcf86cd799439011",
      orderIds: ["507f1f77bcf86cd799439012"],
    });

    expect(result.error).toBeUndefined();
  });
});

describe("orderValidator.pickupConfirmationSchema", () => {
  it("requires a reason when pickup fails", () => {
    expect(
      orderValidator.pickupConfirmationSchema.validate({
        outcome: "failed",
        notes: "   ",
      }).error,
    ).toBeDefined();
  });

  it("accepts successful pickup confirmation and a failed pickup with notes", () => {
    expect(
      orderValidator.pickupConfirmationSchema.validate({
        outcome: "picked_up",
      }).error,
    ).toBeUndefined();
    expect(
      orderValidator.pickupConfirmationSchema.validate({
        outcome: "failed",
        notes: "No one at the pickup address",
      }).error,
    ).toBeUndefined();
  });
});

describe("orderValidator.markAsDeliveredSchema", () => {
  it("accepts valid delivery payloads with and without COD amount", () => {
    expect(
      orderValidator.markAsDeliveredSchema.validate({
        notes: "Delivered to neighbor",
        recipientReceivedName: "John Doe",
      }).error,
    ).toBeUndefined();

    expect(
      orderValidator.markAsDeliveredSchema.validate({
        notes: "Delivered",
        recipientReceivedName: "John Doe",
        codCollectedAmount: 50000,
      }).error,
    ).toBeUndefined();
  });

  it("rejects negative or fractional codCollectedAmount", () => {
    expect(
      orderValidator.markAsDeliveredSchema.validate({
        codCollectedAmount: -1000,
      }).error,
    ).toBeDefined();

    expect(
      orderValidator.markAsDeliveredSchema.validate({
        codCollectedAmount: 1000.5,
      }).error,
    ).toBeDefined();
  });
});

describe("orderValidator.unassignOrdersSchema", () => {
  it("requires at least one valid order ID", () => {
    expect(
      orderValidator.unassignOrdersSchema.validate({ orderIds: [] }).error,
    ).toBeDefined();

    expect(
      orderValidator.unassignOrdersSchema.validate({}).error,
    ).toBeDefined();
  });

  it("accepts valid order IDs", () => {
    expect(
      orderValidator.unassignOrdersSchema.validate({
        orderIds: ["507f1f77bcf86cd799439011"],
      }).error,
    ).toBeUndefined();
  });
});

describe("orderValidator.statsQuerySchema", () => {
  it("accepts valid optional filters", () => {
    expect(
      orderValidator.statsQuerySchema.validate({
        customerId: "507f1f77bcf86cd799439011",
        tripId: "507f1f77bcf86cd799439012",
        routeId: "507f1f77bcf86cd799439013",
        goodCategory: "507f1f77bcf86cd799439014",
        type: "standard",
      }).error,
    ).toBeUndefined();

    expect(orderValidator.statsQuerySchema.validate({}).error).toBeUndefined();
  });

  it.each([
    ["invalid customer ID", { customerId: "bad-id" }],
    ["invalid trip ID", { tripId: "bad-id" }],
    ["invalid route ID", { routeId: "bad-id" }],
    ["invalid goodCategory ID", { goodCategory: "bad-id" }],
    ["unsupported order type", { type: "unknown" }],
  ])("rejects %s", (_case, query) => {
    expect(orderValidator.statsQuerySchema.validate(query).error).toBeDefined();
  });
});
