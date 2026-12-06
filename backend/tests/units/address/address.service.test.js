import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => {
  const session = {
    startTransaction: vi.fn(),
    commitTransaction: vi.fn(),
    abortTransaction: vi.fn(),
    endSession: vi.fn(),
    inTransaction: vi.fn(() => true),
  };

  return {
    session,
    startSession: vi.fn().mockResolvedValue(session),
    countByCustomerId: vi.fn(),
    resetDefault: vi.fn(),
    create: vi.fn(),
    findByCustomerId: vi.fn(),
    findById: vi.fn(),
    updateById: vi.fn(),
    deleteNonDefaultById: vi.fn(),
    setDefault: vi.fn(),
  };
});

vi.mock("mongoose", () => ({
  default: {
    startSession: mocks.startSession,
  },
}));

vi.mock("../../../src/modules/address/address.repository.js", () => ({
  default: {
    countByCustomerId: mocks.countByCustomerId,
    resetDefault: mocks.resetDefault,
    create: mocks.create,
    findByCustomerId: mocks.findByCustomerId,
    findById: mocks.findById,
    updateById: mocks.updateById,
    deleteNonDefaultById: mocks.deleteNonDefaultById,
    setDefault: mocks.setDefault,
  },
}));

import { ADDRESS_MESSAGES } from "../../../src/constants/messages.js";
import addressService from "../../../src/modules/address/address.service.js";

const customerId = "customer-1";
const anotherCustomerId = "customer-2";
const addressId = "address-1";
const address = {
  _id: addressId,
  customerId,
  receiverName: "Test Receiver",
  province: "Province",
  district: "District",
  ward: "Ward",
  detail: "123 Main Street",
  latitude: 10.7769,
  longitude: 106.7009,
  isDefault: false,
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.session.inTransaction.mockReturnValue(true);
  mocks.startSession.mockResolvedValue(mocks.session);
  mocks.countByCustomerId.mockResolvedValue(1);
  mocks.resetDefault.mockResolvedValue({});
  mocks.create.mockResolvedValue(address);
  mocks.findByCustomerId.mockResolvedValue([address]);
  mocks.findById.mockResolvedValue(address);
  mocks.updateById.mockResolvedValue(address);
  mocks.deleteNonDefaultById.mockResolvedValue(address);
  mocks.setDefault.mockResolvedValue({ ...address, isDefault: true });
});

describe("addressService.create", () => {
  it("makes the first customer address default", async () => {
    mocks.countByCustomerId.mockResolvedValue(0);

    await addressService.create({
      customerId,
      receiverName: "Test Receiver",
      label: "Kho A",
      province: "Province",
      district: "District",
      ward: "Ward",
      detail: "123 Main Street",
      latitude: 10.7769,
      longitude: 106.7009,
      postalCode: undefined,
      isDefault: false,
    });

    expect(mocks.create).toHaveBeenCalledWith({
      customerId,
      receiverName: "Test Receiver",
      label: "Kho A",
      province: "Province",
      district: "District",
      ward: "Ward",
      detail: "123 Main Street",
      latitude: 10.7769,
      longitude: 106.7009,
      postalCode: undefined,
      isDefault: true,
    });
  });

  it("falls back to non-default when concurrent first-address creation hits duplicate default key", async () => {
    mocks.countByCustomerId.mockResolvedValue(0);
    mocks.create
      .mockRejectedValueOnce({ code: 11000 })
      .mockResolvedValueOnce(address);

    await expect(
      addressService.create({
        customerId,
        receiverName: "Test Receiver",
        province: "Province",
        district: "District",
        ward: "Ward",
        detail: "123 Main Street",
        latitude: 10.7769,
        longitude: 106.7009,
        isDefault: false,
      }),
    ).resolves.toBe(address);

    expect(mocks.create).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ isDefault: false }),
    );
  });

  it("resets existing default inside a transaction when isDefault is requested", async () => {
    await addressService.create({
      customerId,
      receiverName: "Test Receiver",
      province: "Province",
      district: "District",
      ward: "Ward",
      detail: "123 Main Street",
      latitude: 10.7769,
      longitude: 106.7009,
      isDefault: true,
    });

    expect(mocks.resetDefault).toHaveBeenCalledWith(customerId, mocks.session);
    expect(mocks.create).toHaveBeenCalledWith(
      expect.objectContaining({ isDefault: true }),
      mocks.session,
    );
    expect(mocks.session.commitTransaction).toHaveBeenCalled();
  });
});

