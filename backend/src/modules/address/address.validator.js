import Joi from "joi";

const objectId = Joi.string()
  .regex(/^[0-9a-fA-F]{24}$/)
  .messages({
    "string.pattern.base": "Invalid ID format",
    "any.required": "ID is required",
  });

const normalizeOptionalStrings = (value) => {
  if (value.label === "") {
    value.label = null;
  }
  if (value.postalCode === "") {
    value.postalCode = null;
  }
  return value;
};

const fields = {
  receiverName: Joi.string().trim().max(100).messages({
    "string.base": "Receiver name must be a string",
    "string.empty": "Receiver name cannot be empty",
    "any.required": "Receiver name is required",
    "string.max": "Receiver name must be at most 100 characters",
  }),
  label: Joi.string().trim().max(100).allow(null, "").messages({
    "string.base": "Label must be a string",
    "string.max": "Label must be at most 100 characters",
  }),
  province: Joi.string().trim().max(100).messages({
    "string.base": "Province must be a string",
    "string.empty": "Province cannot be empty",
    "any.required": "Province is required",
    "string.max": "Province must be at most 100 characters",
  }),
  district: Joi.string().trim().max(100).messages({
    "string.base": "District must be a string",
    "string.empty": "District cannot be empty",
    "any.required": "District is required",
    "string.max": "District must be at most 100 characters",
  }),
  ward: Joi.string().trim().max(100).messages({
    "string.base": "Ward must be a string",
    "string.empty": "Ward cannot be empty",
    "any.required": "Ward is required",
    "string.max": "Ward must be at most 100 characters",
  }),
  detail: Joi.string().trim().max(500).messages({
    "string.base": "Detail address must be a string",
    "string.empty": "Detail address cannot be empty",
    "any.required": "Detail address is required",
    "string.max": "Detail address must be at most 500 characters",
  }),
  latitude: Joi.number().min(-90).max(90).messages({
    "number.base": "Latitude must be a number",
    "any.required": "Latitude is required",
    "number.min": "Latitude must be at least -90",
    "number.max": "Latitude must be at most 90",
  }),
  longitude: Joi.number().min(-180).max(180).messages({
    "number.base": "Longitude must be a number",
    "any.required": "Longitude is required",
    "number.min": "Longitude must be at least -180",
    "number.max": "Longitude must be at most 180",
  }),
  postalCode: Joi.string().trim().max(10).allow(null, "").messages({
    "string.base": "Postal code must be a string",
    "string.max": "Postal code must be at most 10 characters",
  }),
  isDefault: Joi.boolean().messages({
    "boolean.base": "isDefault must be a boolean value",
  }),
};

const createSchema = Joi.object({
  receiverName: fields.receiverName.required(),
  label: fields.label.optional(),
  province: fields.province.required(),
  district: fields.district.required(),
  ward: fields.ward.required(),
  detail: fields.detail.required(),
  latitude: fields.latitude.required(),
  longitude: fields.longitude.required(),
  postalCode: fields.postalCode.optional(),
  isDefault: fields.isDefault.default(false),
}).custom(normalizeOptionalStrings);

const updateSchema = Joi.object({
  receiverName: fields.receiverName.optional(),
  label: fields.label.optional(),
  province: fields.province.optional(),
  district: fields.district.optional(),
  ward: fields.ward.optional(),
  detail: fields.detail.optional(),
  latitude: fields.latitude.optional(),
  longitude: fields.longitude.optional(),
  postalCode: fields.postalCode.optional(),
  isDefault: fields.isDefault.optional(),
})
  .min(1)
  .with("latitude", "longitude")
  .with("longitude", "latitude")
  .custom(normalizeOptionalStrings)
  .messages({
    "object.min": "At least one field must be provided for update",
    "object.with": "Latitude and longitude must be provided together",
  });

const idParamSchema = Joi.object({
  addressId: objectId.required(),
});

export default {
  createSchema,
  updateSchema,
  idParamSchema,
};
