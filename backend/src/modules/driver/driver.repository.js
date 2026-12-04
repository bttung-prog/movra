import Driver from "./driver.js";

const create = (data, session) => {
  return Driver.create([data], { session }).then((docs) => docs[0]);
};

const findAll = ({ filter = {}, skip, limit }) => {
  return Driver.find(filter)
    .populate("userId", "email fullName phone")
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit)
    .lean();
};

const countAll = (filter = {}) => {
  return Driver.countDocuments(filter);
};

const findById = (driverId, session = null) => {
  return Driver.findById(driverId, null, { session })
    .populate("userId", "email fullName phone")
    .lean();
};

const updateById = (driverId, updateData, session = null) => {
  return Driver.findByIdAndUpdate(driverId, updateData, {
    new: true,
    runValidators: true,
    session,
  })
    .populate("userId", "email fullName phone")
    .lean();
};

const deleteById = (driverId, session = null) => {
  return Driver.findByIdAndUpdate(
    driverId,
    { status: "inactive" },
    { new: true, session },
  )
    .populate("userId", "email fullName phone")
    .lean();
};

const findByCode = (driverCode) => {
  return Driver.findOne({ driverCode })
    .populate("userId", "email fullName phone")
    .lean();
};

const renewLicense = (driverId, newExpiryDate) => {
  return Driver.findByIdAndUpdate(
    driverId,
    { licenseExpiryDate: newExpiryDate },
    { new: true, runValidators: true },
  )
    .populate("userId", "email fullName phone")
    .lean();
};

const findByUserId = (userId, session = null) => {
  return Driver.findOne({ userId }, null, { session })
    .populate("userId", "email fullName phone")
    .lean();
};

const checkIdentityConflict = (
  { userId, idCardNumber, licenseNumber },
  session = null,
) => {
  return Driver.findOne(
    {
      $or: [{ userId }, { idCardNumber }, { licenseNumber }],
    },
    null,
    { session },
  ).lean();
};

const incrementTripScheduleVersion = (driverId, session = null) => {
  return Driver.updateOne(
    { _id: driverId },
    { $inc: { tripScheduleVersion: 1 } },
    { session, timestamps: false },
  );
};

export default {
  create,
  findAll,
  countAll,
  findById,
  findByUserId,
  updateById,
  deleteById,
  findByCode,
  renewLicense,
  checkIdentityConflict,
  incrementTripScheduleVersion,
};
