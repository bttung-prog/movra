import mongoose from "mongoose";

import { ROLES } from "../../constants/user/roles.js";
import { FEEDBACK_MESSAGES } from "../../constants/messages.js";

import { ApiError } from "../../utils/ApiError.js";
import logger from "../../configs/logger.js";

import orderService from "../order/order.service.js";
import tripService from "../trip/trip.service.js";
import driverService from "../driver/driver.service.js";

import feedbackRepository from "./feedback.repository.js";
import feedbackNotificationService from "./feedbackNotification.service.js";

/**
 * Creates a customer feedback record for a delivered order and updates related order and driver metrics.
 *
 * @param {Object} payload - Feedback submission payload.
 * @param {string} payload.orderId - ID of the delivered order being reviewed.
 * @param {number} payload.rating - Rating score submitted by the customer.
 * @param {Array<string>} [payload.tags=[]] - Optional feedback tags.
 * @param {string} [payload.comment=""] - Optional review comment.
 * @param {Object} actor - Authenticated customer submitting the feedback (`role`, `customerId`, `userId`).
 *
 * @returns {Promise<Object>} Newly created feedback document.
 *
 * @description
 * Business Logic:
 * - Allows only actors with the `CUSTOMER` role to create feedback.
 * - Loads the order and verifies that its status is `delivered`, `isFeedbacked` is false, and it belongs to `actor.customerId`.
 * - Resolves `tripId` and `warehouseId` from the order, and fetches the trip (if present) to determine `driverId`.
 * - Re-checks for existing feedback by `orderId` inside a MongoDB transaction to prevent duplicate submissions under concurrency.
 * - If a `driverId` is linked, aggregates updated driver review stats (`averageRating`, `totalReviews`) within the transaction.
 * - Catches and logs notification dispatch errors so notification failures do not roll back or fail the request.
 *
 * Side Effects:
 * - Runs a MongoDB transaction that inserts a `feedback` document, marks the order as feedbacked (`orderService.markOrderAsFeedbacked`), and updates the driver's `rating` and `totalReviews` (`driverService.updateById`) when applicable.
 * - Sends feedback creation notifications via `feedbackNotificationService.notifyFeedbackCreated` after commit (logs errors on failure).
 *
 * @throws {ApiError} 400 - Order is not in `delivered` status or feedback already exists for the order.
 * @throws {ApiError} 403 - Actor is not a `CUSTOMER` or does not own the order.
 * @throws {ApiError} 404 - Order, linked trip, or driver not found.
 */
const create = async (payload, actor) => {
  const { orderId, rating, tags = [], comment = "" } = payload;

  if (actor.role !== ROLES.CUSTOMER) {
    throw new ApiError(403, FEEDBACK_MESSAGES.CREATE_ACCESS_DENIED);
  }

  const order = await orderService.getById(orderId);

  if (order.status !== "delivered") {
    throw new ApiError(400, FEEDBACK_MESSAGES.ORDER_NOT_DELIVERED);
  }

  if (order.isFeedbacked) {
    throw new ApiError(400, FEEDBACK_MESSAGES.ALREADY_EXISTS);
  }

  const orderCustomerId = (order.customerId._id || order.customerId).toString();
  if (!actor.customerId || orderCustomerId !== actor.customerId.toString()) {
    throw new ApiError(403, FEEDBACK_MESSAGES.CREATE_ACCESS_DENIED);
  }

  let driverId = null;
  const tripId = order.tripId?._id || order.tripId || null;
  const warehouseId = order.warehouseId?._id || order.warehouseId || null;

  if (tripId) {
    const trip = await tripService.getById(tripId);
    driverId = trip.driverId?._id || trip.driverId || null;
  }

  const feedbackData = {
    orderId,
    customerId: actor.customerId || order.customerId._id || order.customerId,
    driverId,
    tripId,
    warehouseId,
    rating,
    tags,
    comment,
  };

  const session = await mongoose.startSession();
  try {
    const newFeedback = await session.withTransaction(async () => {
      const existingFeedback = await feedbackRepository.findByOrderId(
        orderId,
        {},
        session,
      );
      if (existingFeedback) {
        throw new ApiError(400, FEEDBACK_MESSAGES.ALREADY_EXISTS);
      }

      const createdFeedback = await feedbackRepository.create(
        feedbackData,
        session,
      );

      await orderService.markOrderAsFeedbacked(orderId, session);

      if (driverId) {
        const stats = await feedbackRepository.getDriverStats(
          driverId,
          session,
        );
        await driverService.updateById(
          driverId,
          {
            rating: stats.averageRating,
            totalReviews: stats.totalReviews,
          },
          session,
        );
      }

      return createdFeedback;
    });

    try {
      const notificationFeedback =
        (await feedbackRepository.findById(newFeedback._id)) || newFeedback;
      await feedbackNotificationService.notifyFeedbackCreated({
        feedback: notificationFeedback,
        actor,
      });
    } catch (error) {
      logger.error("Failed to create feedback notification", {
        feedbackId: newFeedback._id,
        error: error.message,
      });
    }

    return newFeedback;
  } finally {
    session.endSession();
  }
};

