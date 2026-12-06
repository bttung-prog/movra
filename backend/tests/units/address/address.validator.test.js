import { describe, expect, it } from "vitest";

import addressValidator from "../../../src/modules/address/address.validator.js";

const addressId = "507f1f77bcf86cd799439011";

const validAddress = {
  receiverName: "  Test Receiver ",
  label: "  Kho xưởng A ",
  province: "  Province ",
  district: "  District ",
  ward: "  Ward ",
  detail: "  123 Main Street ",
  latitude: 10.7769,
  longitude: 106.7009,
  postalCode: " 12345 ",
  isDefault: true,
};

describe("addressValidator.createSchema", () => {
  it("accepts a complete address and trims text fields", () => {
    const { error, value } =
      addressValidator.createSchema.validate(validAddress);

    expect(error).toBeUndefined();
    expect(value).toMatchObject({
      receiverName: "Test Receiver",
      label: "Kho xưởng A",
      province: "Province",
      district: "District",
      ward: "Ward",
      detail: "123 Main Street",
      latitude: 10.7769,
      longitude: 106.7009,
      postalCode: "12345",
      isDefault: true,
    });
  });

  it("defaults optional fields, requires coordinates, and normalizes empty optional strings to null", () => {
    const { error, value } = addressValidator.createSchema.validate({
      receiverName: "Receiver",
      label: "   ",
      province: "Province",
      district: "District",
      ward: "Ward",
      detail: "Address",
      latitude: 10.7769,
      longitude: 106.7009,
      postalCode: "",
    });

    expect(error).toBeUndefined();
    expect(value.isDefault).toBe(false);
    expect(value.label).toBeNull();
    expect(value.postalCode).toBeNull();
  });

  it.each([
    ["missing receiver name", { ...validAddress, receiverName: undefined }],
    ["blank province", { ...validAddress, province: "  " }],
    ["missing district", { ...validAddress, district: undefined }],
    ["missing ward", { ...validAddress, ward: undefined }],
    ["blank detail", { ...validAddress, detail: " " }],
    ["postal code too long", { ...validAddress, postalCode: "1".repeat(11) }],
    ["label too long", { ...validAddress, label: "L".repeat(101) }],
    [
      "missing coordinates",
      { ...validAddress, latitude: undefined, longitude: undefined },
    ],
    ["null latitude", { ...validAddress, latitude: null }],
    ["null longitude", { ...validAddress, longitude: null }],
    ["latitude below -90", { ...validAddress, latitude: -91 }],
    ["latitude above 90", { ...validAddress, latitude: 91 }],
    ["longitude below -180", { ...validAddress, longitude: -181 }],
    ["longitude above 180", { ...validAddress, longitude: 181 }],
    [
      "latitude without longitude",
      { ...validAddress, latitude: 10.5, longitude: undefined },
    ],
    [
      "longitude without latitude",
      { ...validAddress, latitude: undefined, longitude: 106.5 },
    ],
    ["non-boolean default flag", { ...validAddress, isDefault: "yes" }],
  ])("rejects %s", (_case, payload) => {
    expect(addressValidator.createSchema.validate(payload).error).toBeDefined();
  });
});

describe("addressValidator.updateSchema", () => {
  it("requires at least one field and accepts valid partial updates", () => {
    expect(
      addressValidator.updateSchema.validate({}).error?.details[0].type,
    ).toBe("object.min");

    const { error, value } = addressValidator.updateSchema.validate({
      receiverName: "  Updated Receiver ",
      label: "  Đại lý Miền Trung ",
      latitude: 16.0544,
      longitude: 108.2022,
      postalCode: "  ",
      isDefault: true,
    });
    expect(error).toBeUndefined();
    expect(value).toMatchObject({
      receiverName: "Updated Receiver",
      label: "Đại lý Miền Trung",
      latitude: 16.0544,
      longitude: 108.2022,
      postalCode: null,
      isDefault: true,
    });

    expect(
      addressValidator.updateSchema.validate({ latitude: 10.5 }).error,
    ).toBeDefined();
    expect(
      addressValidator.updateSchema.validate({
        latitude: null,
        longitude: null,
      }).error,
    ).toBeDefined();
  });

  it("rejects oversized update values", () => {
    expect(
      addressValidator.updateSchema.validate({
        receiverName: "R".repeat(101),
      }).error,
    ).toBeDefined();
    expect(
      addressValidator.updateSchema.validate({
        detail: "D".repeat(501),
      }).error,
    ).toBeDefined();
    expect(
      addressValidator.updateSchema.validate({
        postalCode: "P".repeat(11),
      }).error,
    ).toBeDefined();
  });
});

describe("addressValidator.idParamSchema", () => {
  it("accepts valid MongoDB ObjectIds and rejects malformed IDs", () => {
    expect(
      addressValidator.idParamSchema.validate({ addressId }).error,
    ).toBeUndefined();
    expect(
      addressValidator.idParamSchema.validate({ addressId: "address-1" }).error,
    ).toBeDefined();
    expect(addressValidator.idParamSchema.validate({}).error).toBeDefined();
  });
});
