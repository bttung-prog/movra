import Customer from "./customer.js";

const create = (userId, session) => {
  return Customer.create(
    [
      {
        userId: userId,
      },
    ],
    { session },
  ).then((docs) => docs[0]);
};

const findAll = ({ filter = {}, skip = 0, limit = 10 }) => {
  return Customer.find(filter)
    .populate("userId", "email phone fullName")
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit)
    .lean();
};

const countAll = (filter = {}) => {
  return Customer.countDocuments(filter);
};

const findById = (customerId, session = null) => {
  const query = Customer.findById(customerId)
    .populate("userId", "email phone fullName")
    .lean();

  if (session) {
    query.session(session);
  }

  return query;
};

const findByUserId = (userId, session = null) => {
  return Customer.findOne({ userId: userId }, null, { session })
    .populate("userId", "email phone fullName")
    .lean();
};

const findByIds = (customerIds = [], session = null) => {
  if (!Array.isArray(customerIds) || customerIds.length === 0) {
    return Promise.resolve([]);
  }

  const query = Customer.find({ _id: { $in: customerIds } })
    .populate("userId", "email phone fullName")
    .lean();

  if (session) {
    query.session(session);
  }

  return query;
};

const updateById = (
  customerId,
  updateData,
  session = null,
  conditions = {},
) => {
  return Customer.findOneAndUpdate(
    { ...conditions, _id: customerId },
    updateData,
    { new: true, runValidators: true, session },
  )
    .populate("userId", "email phone fullName")
    .lean();
};

const lockForCreditCheck = (customerId, session = null) => {
  return Customer.findOneAndUpdate(
    { _id: customerId },
    { $inc: { creditVersion: 1 } },
    { new: true, session, timestamps: false },
  )
    .select("creditLimit")
    .lean();
};

export default {
  create,
  findAll,
  countAll,
  findById,
  findByIds,
  findByUserId,
  updateById,
  lockForCreditCheck,
};
