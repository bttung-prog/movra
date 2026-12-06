import mongoose from "mongoose";

import { ADDRESS_MESSAGES } from "../../constants/messages.js";

import { ApiError } from "../../utils/ApiError.js";

import addressRepository from "./address.repository.js";

const runInTransaction = async (callback) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const result = await callback(session);
    await session.commitTransaction();
    return result;
  } catch (error) {
    if (session.inTransaction()) {
      await session.abortTransaction();
    }
    throw error;
  } finally {
    await session.endSession();
  }
};

const checkAddressOwnership = (address, customerId, action = "truy cập") => {
  if (!customerId || address.customerId.toString() !== customerId.toString()) {
    throw new ApiError(403, ADDRESS_MESSAGES.NO_PERMISSION(action));
  }
};

const create = async ({
  customerId,
  receiverName,
  label,
  province,
  district,
  ward,
  detail,
  latitude,
  longitude,
  postalCode,
  isDefault: requestedDefault = false,
}) => {
  const basePayload = {
    customerId,
    receiverName,
    label,
    province,
    district,
    ward,
    detail,
    latitude,
    longitude,
    postalCode,
  };

  if (requestedDefault) {
    return runInTransaction(async (session) => {
      await addressRepository.resetDefault(customerId, session);
      return addressRepository.create(
        { ...basePayload, isDefault: true },
        session,
      );
    });
  }

  const addressCount = await addressRepository.countByCustomerId(customerId);
  if (addressCount === 0) {
    try {
      return await addressRepository.create({
        ...basePayload,
        isDefault: true,
      });
    } catch (error) {
      if (error?.code === 11000) {
        return addressRepository.create({
          ...basePayload,
          isDefault: false,
        });
      }
      throw error;
    }
  }

  return addressRepository.create({
    ...basePayload,
    isDefault: false,
  });
};

const getByCustomerId = async (customerId) => {
  return addressRepository.findByCustomerId(customerId);
};

const getById = async (
  addressId,
  customerId,
  action = "truy cập",
  session = null,
) => {
  const address = await addressRepository.findById(addressId, session);

  if (!address) {
    throw new ApiError(404, ADDRESS_MESSAGES.NOT_FOUND);
  }

  checkAddressOwnership(address, customerId, action);

  return address;
};

const updateById = async (addressId, addressData, customerId) => {
  const existingAddress = await getById(addressId, customerId, "cập nhật");

  if (addressData.isDefault === false && existingAddress.isDefault) {
    throw new ApiError(400, ADDRESS_MESSAGES.CANNOT_UNSET_DEFAULT);
  }

  if (addressData.isDefault === true && !existingAddress.isDefault) {
    return runInTransaction(async (session) => {
      const currentAddress = await getById(
        addressId,
        customerId,
        "cập nhật",
        session,
      );

      if (!currentAddress.isDefault) {
        await addressRepository.resetDefault(customerId, session);
      }

      const updatedAddress = await addressRepository.updateById(
        addressId,
        customerId,
        addressData,
        session,
      );

      if (!updatedAddress) {
        throw new ApiError(404, ADDRESS_MESSAGES.NOT_FOUND);
      }

      return updatedAddress;
    });
  }

  const extraFilter =
    addressData.isDefault === false ? { isDefault: false } : {};

  const updatedAddress = await addressRepository.updateById(
    addressId,
    customerId,
    addressData,
    null,
    extraFilter,
  );

  if (!updatedAddress) {
    const latestAddress = await getById(addressId, customerId, "cập nhật");

    if (addressData.isDefault === false && latestAddress.isDefault) {
      throw new ApiError(400, ADDRESS_MESSAGES.CANNOT_UNSET_DEFAULT);
    }

    throw new ApiError(404, ADDRESS_MESSAGES.NOT_FOUND);
  }

  return updatedAddress;
};

const deleteById = async (addressId, customerId) => {
  if (!customerId) {
    throw new ApiError(403, ADDRESS_MESSAGES.NO_PERMISSION("xóa"));
  }

  const deletedAddress = await addressRepository.deleteNonDefaultById(
    addressId,
    customerId,
  );

  if (deletedAddress) {
    return deletedAddress;
  }

  const existingAddress = await getById(addressId, customerId, "xóa");

  if (existingAddress.isDefault) {
    throw new ApiError(400, ADDRESS_MESSAGES.CANNOT_DELETE_DEFAULT);
  }

  throw new ApiError(404, ADDRESS_MESSAGES.NOT_FOUND);
};

const setDefault = async (addressId, customerId) => {
  const existingAddress = await getById(
    addressId,
    customerId,
    "đặt làm mặc định",
  );

  if (existingAddress.isDefault) {
    return existingAddress;
  }

  return runInTransaction(async (session) => {
    const currentAddress = await getById(
      addressId,
      customerId,
      "đặt làm mặc định",
      session,
    );

    if (currentAddress.isDefault) {
      return currentAddress;
    }

    await addressRepository.resetDefault(customerId, session);
    const updatedAddress = await addressRepository.setDefault(
      addressId,
      customerId,
      session,
    );

    if (!updatedAddress) {
      throw new ApiError(404, ADDRESS_MESSAGES.NOT_FOUND);
    }

    return updatedAddress;
  });
};

export default {
  create,
  getByCustomerId,
  getById,
  updateById,
  deleteById,
  setDefault,
};
