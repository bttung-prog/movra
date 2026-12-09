import { COMMON_MESSAGES } from "../constants/messages.js";

import { ApiError } from "../utils/ApiError.js";

const JOI_VI_MESSAGES = {
  "any.required": "{{#label}} là bắt buộc",
  "any.only": "{{#label}} phải là một trong các giá trị: {{#valids}}",
  "any.invalid": "{{#label}} chứa giá trị không hợp lệ",
  "any.unknown": "{{#label}} không được phép gửi lên",
  "string.base": "{{#label}} phải là chuỗi ký tự",
  "string.empty": "{{#label}} không được để trống",
  "string.min": "{{#label}} phải có ít nhất {{#limit}} ký tự",
  "string.max": "{{#label}} không được vượt quá {{#limit}} ký tự",
  "string.length": "{{#label}} phải có đúng {{#limit}} ký tự",
  "string.email": "{{#label}} phải là địa chỉ email hợp lệ",
  "string.uri": "{{#label}} phải là đường dẫn URL hợp lệ",
  "string.pattern.base": "{{#label}} không đúng định dạng yêu cầu",
  "string.alphanum": "{{#label}} chỉ được chứa chữ cái và chữ số",
  "number.base": "{{#label}} phải là số",
  "number.integer": "{{#label}} phải là số nguyên",
  "number.min": "{{#label}} phải lớn hơn hoặc bằng {{#limit}}",
  "number.max": "{{#label}} phải nhỏ hơn hoặc bằng {{#limit}}",
  "number.positive": "{{#label}} phải lớn hơn 0",
  "number.negative": "{{#label}} phải nhỏ hơn 0",
  "number.greater": "{{#label}} phải lớn hơn {{#limit}}",
  "number.less": "{{#label}} phải nhỏ hơn {{#limit}}",
  "number.unsafe": "{{#label}} vượt quá giới hạn số an toàn cho phép",
  "boolean.base": "{{#label}} phải là giá trị đúng/sai (boolean)",
  "date.base": "{{#label}} phải là ngày hợp lệ",
  "date.format": "{{#label}} không đúng định dạng ngày yêu cầu",
  "date.greater": "{{#label}} phải sau {{#limit}}",
  "date.less": "{{#label}} phải trước {{#limit}}",
  "date.min": "{{#label}} phải từ {{#limit}} trở đi",
  "date.max": "{{#label}} không được sau {{#limit}}",
  "array.base": "{{#label}} phải là một danh sách",
  "array.min": "{{#label}} phải có ít nhất {{#limit}} phần tử",
  "array.max": "{{#label}} không được vượt quá {{#limit}} phần tử",
  "array.unique": "{{#label}} không được chứa phần tử trùng lặp",
  "object.base": "{{#label}} phải là một đối tượng hợp lệ",
  "object.min": "Phải cung cấp ít nhất {{#limit}} trường dữ liệu",
  "object.unknown": "{{#label}} không được phép",
  "object.missing":
    "Phải cung cấp ít nhất một trong các trường: {{#peersWithLabels}}",
  "object.and":
    "Các trường {{#presentWithLabels}} phải đi kèm với {{#missingWithLabels}}",
  "object.with":
    "{{#mainWithLabel}} bắt buộc phải đi kèm với {{#peerWithLabel}}",
  "object.without":
    "{{#mainWithLabel}} không được sử dụng cùng với {{#peerWithLabel}}",
  "object.xor": "Chỉ được cung cấp một trong các trường: {{#peersWithLabels}}",
};

const validate = (schema, source = "body") => {
  return async (req, res, next) => {
    try {
      req[source] = await schema.validateAsync(req[source], {
        abortEarly: false,
        stripUnknown: true,
        messages: JOI_VI_MESSAGES,
      });

      next();
    } catch (error) {
      if (error.isJoi) {
        const errorMessages = error.details.map((detail) => detail.message);
        return next(
          new ApiError(400, COMMON_MESSAGES.VALIDATION_ERROR, errorMessages),
        );
      }

      next(
        new ApiError(400, COMMON_MESSAGES.VALIDATION_ERROR, [error.message]),
      );
    }
  };
};

export default validate;
