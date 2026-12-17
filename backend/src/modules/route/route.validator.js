import Joi from "joi";

import { ROUTE_STATUSES } from "../../constants/route/routeStatuses.js";
import { ROUTE_TYPES } from "../../constants/route/routeTypes.js";

const objectIdPattern = /^[0-9a-fA-F]{24}$/;
const COORDINATE_KEY_PRECISION = 4;

const roundCoordinate = (value) =>
  Number(value).toFixed(COORDINATE_KEY_PRECISION);

const endpointSchema = (position) =>
  Joi.object({
    warehouseId: Joi.string()
      .pattern(objectIdPattern)
      .messages({
        "string.pattern.base": `Mã kho ${position} không hợp lệ`,
      }),

    latitude: Joi.number()
      .min(-90)
      .max(90)
      .messages({
        "number.base": `Vĩ độ ${position} phải là số`,
        "number.min": `Vĩ độ ${position} phải nằm trong khoảng từ -90 đến 90`,
        "number.max": `Vĩ độ ${position} phải nằm trong khoảng từ -90 đến 90`,
      }),

    longitude: Joi.number()
      .min(-180)
      .max(180)
      .messages({
        "number.base": `Kinh độ ${position} phải là số`,
        "number.min": `Kinh độ ${position} phải nằm trong khoảng từ -180 đến 180`,
        "number.max": `Kinh độ ${position} phải nằm trong khoảng từ -180 đến 180`,
      }),
  })
    .xor("warehouseId", "latitude")
    .and("latitude", "longitude")
    .messages({
      "object.xor": `${position} phải chọn một trong hai: mã kho hoặc tọa độ`,
      "object.and": `${position} phải cung cấp đồng thời cả vĩ độ và kinh độ`,
      "object.missing": `${position} là bắt buộc`,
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
  origin: endpointSchema("Điểm xuất phát").required(),

  destination: endpointSchema("Điểm đến").required(),

  responsibleWarehouseId: Joi.string().pattern(objectIdPattern).messages({
    "string.pattern.base": "Mã kho phụ trách không hợp lệ",
  }),

  expectedDuration: Joi.number().positive().required().messages({
    "any.required": "Thời gian dự kiến là bắt buộc",
    "number.base": "Thời gian dự kiến phải là số",
    "number.positive": "Thời gian dự kiến phải lớn hơn 0",
  }),
})
  .custom((value, helpers) => {
    if (isSameEndpoint(value.origin, value.destination)) {
      return helpers.error("any.invalid");
    }

    return value;
  }, "distinct route endpoints")
  .messages({
    "any.invalid": "Điểm xuất phát và điểm đến không được trùng nhau",
  });

const updateSchema = Joi.object({
  origin: endpointSchema("Điểm xuất phát"),

  destination: endpointSchema("Điểm đến"),

  responsibleWarehouseId: Joi.string().pattern(objectIdPattern).messages({
    "string.pattern.base": "Mã kho phụ trách không hợp lệ",
  }),

  expectedDuration: Joi.number().positive().messages({
    "number.base": "Thời gian dự kiến phải là số",
    "number.positive": "Thời gian dự kiến phải lớn hơn 0",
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
    "object.min": "Phải cung cấp ít nhất một trường để cập nhật",
    "any.invalid": "Điểm xuất phát và điểm đến không được trùng nhau",
  });

const statusSchema = Joi.object({
  status: Joi.string()
    .valid(...Object.values(ROUTE_STATUSES))
    .required()
    .messages({
      "any.required": "Trạng thái tuyến đường là bắt buộc",
      "any.only": `Trạng thái tuyến đường phải là một trong các giá trị: ${Object.values(ROUTE_STATUSES).join(", ")}`,
    }),
});

const paramSchema = Joi.object({
  routeId: Joi.string().pattern(objectIdPattern).required().messages({
    "any.required": "Mã tuyến đường là bắt buộc",
    "string.pattern.base": "Mã tuyến đường không hợp lệ",
  }),
});

const querySchema = Joi.object({
  page: Joi.number().integer().min(1).messages({
    "number.base": "Số trang phải là số",
    "number.integer": "Số trang phải là số nguyên",
    "number.min": "Số trang phải lớn hơn hoặc bằng 1",
  }),

  limit: Joi.number().integer().min(1).max(100).messages({
    "number.base": "Giới hạn hiển thị phải là số",
    "number.integer": "Giới hạn hiển thị phải là số nguyên",
    "number.min": "Giới hạn hiển thị phải lớn hơn hoặc bằng 1",
    "number.max": "Giới hạn hiển thị không được vượt quá 100",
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
