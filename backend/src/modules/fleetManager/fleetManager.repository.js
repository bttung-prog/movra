import FleetManager from "./fleetManager.js";

const POPULATE_FIELDS = [
  { path: "userId", select: "email fullName phone role status" },
];

const create = (data, session = null) => {
  return FleetManager.create([data], { session }).then((docs) => docs[0]);
};

const findAll = ({ filter = {}, skip = 0, limit = 10 } = {}) => {
  return FleetManager.find(filter)
    .populate(POPULATE_FIELDS)
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit)
    .lean();
};

const countAll = (filter = {}) => FleetManager.countDocuments(filter);

const findById = (fleetManagerId, session = null) => {
  return FleetManager.findById(fleetManagerId, null, { session })
    .populate(POPULATE_FIELDS)
    .lean();
};

const findByUserId = (userId, session = null) => {
  return FleetManager.findOne({ userId }, null, { session })
    .populate(POPULATE_FIELDS)
    .lean();
};

const findByCode = (fleetManagerCode) => {
  return FleetManager.findOne({ fleetManagerCode })
    .populate(POPULATE_FIELDS)
    .lean();
};

const findActiveUserIds = () => {
  return FleetManager.find({ status: "active" })
    .select("userId")
    .lean()
    .then((fleetManagers) =>
      fleetManagers.map((fleetManager) => fleetManager.userId),
    );
};

const updateById = (fleetManagerId, updateData, session = null) => {
  return FleetManager.findByIdAndUpdate(fleetManagerId, updateData, {
    new: true,
    runValidators: true,
    session,
  })
    .populate(POPULATE_FIELDS)
    .lean();
};

export default {
  create,
  findAll,
  countAll,
  findById,
  findByUserId,
  findByCode,
  findActiveUserIds,
  updateById,
};
