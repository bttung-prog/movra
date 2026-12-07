import Joi from "joi";

import { ROLES } from "../../constants/roles.js";
import { USER_STATUSES } from "../../constants/userStatuses.js";

const objectIdPattern = /^[0-9a-fA-F]{24}$/;

const LICENSE_TYPES = [
  "A1",
  "A",
  "B1",
  "B",
  "C1",
  "C",
  "D1",
  "D2",
  "D",
  "BE",
  "C1E",
  "CE",
  "D1E",
  "D2E",
  "DE",
];

const driverDataSchema = Joi.object({
  idCardNumber: Joi.string().trim().required(),
  dateOfBirth: Joi.date().less("now").required(),
  gender: Joi.string().valid("male", "female", "other").required(),
  address: Joi.string().trim().required(),
  licenseNumber: Joi.string().trim().required(),
  licenseType: Joi.string()
    .valid(...LICENSE_TYPES)
    .required(),
  licenseExpiryDate: Joi.date().greater("now").required(),
  hiredDate: Joi.date().optional(),
});

const warehouseAssignmentSchema = Joi.object({
  warehouseId: Joi.string()
    .trim()
    .pattern(objectIdPattern)
    .required()
    .messages({
      "string.pattern.base": "Warehouse ID must be a valid MongoDB ObjectId",
      "any.required": "Warehouse ID is required",
    }),
});

const createUserSchema = Joi.object({
  email: Joi.string().trim().lowercase().email().required(),
  password: Joi.string().min(6).max(24).required().messages({
    "string.min": "Password must be at least 6 characters",
    "string.max": "Password must be at most 24 characters",
    "any.required": "Password is required",
  }),
  phone: Joi.string()
    .trim()
    .pattern(/^\d{10}$/)
    .required()
    .messages({
      "string.pattern.base": "Phone number must be exactly 10 digits",
      "any.required": "Phone is required",
    }),
  fullName: Joi.string().trim().min(2).max(100).required().messages({
    "string.min": "Full name must be at least 2 characters",
    "string.max": "Full name must not exceed 100 characters",
    "string.empty": "Full name is required",
    "any.required": "Full name is required",
  }),
  role: Joi.string()
    .valid(...Object.values(ROLES))
    .required(),
  driverData: driverDataSchema.when("role", {
    is: ROLES.DRIVER,
    then: Joi.required(),
    otherwise: Joi.forbidden(),
  }),

  staffData: warehouseAssignmentSchema.when("role", {
    is: ROLES.WAREHOUSE_STAFF,
    then: Joi.required(),
    otherwise: Joi.forbidden(),
  }),

  dispatcherData: warehouseAssignmentSchema.when("role", {
    is: ROLES.DISPATCHER,
    then: Joi.required(),
    otherwise: Joi.forbidden(),
  }),
});

const updateUserSchema = Joi.object({
  email: Joi.string().trim().lowercase().email(),
  phone: Joi.string()
    .trim()
    .pattern(/^\d{10}$/)
    .messages({
      "string.pattern.base": "Phone number must be exactly 10 digits",
    }),
  fullName: Joi.string().trim().min(2).max(100).messages({
    "string.min": "Full name must be at least 2 characters",
    "string.max": "Full name must not exceed 100 characters",
  }),
  role: Joi.forbidden(),
  status: Joi.forbidden(),
}).min(1);

const changeRoleUserSchema = Joi.object({
  role: Joi.string()
    .valid(...Object.values(ROLES))
    .required(),
  driverData: driverDataSchema.when("role", {
    is: ROLES.DRIVER,
    then: Joi.required(),
    otherwise: Joi.forbidden(),
  }),

  staffData: warehouseAssignmentSchema.when("role", {
    is: ROLES.WAREHOUSE_STAFF,
    then: Joi.required(),
    otherwise: Joi.forbidden(),
  }),

  dispatcherData: warehouseAssignmentSchema.when("role", {
    is: ROLES.DISPATCHER,
    then: Joi.required(),
    otherwise: Joi.forbidden(),
  }),
});

const changeStatusUserSchema = Joi.object({
  status: Joi.string()
    .valid(...Object.values(USER_STATUSES))
    .required(),
});

const resetPasswordSchema = Joi.object({
  newPassword: Joi.string().min(6).max(24).required().messages({
    "string.min": "Password must be at least 6 characters",
    "string.max": "Password must be at most 24 characters",
    "any.required": "New password is required",
  }),
});

const paramUserIdSchema = Joi.object({
  userId: Joi.string().pattern(objectIdPattern).required().messages({
    "string.pattern.base": "User ID must be a valid MongoDB ObjectId",
    "any.required": "User ID is required",
  }),
});

const queryUserSchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(10),
  keyword: Joi.string().trim().allow(""),
  role: Joi.string().valid(...Object.values(ROLES)),
  status: Joi.string().valid(...Object.values(USER_STATUSES)),
});

export default {
  createUserSchema,
  updateUserSchema,
  changeRoleUserSchema,
  changeStatusUserSchema,
  resetPasswordSchema,
  paramUserIdSchema,
  queryUserSchema,
};
