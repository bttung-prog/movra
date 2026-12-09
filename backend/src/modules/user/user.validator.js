import Joi from "joi";

const updateMeSchema = Joi.object({
  phone: Joi.string()
    .pattern(/^\d{10}$/)
    .messages({
      "string.pattern.base": "Số điện thoại phải gồm đúng 10 chữ số",
    }),
  fullName: Joi.string().min(3).max(100).messages({
    "string.min": "Họ và tên phải có ít nhất 3 ký tự",
    "string.max": "Họ và tên không được vượt quá 100 ký tự",
  }),
})
  .min(1)
  .messages({
    "object.min": "Phải cung cấp ít nhất một trường để cập nhật",
  });

export default { updateMeSchema };