/**
 * Saves an administrative response to an existing customer feedback record.
 *
 * @param {string} feedbackId - ID of the feedback to reply to.
 * @param {string} responseText - Response message to store in `driverResponse`.
 * @param {Object} actor - Authenticated user submitting the reply (`role`, `userId`, etc.).
 *
 * @returns {Promise<Object>} Updated feedback document with the recorded response.
 *
 * @description
 * Business Logic:
 * - Restricts replying to actors with the `ADMIN` role.
 * - Verifies that the feedback record exists before saving the reply.
 *
 * Side Effects:
 * - Updates the feedback's `driverResponse` field in the database.
 * - Sends a feedback reply notification via `feedbackNotificationService.notifyFeedbackReplied`.
 *
 * @throws {ApiError} 403 - Actor does not have the `ADMIN` role.
 * @throws {ApiError} 404 - Feedback not found.
 */
const reply = async (feedbackId, responseText, actor) => {
  if (actor?.role !== ROLES.ADMIN) {
    throw new ApiError(403, FEEDBACK_MESSAGES.REPLY_ACCESS_DENIED);
  }

  const feedback = await feedbackRepository.findById(feedbackId, null, {});
  if (!feedback) {
    throw new ApiError(404, FEEDBACK_MESSAGES.NOT_FOUND);
  }

  const updatedFeedback = await feedbackRepository.updateById(feedbackId, {
    driverResponse: responseText,
  });

  await feedbackNotificationService.notifyFeedbackReplied({
    feedback: updatedFeedback,
    actor,
  });

  return updatedFeedback;
};

const getAll = async ({
  filter = {},
  page = 1,
  limit = 10,
  sort = { createdAt: -1 },
  user = null,
} = {}) => {
  const pageNumber = Math.max(1, parseInt(page, 10) || 1);
  const limitNumber = Math.max(1, parseInt(limit, 10) || 10);
  const skip = (pageNumber - 1) * limitNumber;
  const queryFilter = { ...filter };

  if (user?.role !== ROLES.ADMIN) {
    queryFilter.status = "visible";
  }

  if (user?.role === ROLES.CUSTOMER) {
    if (!user.customerId) {
      throw new ApiError(403, FEEDBACK_MESSAGES.VIEW_ACCESS_DENIED);
    }

    queryFilter.customerId = user.customerId;
  } else if (user?.role === ROLES.DRIVER) {
    if (!user.driverId) {
      throw new ApiError(403, FEEDBACK_MESSAGES.VIEW_ACCESS_DENIED);
    }

    queryFilter.driverId = user.driverId;
  } else if (user?.role === ROLES.DISPATCHER) {
    if (!user.warehouseId) {
      throw new ApiError(403, FEEDBACK_MESSAGES.VIEW_ACCESS_DENIED);
    }

    queryFilter.warehouseId = user.warehouseId;
  }

  const [feedbacks, total] = await Promise.all([
    feedbackRepository.findAll({
      filter: queryFilter,
      skip,
      limit: limitNumber,
      sort,
    }),
    feedbackRepository.countAll({ filter: queryFilter }),
  ]);

  return {
    feedbacks,
    pagination: {
      page: pageNumber,
      limit: limitNumber,
      total,
      totalPages: Math.ceil(total / limitNumber),
    },
  };
};

