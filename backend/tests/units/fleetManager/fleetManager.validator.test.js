import { describe, expect, it } from "vitest";

import fleetManagerValidator from "../../../src/modules/fleetManager/fleetManager.validator.js";

const VALID_OBJECT_ID = "507f1f77bcf86cd799439011";

describe("fleetManagerValidator", () => {
  it("validates createFleetManagerSchema with a valid userId", () => {
    const { error } = fleetManagerValidator.createFleetManagerSchema.validate({
      userId: VALID_OBJECT_ID,
    });
    expect(error).toBeUndefined();
  });

  it("rejects createFleetManagerSchema with an invalid userId", () => {
    const { error } = fleetManagerValidator.createFleetManagerSchema.validate({
      userId: "invalid-id",
    });
    expect(error).toBeDefined();
  });

  it("validates queryFleetManagerSchema defaults and status enum", () => {
    const { error, value } =
      fleetManagerValidator.queryFleetManagerSchema.validate({
        status: "active",
      });
    expect(error).toBeUndefined();
    expect(value).toEqual({ page: 1, limit: 10, status: "active" });
  });

  it("rejects invalid status in updateStatusSchema", () => {
    const { error } = fleetManagerValidator.updateStatusSchema.validate({
      status: "suspended",
    });
    expect(error).toBeDefined();
  });
});