describe("addressService ownership and lookups", () => {
  it("returns customer addresses and an address owned by the requesting customer", async () => {
    await expect(addressService.getByCustomerId(customerId)).resolves.toEqual([
      address,
    ]);
    await expect(addressService.getById(addressId, customerId)).resolves.toBe(
      address,
    );

    expect(mocks.findByCustomerId).toHaveBeenCalledWith(customerId);
    expect(mocks.findById).toHaveBeenCalledWith(addressId, null);
  });

  it("rejects missing and foreign-owned addresses", async () => {
    mocks.findById.mockResolvedValueOnce(null);
    await expect(
      addressService.getById(addressId, customerId),
    ).rejects.toMatchObject({
      statusCode: 404,
      message: ADDRESS_MESSAGES.NOT_FOUND,
    });

    mocks.findById.mockResolvedValueOnce(address);
    await expect(
      addressService.getById(addressId, anotherCustomerId),
    ).rejects.toMatchObject({
      statusCode: 403,
      message: ADDRESS_MESSAGES.NO_PERMISSION("truy cập"),
    });
  });
});

describe("addressService.updateById", () => {
  it("prevents unsetting the current default address", async () => {
    mocks.findById.mockResolvedValueOnce({ ...address, isDefault: true });

    await expect(
      addressService.updateById(addressId, { isDefault: false }, customerId),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: ADDRESS_MESSAGES.CANNOT_UNSET_DEFAULT,
    });

    expect(mocks.updateById).not.toHaveBeenCalled();
  });

  it("prevents unsetting an address promoted to default concurrently", async () => {
    mocks.findById
      .mockResolvedValueOnce(address)
      .mockResolvedValueOnce({ ...address, isDefault: true });
    mocks.updateById.mockResolvedValueOnce(null);

    await expect(
      addressService.updateById(
        addressId,
        {
          receiverName: "New Name",
          isDefault: false,
        },
        customerId,
      ),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: ADDRESS_MESSAGES.CANNOT_UNSET_DEFAULT,
    });

    expect(mocks.updateById).toHaveBeenCalledWith(
      addressId,
      customerId,
      { receiverName: "New Name", isDefault: false },
      null,
      { isDefault: false },
    );
  });

  it("aborts transaction and returns 404 if target address is deleted before transactional default update", async () => {
    mocks.findById.mockResolvedValueOnce(address).mockResolvedValueOnce(null);

    await expect(
      addressService.updateById(addressId, { isDefault: true }, customerId),
    ).rejects.toMatchObject({
      statusCode: 404,
      message: ADDRESS_MESSAGES.NOT_FOUND,
    });

    expect(mocks.resetDefault).not.toHaveBeenCalled();
    expect(mocks.session.abortTransaction).toHaveBeenCalled();
  });
});

describe("addressService.deleteById", () => {
  it("prevents deleting the default address", async () => {
    mocks.deleteNonDefaultById.mockResolvedValueOnce(null);
    mocks.findById.mockResolvedValueOnce({ ...address, isDefault: true });

    await expect(
      addressService.deleteById(addressId, customerId),
    ).rejects.toMatchObject({
      statusCode: 400,
      message: ADDRESS_MESSAGES.CANNOT_DELETE_DEFAULT,
    });
  });

  it("atomically deletes an owned non-default address", async () => {
    await addressService.deleteById(addressId, customerId);

    expect(mocks.deleteNonDefaultById).toHaveBeenCalledWith(
      addressId,
      customerId,
    );
    expect(mocks.findById).not.toHaveBeenCalled();
  });

  it("checks ownership when atomic delete does not match", async () => {
    mocks.deleteNonDefaultById.mockResolvedValueOnce(null);
    mocks.findById.mockResolvedValueOnce(address);

    await expect(
      addressService.deleteById(addressId, anotherCustomerId),
    ).rejects.toMatchObject({
      statusCode: 403,
      message: ADDRESS_MESSAGES.NO_PERMISSION("xóa"),
    });
  });
});

describe("addressService.setDefault", () => {
  it("returns the address without a transaction when it is already default", async () => {
    const defaultAddress = { ...address, isDefault: true };
    mocks.findById.mockResolvedValueOnce(defaultAddress);

    await expect(
      addressService.setDefault(addressId, customerId),
    ).resolves.toBe(defaultAddress);

    expect(mocks.resetDefault).not.toHaveBeenCalled();
    expect(mocks.setDefault).not.toHaveBeenCalled();
  });

  it("aborts transaction if address disappears before setDefault completes", async () => {
    mocks.findById
      .mockResolvedValueOnce(address)
      .mockResolvedValueOnce(address);
    mocks.setDefault.mockResolvedValueOnce(null);

    await expect(
      addressService.setDefault(addressId, customerId),
    ).rejects.toMatchObject({
      statusCode: 404,
      message: ADDRESS_MESSAGES.NOT_FOUND,
    });

    expect(mocks.resetDefault).toHaveBeenCalledWith(customerId, mocks.session);
    expect(mocks.session.abortTransaction).toHaveBeenCalled();
    expect(mocks.session.commitTransaction).not.toHaveBeenCalled();
  });
});
