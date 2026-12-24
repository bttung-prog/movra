import { NOTIFICATION_MESSAGES } from "../../constants/messages.js";

import { ApiError } from "../../utils/ApiError.js";

import notificationRepository from "./notification.repository.js";

const create = async ({
  userId,
  title,
  message,
  type = "ORDER_UPDATE",
  data = {},
  session = null,
}) => {
  if (!userId || !title || !message) {
    return null;
  }

  return notificationRepository.create(
    {
      userId,
      title,
      message,
      type,
      data,
    },
    session,
  );
};

const createMany = async (items = [], session = null) => {
  const docs = (items || [])
    .filter((item) => item?.userId && item?.title && item?.message)
    .map((item) => ({
      userId: item.userId,
      title: item.title,
      message: item.message,
      type: item.type || "ORDER_UPDATE",
      data: item.data || {},
      ...(item.dedupeKey ? { dedupeKey: item.dedupeKey } : {}),
    }));

  if (docs.length === 0) {
    return [];
  }

  const dedupeDocs = docs.filter((item) => item.dedupeKey);
  let finalDocs = docs;

  if (dedupeDocs.length > 0) {
    const existingKeys = await notificationRepository.findExistingDedupeKeys({
      userIds: [...new Set(dedupeDocs.map((item) => String(item.userId)))],
      dedupeKeys: [...new Set(dedupeDocs.map((item) => item.dedupeKey))],
      session,
    });
    const existed = new Set(
      (existingKeys || []).map(
        (item) => `${String(item.userId)}:${item.dedupeKey}`,
      ),
    );

    finalDocs = docs.filter(
      (item) =>
        !item.dedupeKey ||
        !existed.has(`${String(item.userId)}:${item.dedupeKey}`),
    );
  }

  if (finalDocs.length === 0) {
    return [];
  }

  return notificationRepository.insertMany(finalDocs, session);
};

const getMyNotifications = async ({
  userId,
  isRead,
  page = 1,
  limit = 10,
} = {}) => {
  const pageNumber = Math.max(1, parseInt(page, 10) || 1);
  const limitNumber = Math.max(1, parseInt(limit, 10) || 10);
  const skip = (pageNumber - 1) * limitNumber;

  const filter = { userId };
  if (isRead !== undefined && isRead !== null && isRead !== "") {
    filter.isRead = isRead === "true" || isRead === true;
  }

  const [notifications, total, unreadCount] = await Promise.all([
    notificationRepository.findAll({
      filter,
      skip,
      limit: limitNumber,
      sort: { createdAt: -1 },
    }),
    notificationRepository.countAll({ filter }),
    notificationRepository.countAll({ filter: { userId, isRead: false } }),
  ]);

  return {
    data: notifications,
    unreadCount,
    pagination: {
      page: pageNumber,
      limit: limitNumber,
      total,
      totalPages: Math.ceil(total / limitNumber),
    },
  };
};

const markAsRead = async ({ notificationId, userId }) => {
  const notification = await notificationRepository.findById(notificationId);
  if (!notification) {
    throw new ApiError(404, NOTIFICATION_MESSAGES.NOT_FOUND);
  }

  if (notification.userId.toString() !== userId.toString()) {
    throw new ApiError(403, NOTIFICATION_MESSAGES.ACCESS_DENIED);
  }

  return notificationRepository.markAsRead(notificationId);
};

const markAsUnread = async ({ notificationId, userId }) => {
  const notification = await notificationRepository.findById(notificationId);
  if (!notification) {
    throw new ApiError(404, NOTIFICATION_MESSAGES.NOT_FOUND);
  }

  if (notification.userId.toString() !== userId.toString()) {
    throw new ApiError(403, NOTIFICATION_MESSAGES.ACCESS_DENIED);
  }

  return notificationRepository.markAsUnread(notificationId);
};

const markAllAsRead = async ({ userId }) => {
  return notificationRepository.markAllAsRead(userId);
};

export default {
  create,
  createMany,
  getMyNotifications,
  markAsRead,
  markAsUnread,
  markAllAsRead,
};
