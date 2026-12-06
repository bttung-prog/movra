import Address from "./address.js";

const create = (addressData, session = null) => {
  return Address.create([addressData], { session }).then((docs) =>
    docs[0].toObject(),
  );
};

const findByCustomerId = (customerId) => {
  return Address.find({ customerId })
    .sort({ isDefault: -1, createdAt: -1 })
    .lean();
};

const findById = (addressId, session = null) => {
  return Address.findById(addressId).session(session).lean();
};

const updateById = (
  addressId,
  customerId,
  addressData,
  session = null,
  extraFilter = {},
) => {
  return Address.findOneAndUpdate(
    { _id: addressId, customerId, ...extraFilter },
    { $set: addressData },
    {
      new: true,
      runValidators: true,
      session,
    },
  ).lean();
};

const deleteNonDefaultById = (addressId, customerId, session = null) => {
  return Address.findOneAndDelete(
    { _id: addressId, customerId, isDefault: false },
    { session },
  ).lean();
};

const resetDefault = (customerId, session = null) => {
  return Address.updateMany(
    { customerId, isDefault: true },
    { $set: { isDefault: false } },
    { session },
  );
};

const setDefault = (addressId, customerId, session = null) => {
  return Address.findOneAndUpdate(
    { _id: addressId, customerId },
    { $set: { isDefault: true } },
    { new: true, runValidators: true, session },
  ).lean();
};

const countByCustomerId = (customerId, session = null) => {
  return Address.countDocuments({ customerId }).session(session);
};

export default {
  create,
  countByCustomerId,
  findByCustomerId,
  findById,
  updateById,
  deleteNonDefaultById,
  resetDefault,
  setDefault,
};
