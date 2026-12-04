import Joi from "joi";

const objectIdPattern = /^[0-9a-fA-F]{24}$/;

const createFleetManagerSchema = Joi.object({
  userId: Joi.string().pattern(objectIdPattern).required(),
});

const paramFleetManagerIdSchema = Joi.object({
  fleetManagerId: Joi.string().pattern(objectIdPattern).required(),
});

const paramUserIdSchema = Joi.object({
  userId: Joi.string().pattern(objectIdPattern).required(),
});

const paramCodeSchema = Joi.object({
  fleetManagerCode: Joi.string().required(),
});

const queryFleetManagerSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(10),
  status: Joi.string().valid("active", "inactive"),
});

const updateStatusSchema = Joi.object({
  status: Joi.string().valid("active", "inactive").required(),
});

export default {
  createFleetManagerSchema,
  paramFleetManagerIdSchema,
  paramUserIdSchema,
  paramCodeSchema,
  queryFleetManagerSchema,
  updateStatusSchema,
};