const getById = async (id, user = null) => {
  const filter = user?.role === ROLES.ADMIN ? {} : { status: "visible" };
  const feedback = await feedbackRepository.findById(id, null, filter);
  if (!feedback) {
    throw new ApiError(404, FEEDBACK_MESSAGES.NOT_FOUND);
  }

  if (user?.role === ROLES.CUSTOMER) {
    if (!user.customerId) {
      throw new ApiError(403, FEEDBACK_MESSAGES.VIEW_ONE_ACCESS_DENIED);
    }
    const feedbackCustomerId = (
      feedback.customerId?._id || feedback.customerId
    )?.toString();
    if (feedbackCustomerId !== user.customerId.toString()) {
      throw new ApiError(403, FEEDBACK_MESSAGES.VIEW_ONE_ACCESS_DENIED);
    }
  } else if (user?.role === ROLES.DRIVER) {
    if (!user.driverId) {
      throw new ApiError(403, FEEDBACK_MESSAGES.VIEW_ONE_ACCESS_DENIED);
    }
    const feedbackDriverId = (
      feedback.driverId?._id || feedback.driverId
    )?.toString();
    if (feedbackDriverId !== user.driverId.toString()) {
      throw new ApiError(403, FEEDBACK_MESSAGES.VIEW_ONE_ACCESS_DENIED);
    }
  } else if (user?.role === ROLES.DISPATCHER) {
    await orderService.getById(
      feedback.orderId?._id || feedback.orderId,
      true,
      user,
    );
    if (feedback.tripId) {
      await tripService.getById(
        feedback.tripId?._id || feedback.tripId,
        false,
        user,
      );
    }
  }

  return feedback;
};

const getByOrderId = async (orderId, user = null) => {
  await orderService.getById(orderId, true, user);
  const filter = user?.role === ROLES.ADMIN ? {} : { status: "visible" };
  const feedback = await feedbackRepository.findByOrderId(orderId, filter);
  if (!feedback) {
    throw new ApiError(404, FEEDBACK_MESSAGES.ORDER_FEEDBACK_NOT_FOUND);
  }

  if (user?.role === ROLES.CUSTOMER) {
    if (!user.customerId) {
      throw new ApiError(403, FEEDBACK_MESSAGES.VIEW_ONE_ACCESS_DENIED);
    }
    const feedbackCustomerId = (
      feedback.customerId?._id || feedback.customerId
    )?.toString();
    if (feedbackCustomerId !== user.customerId.toString()) {
      throw new ApiError(403, FEEDBACK_MESSAGES.VIEW_ONE_ACCESS_DENIED);
    }
  } else if (user?.role === ROLES.DRIVER) {
    if (!user.driverId) {
      throw new ApiError(403, FEEDBACK_MESSAGES.VIEW_ONE_ACCESS_DENIED);
    }
    const feedbackDriverId = (
      feedback.driverId?._id || feedback.driverId
    )?.toString();
    if (feedbackDriverId !== user.driverId.toString()) {
      throw new ApiError(403, FEEDBACK_MESSAGES.VIEW_ONE_ACCESS_DENIED);
    }
  } else if (user?.role === ROLES.DISPATCHER && feedback.tripId) {
    await tripService.getById(
      feedback.tripId?._id || feedback.tripId,
      false,
      user,
    );
  }

  return feedback;
};

export default {
  create,
  reply,
  getAll,
  getById,
  getByOrderId,
};
