import Joi from "joi";

import { ROUTE_STATUSES } from "../../constants/routeStatuses.js";
import { ROUTE_TYPES } from "../../constants/routeTypes.js";

const objectIdPattern = /^[0-9a-fA-F]{24}$/;
const COORDINATE_KEY_PRECISION = 4;

const roundCoordinate = (value) =>
  Number(value).toFixed(COORDINATE_KEY_PRECISION);

const endpointSchema = (position) =>
  Joi.object({
    warehouseId: Joi.string()
      .pattern(objectIdPattern)
      .messages({
        "string.pattern.base": `${position} warehouse ID must be a valid MongoDB ObjectId`,
      }),

    latitude: Joi.number()
      .min(-90)
      .max(90)
      .messages({
        "number.base": `${position} latitude must be a number`,
        "number.min": `${position} latitude must be between -90 and 90`,
        "number.max": `${position} latitude must be between -90 and 90`,
      }),

    longitude: Joi.number()
      .min(-180)
      .max(180)
      .messages({
        "number.base": `${position} longitude must be a number`,
        "number.min": `${position} longitude must be between -180 and 180`,
        "number.max": `${position} longitude must be between -180 and 180`,
      }),
  })
    .xor("warehouseId", "latitude")
    .and("latitude", "longitude")
    .messages({
      "object.xor": `${position} must define either a warehouse or coordinates`,
      "object.and": `${position} must include both latitude and longitude`,
      "object.missing": `${position} is required`,
    });

const isSameEndpoint = (first, second) => {
  if (!first || !second) return false;

  if (first.warehouseId && second.warehouseId) {
    return (
      String(first.warehouseId).toLowerCase() ===
      String(second.warehouseId).toLowerCase()
    );
  }

  if (first.warehouseId || second.warehouseId) return false;

  return (
    roundCoordinate(first.latitude) === roundCoordinate(second.latitude) &&
    roundCoordinate(first.longitude) === roundCoordinate(second.longitude)
  );
};

const createSchema = Joi.object({
  origin: endpointSchema("Origin").required(),

  destination: endpointSchema("Destination").required(),

  responsibleWarehouseId: Joi.string().pattern(objectIdPattern).messages({
    "string.pattern.base":
      "Responsible warehouse ID must be a valid MongoDB ObjectId",
  }),

  expectedDuration: Joi.number().positive().required().messages({
    "any.required": "Expected duration is required",
    "number.base": "Expected duration must be a number",
    "number.positive": "Expected duration must be greater than 0",
  }),
})
  .custom((value, helpers) => {
    if (isSameEndpoint(value.origin, value.destination)) {
      return helpers.error("any.invalid");
    }

    return value;
  }, "distinct route endpoints")
  .messages({
    "any.invalid": "Origin and destination cannot be identical",
  });

const updateSchema = Joi.object({
  origin: endpointSchema("Origin"),

  destination: endpointSchema("Destination"),

  responsibleWarehouseId: Joi.string().pattern(objectIdPattern).messages({
    "string.pattern.base":
      "Responsible warehouse ID must be a valid MongoDB ObjectId",
  }),

  expectedDuration: Joi.number().positive().messages({
    "number.base": "Expected duration must be a number",
    "number.positive": "Expected duration must be greater than 0",
  }),
})
  .min(1)
  .custom((value, helpers) => {
    if (isSameEndpoint(value.origin, value.destination)) {
      return helpers.error("any.invalid");
    }

    return value;
  }, "distinct route endpoints")
  .messages({
    "object.min": "At least one field must be provided for update",
    "any.invalid": "Origin and destination cannot be identical",
  });

const statusSchema = Joi.object({
  status: Joi.string()
    .valid(...Object.values(ROUTE_STATUSES))
    .required()
    .messages({
      "any.required": "Route status is required",
      "any.only": `Status must be one of: ${Object.values(ROUTE_STATUSES).join(", ")}`,
    }),
});

const paramSchema = Joi.object({
  routeId: Joi.string().pattern(objectIdPattern).required().messages({
    "any.required": "Route ID is required",
    "string.pattern.base": "Route ID must be a valid MongoDB ObjectId",
  }),
});

const querySchema = Joi.object({
  page: Joi.number().integer().min(1).messages({
    "number.base": "Page must be a number",
    "number.integer": "Page must be an integer",
    "number.min": "Page must be greater than or equal to 1",
  }),

  limit: Joi.number().integer().min(1).max(100).messages({
    "number.base": "Limit must be a number",
    "number.integer": "Limit must be an integer",
    "number.min": "Limit must be greater than or equal to 1",
    "number.max": "Limit must be less than or equal to 100",
  }),

  originWarehouseId: Joi.string().pattern(objectIdPattern).optional(),
  destinationWarehouseId: Joi.string().pattern(objectIdPattern).optional(),
  responsibleWarehouseId: Joi.string().pattern(objectIdPattern).optional(),

  status: Joi.string()
    .valid(...Object.values(ROUTE_STATUSES))
    .optional(),

  routeType: Joi.string()
    .valid(...Object.values(ROUTE_TYPES))
    .optional(),
});

export default {
  createSchema,
  updateSchema,
  statusSchema,
  paramSchema,
  querySchema,
};
